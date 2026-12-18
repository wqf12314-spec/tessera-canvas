import type { NodeId, SceneDocument, Viewport } from "../core/types.ts";
import { rectIntersects, type Rect } from "../core/geometry.ts";
import type { RenderAdapter } from "./RenderAdapter.ts";
import { paintList, type PaintItem } from "./paintList.ts";
import { drawRichText } from "../text/canvasText.ts";
import { boundsOf, dirtyRect } from "./dirtyRect.ts";
import { createFrameScheduler } from "./frameScheduler.ts";

/**
 * 用一块 <canvas> 画整个作品。和 DomRenderer 实现同一个接口，上层一行不改。
 * Canvas 是"画完就忘"的：画上去的只是像素，没有一个个元素对象，
 * 所以每次变化都要自己擦掉再重画（这也是为什么命中测试不能问 canvas，要靠数据层自己算）。
 */
export class CanvasRenderer implements RenderAdapter {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private scheduler = createFrameScheduler(() => this.drawFrame());

  // render() 只把最新状态存下来，真正画在下一帧
  private doc: SceneDocument | null = null;
  private viewport: Viewport = { x: 0, y: 0, zoom: 1 };
  private selection: ReadonlySet<NodeId> = new Set();

  // 上一帧画了什么，用来算脏矩形
  private lastItems: PaintItem[] = [];
  private lastViewKey = "";
  private needFull = true;

  /** 最近一帧是整张重画还是只画了脏区，界面上显示用 */
  lastFrame: { kind: "full" | "dirty" | "skip"; area?: Rect } = { kind: "skip" };

  mount(container: HTMLElement): void {
    const canvas = document.createElement("canvas");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    container.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    // 容器大小变了，canvas 的像素尺寸跟着改，然后整张重画
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  /**
   * devicePixelRatio：高清屏上 1 个 CSS 像素 = 2（或 3）个物理像素。
   * canvas 的"画布像素"要乘上它，不然在高清屏上会糊。
   */
  private resize(): void {
    const canvas = this.canvas!;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    this.needFull = true;
    this.scheduler.schedule();
  }

  render(doc: SceneDocument, viewport: Viewport, selection: ReadonlySet<NodeId>): void {
    this.doc = doc;
    this.viewport = viewport;
    this.selection = selection;
    this.scheduler.schedule(); // 只是约一下，这一帧调多少次都只画一次
  }

  private drawFrame(): void {
    const ctx = this.ctx;
    if (!ctx || !this.doc) return;
    const items = paintList(this.doc);
    const vp = this.viewport;
    const dpr = window.devicePixelRatio || 1;

    // 视口或选中变了：整个画面都变了，只能整张重画
    const viewKey = `${vp.x},${vp.y},${vp.zoom}|${[...this.selection].join(",")}`;
    let dirty: Rect | null | "full" = "full";
    if (!this.needFull && viewKey === this.lastViewKey) dirty = dirtyRect(this.lastItems, items);
    this.lastItems = items;
    this.lastViewKey = viewKey;
    this.needFull = false;

    if (dirty === null) {
      this.lastFrame = { kind: "skip" };
      return;
    }

    // 一次套上 dpr、平移、缩放：之后都按画布坐标画
    ctx.setTransform(dpr * vp.zoom, 0, 0, dpr * vp.zoom, dpr * vp.x, dpr * vp.y);

    ctx.save();
    if (dirty === "full") {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas!.width, this.canvas!.height);
      ctx.restore();
      this.lastFrame = { kind: "full" };
    } else {
      // 只擦、只画脏区：先剪出这块区域，外面的像素原样不动
      // 擦的范围必须盖住上一帧画出去的所有像素。
      // 选中框是在元素外面再描一圈：往外 1 + 线宽一半 1 = 2 像素；
      // 元素转过时，框的角会斜着再往外多出一点（约 2√2），边缘还有抗锯齿的半透明像素。
      // 只留 2 像素会擦不干净，旧框留下一道道"轨迹"，所以多留一些。
      const pad = 4 / vp.zoom + 1 / (dpr * vp.zoom);
      const area = { x: dirty.x - pad, y: dirty.y - pad, width: dirty.width + 2 * pad, height: dirty.height + 2 * pad };
      ctx.beginPath();
      ctx.rect(area.x, area.y, area.width, area.height);
      ctx.clip();
      ctx.clearRect(area.x, area.y, area.width, area.height);
      this.lastFrame = { kind: "dirty", area };
    }

    for (const item of items) {
      // 脏区模式下，和脏区碰不到的元素不用画（脏区外的像素本来就是对的）
      if (dirty !== "full" && !rectIntersects(boundsOf(item), dirty)) continue;
      this.drawItem(ctx, item, vp.zoom);
    }
    ctx.restore();
  }

  private drawItem(ctx: CanvasRenderingContext2D, item: PaintItem, zoom: number): void {
    ctx.save();
    // 绕元素中心转：先把原点挪到中心，转，再按"中心为原点"画
    ctx.translate(item.x + item.width / 2, item.y + item.height / 2);
    ctx.rotate((item.rotation * Math.PI) / 180);
    const left = -item.width / 2;
    const top = -item.height / 2;
    if (item.kind === "group") {
      ctx.setLineDash([4 / zoom, 4 / zoom]);
      ctx.strokeStyle = "#888";
      ctx.lineWidth = 1 / zoom;
      ctx.strokeRect(left, top, item.width, item.height);
      ctx.setLineDash([]);
    } else if (item.kind === "text") {
      // 模块 18：Canvas 不会自己换行，按 layoutRich 排好的每一行、每一截一段段画
      drawRichText(ctx, item.rich!, item.width, left, top);
    } else {
      ctx.fillStyle = item.fill ?? "transparent";
      ctx.fillRect(left, top, item.width, item.height);
    }
    if (this.selection.has(item.id)) {
      ctx.strokeStyle = "#1e90ff";
      ctx.lineWidth = 2 / zoom; // 线宽除以 zoom，放大缩小时屏幕上都是 2 像素
      ctx.strokeRect(left - 1 / zoom, top - 1 / zoom, item.width + 2 / zoom, item.height + 2 / zoom);
    }
    ctx.restore();
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.canvas?.remove();
    this.canvas = null;
    this.ctx = null;
    this.lastItems = [];
  }
}
