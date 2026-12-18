import type { NodeId, SceneDocument, Viewport } from "../core/types.ts";
import type { RenderAdapter } from "./RenderAdapter.ts";
import { paintList } from "./paintList.ts";
import { drawRichText } from "../text/canvasText.ts";
import { createFrameScheduler } from "./frameScheduler.ts";
import { buildLines, FLOATS_PER_RECT, FLOATS_PER_VERTEX, parseColor, sameRect, writeRect } from "./webglMath.ts";
import type { PaintItem } from "./paintList.ts";

/**
 * 第三种渲染器：用 WebGL 让 GPU 画。和 DOM / Canvas 实现同一个接口，上层一行不改。
 *
 * 和 Canvas 2D 的区别：
 *   Canvas 2D：CPU 一个一个矩形地画（1 万个就调 1 万次 fillRect）。
 *   WebGL：把 1 万个矩形的顶点排进一个大数组，一次交给 GPU，一次 drawArrays 画完。
 *   视口（平移、缩放）不改顶点，作为 uniform 传给着色器，由 GPU 给每个顶点算屏幕位置。
 */

// 顶点着色器：每个顶点跑一次。画布坐标 → 屏幕像素 → 裁剪空间（-1 到 1）
const VERTEX_SHADER = `
attribute vec2 a_pos;     // 顶点的画布坐标
attribute vec4 a_color;   // 顶点颜色
uniform vec3 u_view;      // 视口：x, y, zoom
uniform vec2 u_size;      // 画面大小（CSS 像素）
varying vec4 v_color;
void main() {
  vec2 screen = a_pos * u_view.z + u_view.xy;      // 屏幕 = 画布 × zoom + 平移（跟 worldToScreen 一样）
  vec2 clip = screen / u_size * 2.0 - 1.0;         // 0..宽 → -1..1
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);   // 屏幕 y 往下，裁剪空间 y 往上，所以取反
  v_color = a_color;
}`;

// 片元着色器：每个像素跑一次，直接用顶点带来的颜色
const FRAGMENT_SHADER = `
precision mediump float;
varying vec4 v_color;
void main() { gl_FragColor = v_color; }`;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error("着色器编译失败：" + gl.getShaderInfoLog(shader));
  return shader;
}

export class WebGLRenderer implements RenderAdapter {
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  /** 两个缓冲区：方块的三角形一直放在 GPU 上，没变就不重新上传；线框（组框、选中框）很少，每帧重传 */
  private fillBuffer: WebGLBuffer | null = null;
  private lineBuffer: WebGLBuffer | null = null;
  /** 方块顶点在 CPU 这边的一份（每个方块 36 个数），跟 GPU 上的保持一致 */
  private fillData: Float32Array = new Float32Array(0);
  /** 上一帧的方块清单，用来找出这一帧哪几个变了 */
  private lastRects: PaintItem[] = [];
  private loc = { pos: -1, color: -1, view: null as WebGLUniformLocation | null, size: null as WebGLUniformLocation | null };
  private resizeObserver: ResizeObserver | null = null;
  private scheduler = createFrameScheduler(() => this.drawFrame());

  private doc: SceneDocument | null = null;
  private viewport: Viewport = { x: 0, y: 0, zoom: 1 };
  private selection: ReadonlySet<NodeId> = new Set();

  /** 最近一帧画了多少，界面上显示用 */
  lastFrame = { triangles: 0, drawCalls: 0, uploaded: "" };

  /**
   * 模块 18：文字不拆三角形（字形太复杂），在 WebGL 画布上面叠一层透明的 Canvas 2D，专门画字。
   * 文本框一般就几个，每帧重画也不贵；方块还是 WebGL 批量画。
   */
  private wrapper: HTMLDivElement | null = null;
  private textCanvas: HTMLCanvasElement | null = null;
  private textCtx: CanvasRenderingContext2D | null = null;
  private hadText = false;

  mount(container: HTMLElement): void {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "position:relative; width:100%; height:100%;";
    container.appendChild(wrapper);
    this.wrapper = wrapper;
    const textCanvas = document.createElement("canvas");
    textCanvas.style.cssText = "position:absolute; left:0; top:0; width:100%; height:100%; pointer-events:none;";
    this.textCanvas = textCanvas;
    this.textCtx = textCanvas.getContext("2d");
    container = wrapper;
    const canvas = document.createElement("canvas");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    container.appendChild(canvas);
    container.appendChild(textCanvas);
    const gl = canvas.getContext("webgl", { antialias: true });
    if (!gl) throw new Error("这个浏览器不支持 WebGL");
    this.canvas = canvas;
    this.gl = gl;

    // 编译、链接着色器程序
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("着色器链接失败：" + gl.getProgramInfoLog(program));
    gl.useProgram(program);
    this.program = program;
    this.loc = {
      pos: gl.getAttribLocation(program, "a_pos"),
      color: gl.getAttribLocation(program, "a_color"),
      view: gl.getUniformLocation(program, "u_view"),
      size: gl.getUniformLocation(program, "u_size"),
    };

    this.fillBuffer = gl.createBuffer();
    this.lineBuffer = gl.createBuffer();
    gl.enableVertexAttribArray(this.loc.pos);
    gl.enableVertexAttribArray(this.loc.color);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  /** 跟 Canvas 一样：画布像素 = CSS 像素 × devicePixelRatio，高清屏才不糊 */
  private resize(): void {
    const canvas = this.canvas!;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    this.gl!.viewport(0, 0, canvas.width, canvas.height);
    if (this.textCanvas) {
      this.textCanvas.width = canvas.width;
      this.textCanvas.height = canvas.height;
      this.hadText = true; // 尺寸变了画布被清空，下一帧要重画字
    }
    this.scheduler.schedule();
  }

  render(doc: SceneDocument, viewport: Viewport, selection: ReadonlySet<NodeId>): void {
    this.doc = doc;
    this.viewport = viewport;
    this.selection = selection;
    this.scheduler.schedule(); // 同 Canvas：一帧只画一次
  }

  /** 告诉 GPU：当前这个缓冲区里每个顶点 6 个数，前 2 个是位置、后 4 个是颜色 */
  private useBuffer(buffer: WebGLBuffer | null): void {
    const gl = this.gl!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = FLOATS_PER_VERTEX * 4; // 每个顶点占多少字节（float 4 字节）
    gl.vertexAttribPointer(this.loc.pos, 2, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(this.loc.color, 4, gl.FLOAT, false, stride, 2 * 4);
  }

  /**
   * 方块顶点只在变了的时候更新：
   *   个数变了 → 整份重写、整份上传（加删方块，少见）
   *   个数没变 → 逐个比，只重写变了的那几格，只上传从第一个变的到最后一个变的这一段
   *   都没变（比如只是缩放平移）→ 什么都不传，GPU 上那份直接用
   * 返回这一帧上传了什么，界面上显示用。
   */
  private syncFills(rects: PaintItem[]): string {
    const gl = this.gl!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fillBuffer);
    if (rects.length !== this.lastRects.length) {
      this.fillData = new Float32Array(rects.length * FLOATS_PER_RECT);
      rects.forEach((r, i) => writeRect(this.fillData, i, r, parseColor(r.fill)));
      gl.bufferData(gl.ARRAY_BUFFER, this.fillData, gl.DYNAMIC_DRAW);
      this.lastRects = rects;
      return `全部 ${rects.length} 个`;
    }
    let first = -1;
    let last = -1;
    for (let i = 0; i < rects.length; i++) {
      if (sameRect(rects[i]!, this.lastRects[i]!)) continue;
      writeRect(this.fillData, i, rects[i]!, parseColor(rects[i]!.fill));
      if (first < 0) first = i;
      last = i;
    }
    this.lastRects = rects;
    if (first < 0) return "0 个";
    const start = first * FLOATS_PER_RECT;
    const end = (last + 1) * FLOATS_PER_RECT;
    gl.bufferSubData(gl.ARRAY_BUFFER, start * 4, this.fillData.subarray(start, end));
    return `${last - first + 1} 个`;
  }

  private drawFrame(): void {
    const gl = this.gl;
    if (!gl || !this.doc || !this.canvas) return;
    const vp = this.viewport;
    const items = paintList(this.doc);
    const rects = items.filter((item) => item.kind === "rect");
    const uploaded = this.syncFills(rects);
    const lines = buildLines(items, this.selection, vp.zoom);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    // 视口和画面大小只是两个 uniform（便条）：缩放平移时顶点不动，GPU 自己给每个顶点重算屏幕位置
    gl.uniform3f(this.loc.view, vp.x, vp.y, vp.zoom);
    gl.uniform2f(this.loc.size, this.canvas.width / (window.devicePixelRatio || 1), this.canvas.height / (window.devicePixelRatio || 1));

    // 所有方块一次画完，所有线框一次画完：最多 2 次绘制
    let drawCalls = 0;
    if (rects.length > 0) {
      this.useBuffer(this.fillBuffer);
      gl.drawArrays(gl.TRIANGLES, 0, rects.length * 6);
      drawCalls++;
    }
    if (lines.length > 0) {
      this.useBuffer(this.lineBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.LINES, 0, lines.length / FLOATS_PER_VERTEX);
      drawCalls++;
    }
    this.lastFrame = { triangles: rects.length * 2, drawCalls, uploaded };
    this.drawTextLayer(items, vp);
  }

  /** 文字层：跟 Canvas 渲染器一样套上视口，再逐个文本框画字 */
  private drawTextLayer(items: PaintItem[], vp: Viewport): void {
    const ctx = this.textCtx;
    if (!ctx) return;
    const texts = items.filter((item) => item.kind === "text");
    if (texts.length === 0 && !this.hadText) return; // 一直没字：这一层什么都不用做
    this.hadText = texts.length > 0;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.textCanvas!.width, this.textCanvas!.height);
    ctx.setTransform(dpr * vp.zoom, 0, 0, dpr * vp.zoom, dpr * vp.x, dpr * vp.y);
    for (const item of texts) {
      ctx.save();
      ctx.translate(item.x + item.width / 2, item.y + item.height / 2);
      ctx.rotate((item.rotation * Math.PI) / 180);
      drawRichText(ctx, item.rich!, item.width, -item.width / 2, -item.height / 2);
      ctx.restore();
    }
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    const gl = this.gl;
    if (gl) {
      if (this.fillBuffer) gl.deleteBuffer(this.fillBuffer);
      if (this.lineBuffer) gl.deleteBuffer(this.lineBuffer);
      if (this.program) gl.deleteProgram(this.program);
    }
    this.wrapper?.remove();
    this.wrapper = null;
    this.textCanvas = null;
    this.textCtx = null;
    this.canvas?.remove();
    this.canvas = null;
    this.gl = null;
    this.lastRects = [];
    this.fillData = new Float32Array(0);
  }
}
