<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { addNode, bringToFront, createDocument } from "./core/scene.ts";
import { createViewport, panBy, screenToWorld, zoomAt } from "./core/viewport.ts";
import { rectFromPoints, type Rect } from "./core/geometry.ts";
import { boxSelect, toggleSelected } from "./interaction/selection.ts";
import { hitTest } from "./core/hitTest.ts";
import type { NodeId, Point } from "./core/types.ts";
import { beginDrag, dragTo, type DragState } from "./interaction/drag.ts";
import { DomRenderer } from "./render/DomRenderer.ts";
import { CanvasRenderer } from "./render/CanvasRenderer.ts";
import { WebGLRenderer } from "./render/WebGLRenderer.ts";
import type { RenderAdapter } from "./render/RenderAdapter.ts";
import { History } from "./core/history.ts";
import { deserialize, replaceDocument, serialize } from "./core/persist.ts";
import { groupNodes, selectTarget, ungroupNode } from "./core/grouping.ts";
import { getNode, isGroup } from "./core/scene.ts";
import { centerOf, cornersOf, rotatePoint } from "./core/transform.ts";
import { angleFromCenter, beginResize, resizeTo, type ResizeState } from "./interaction/resize.ts";
import { paintList } from "./render/paintList.ts";
import { worldToScreen } from "./core/viewport.ts";
import TextEditor from "./text/TextEditor.vue";
import { fromPieces, type RichText } from "./text/richText.ts";
import { fittedHeight } from "./text/canvasText.ts";
import type { TextNode } from "./core/types.ts";
import { addBenchNodes, frameStats, measureFrames, removeBenchNodes, type FrameStats } from "./bench/benchmark.ts";

// ⑥ 界面层：只负责按钮和放画布的容器；画法全交给渲染层
const stage = ref<HTMLDivElement | null>(null);
const doc = createDocument();
// 上层只认 RenderAdapter 接口；换渲染器只换这一个变量
let renderer: RenderAdapter = new DomRenderer();
const rendererName = ref<"DOM" | "Canvas" | "WebGL">("DOM");
const frameInfo = ref("");
// 视口、选中都是交互状态，不放进 doc（不存档、不进撤销）
const viewport = ref(createViewport());
const selection = ref(new Set<NodeId>());
let history = new History();
const message = ref("");
const STORAGE_KEY = "tessera-document";
// 现在"进入"了哪个组：null = 在最外层。点击选中、框选都只在这一层里挑
const scope = ref<NodeId | null>(null);
// doc 不是响应式的；每次 draw 让 tick +1，手柄位置这类"跟着 doc 变"的界面就会重算
const tick = ref(0);
const undoCount = ref(0);
const redoCount = ref(0);

addNode(doc, { id: "A", parentId: null, x: 40, y: 40, width: 120, height: 80, rotation: 0, type: "rect", fill: "#e06c75" });
addNode(doc, { id: "G", parentId: null, x: 120, y: 80, width: 200, height: 140, rotation: 0, type: "group", children: [] });
addNode(doc, { id: "R", parentId: "G", x: 20, y: 20, width: 100, height: 60, rotation: 0, type: "rect", fill: "#61afef" });
addNode(doc, { id: "B", parentId: null, x: 90, y: 60, width: 100, height: 100, rotation: 0, type: "rect", fill: "#98c379" });

// ---------- 模块 18：文本框 ----------
// 正在编辑哪个文本框：null = 没在编辑。编辑时在它上面盖一个 TextEditor
const editingId = ref<NodeId | null>(null);

/** 文字或宽度变了：按自动换行重新排，高度跟着内容走 */
function fitText(node: TextNode) {
  node.height = fittedHeight(node.rich, node.width);
}

function addText() {
  let n = 1;
  while (doc.nodes[`文字${n}`]) n++;
  const id = `文字${n}`;
  // 放在当前屏幕中间
  const rect = stage.value!.getBoundingClientRect();
  const center = screenToWorld(viewport.value, { x: rect.width / 2, y: rect.height / 2 });
  const rich = fromPieces([["双击编辑文字，", {}], ["支持加粗", { bold: true }], ["、颜色和自动换行", { color: "#c678dd" }]]);
  const node: TextNode = { id, parentId: null, x: center.x - 100, y: center.y - 20, width: 200, height: 0, rotation: 0, type: "text", rich };
  fitText(node);
  history.begin(doc, [id]);
  addNode(doc, node);
  history.commit(doc);
  selection.value = new Set([id]);
  draw();
}

/** 双击文本框：开始编辑。整个编辑过程在画布的撤销里只算一步 */
function startEditing(id: NodeId) {
  history.begin(doc, [id]);
  editingId.value = id;
  selection.value = new Set([id]);
  draw();
}

/** 编辑器每改一下：写回数据、重排高度、重画（编辑框下面的画布同步更新） */
function onTextChange(rich: RichText) {
  const node = getNode(doc, editingId.value!) as TextNode;
  node.rich = rich;
  fitText(node);
  draw();
}

function finishEditing() {
  if (!editingId.value) return;
  editingId.value = null;
  history.commit(doc); // 没改过字就不入栈
  draw();
}

/** 编辑框盖在文本框上：画布坐标 → 屏幕坐标，跟着视口缩放、跟着元素旋转 */
function editorStyle(): Record<string, string> {
  void tick.value;
  const item = paintList(doc).find((it) => it.id === editingId.value);
  if (!item) return { display: "none" };
  const p = worldToScreen(viewport.value, { x: item.x, y: item.y });
  const w = item.width;
  const h = item.height;
  return {
    left: `${p.x}px`,
    top: `${p.y}px`,
    width: `${w}px`,
    // 先按画布坐标排好，再整体缩放；绕自己中心转（跟画布上的画法一样）
    transform: `scale(${viewport.value.zoom}) translate(${w / 2}px, ${h / 2}px) rotate(${item.rotation}deg) translate(${-w / 2}px, ${-h / 2}px)`,
  };
}

function draw() {
  renderer.render(doc, viewport.value, selection.value);
  tick.value++;
  // Canvas 在下一帧才真的画；排在它后面再读"这一帧画了多少"
  if (renderer instanceof CanvasRenderer) {
    const canvasRenderer = renderer;
    requestAnimationFrame(() => {
      const f = canvasRenderer.lastFrame;
      frameInfo.value =
        f.kind === "full" ? "整张重画" :
        f.kind === "dirty" ? `只画脏区 ${Math.round(f.area!.width)}×${Math.round(f.area!.height)}` : "没变化，跳过";
    });
  } else if (renderer instanceof WebGLRenderer) {
    const glRenderer = renderer;
    requestAnimationFrame(() => {
      const f = glRenderer.lastFrame;
      frameInfo.value = `${f.triangles} 个三角形，${f.drawCalls} 次绘制，上传方块 ${f.uploaded}`;
    });
  } else {
    frameInfo.value = "";
  }
  // History 是普通对象，Vue 看不见它的变化，所以每次画完把数字同步出来给按钮用
  undoCount.value = history.undoCount;
  redoCount.value = history.redoCount;
}

// ---------- 压测：N 个方块下，拖一个元素 / 缩放画布各 3 秒，量帧率 ----------
type BenchRow = FrameStats & { renderer: string; count: number; scenario: string };
const benchCount = ref(1000);
const benchRunning = ref(false);
const benchRows = ref<BenchRow[]>([]);
let benchIds: NodeId[] = [];

function clearBench() {
  removeBenchNodes(doc, benchIds);
  benchIds = [];
  draw();
}

async function runBench(scenario: "drag" | "zoom") {
  if (benchRunning.value) return;
  benchRunning.value = true;
  selection.value = new Set();
  removeBenchNodes(doc, benchIds);
  benchIds = addBenchNodes(doc, benchCount.value);
  draw();
  await measureFrames(500, () => {}); // 先等半秒，让第一次整张画完、页面稳定下来
  const a = doc.nodes.A!;
  const start = { x: a.x, y: a.y };
  const vp0 = viewport.value;
  const stamps = await measureFrames(3000, (elapsed) => {
    const t = (elapsed / 1000) * Math.PI;
    if (scenario === "drag") {
      a.x = start.x + 120 * Math.sin(t * 2); // A 在小范围里来回晃，模拟拖拽
      a.y = start.y + 60 * Math.sin(t * 3);
    } else {
      viewport.value = { ...vp0, zoom: vp0.zoom * (1 + 0.3 * Math.sin(t * 2)) }; // 画布一直缩放
    }
    draw();
  });
  a.x = start.x;
  a.y = start.y;
  viewport.value = vp0;
  draw();
  benchRows.value.push({
    ...frameStats(stamps),
    renderer: rendererName.value,
    count: benchCount.value,
    scenario: scenario === "drag" ? "拖一个元素" : "缩放画布",
  });
  benchRunning.value = false;
}

/** 撤销 / 重做可能让选中的组消失（比如撤销成组），把不存在的从选中里去掉 */
function dropMissing() {
  selection.value = new Set([...selection.value].filter((id) => doc.nodes[id]));
  if (scope.value && !doc.nodes[scope.value]) scope.value = null;
}
function undo() {
  if (history.undo(doc)) { dropMissing(); draw(); }
}
function redo() {
  if (history.redo(doc)) { dropMissing(); draw(); }
}
// Ctrl+Z 撤销；Ctrl+Shift+Z 或 Ctrl+Y 重做
window.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key === "g" && !e.shiftKey) { e.preventDefault(); groupSelected(); return; }
  if (key === "g" && e.shiftKey) { e.preventDefault(); ungroupSelected(); return; }
  if (key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
  else if ((key === "z" && e.shiftKey) || key === "y") { e.preventDefault(); redo(); }
});

function moveGroup() {
  history.begin(doc, ["G"]);
  doc.nodes.G!.x += 20; // 只改组一个数，R 跟着走
  history.commit(doc);
  draw();
}
function raiseA() {
  history.begin(doc, ["A"]);
  bringToFront(doc, "A");
  history.commit(doc);
  draw();
}

/** 鼠标在画布容器里的屏幕坐标（相对容器左上角） */
function screenPointOf(e: MouseEvent): Point {
  const rect = stage.value!.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

// 滚轮：围绕鼠标缩放
function onWheel(e: WheelEvent) {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
  viewport.value = zoomAt(viewport.value, screenPointOf(e), factor);
  draw();
}

// 按下时决定这一次是"拖元素"、"拉框选"还是"拖画布"，松开前不变
let drags: DragState[] = []; // 拖元素：选中的每个元素各记一份起点
let panLast: Point | null = null; // 拖画布：记的是上一次的屏幕坐标
const box = ref<{ start: Point; now: Point } | null>(null); // 框选：屏幕坐标的起点和当前点
let spaceDown = false;

window.addEventListener("keydown", (e) => { if (e.code === "Space") spaceDown = true; });
window.addEventListener("keyup", (e) => { if (e.code === "Space") spaceDown = false; });

/**
 * 双击自己判断：两次按下隔得不到 400ms、位置差不到 5 像素就算双击。
 * 不能用浏览器的 dblclick：按下时 setPointerCapture 把鼠标"拴"在画布上以后，
 * 浏览器就不再发 click / dblclick 了（模块 8 的双击进组其实一直没生效，这次一起修好）。
 */
let lastDown = { time: 0, x: 0, y: 0 };
function isDoubleClick(e: PointerEvent, screen: Point): boolean {
  const now = performance.now();
  const double = e.button === 0 && now - lastDown.time < 400 && Math.hypot(screen.x - lastDown.x, screen.y - lastDown.y) < 5;
  // 双击之后清零，免得连点三下被算成两次双击
  lastDown = double ? { time: 0, x: 0, y: 0 } : { time: now, x: screen.x, y: screen.y };
  return double;
}

function onPointerDown(e: PointerEvent) {
  // 正在编辑文字时点到画布别处：先结束编辑
  if (editingId.value) finishEditing();
  const screen = screenPointOf(e);
  if (isDoubleClick(e, screen)) {
    onDoubleClick(screen);
    return;
  }
  const world = screenToWorld(viewport.value, screen);
  // 鼠标抓住，拖出窗口也能收到 move / up
  stage.value!.setPointerCapture(e.pointerId);

  // 中键，或按住空格拖：平移画布
  if (e.button === 1 || spaceDown) {
    panLast = screen;
    return;
  }

  const leaf = hitTest(doc, world);
  // 点中的是最底下的元素，按"当前在哪一层"换成该选的那个（可能是它外面的组）
  const hit = leaf ? selectTarget(doc, leaf, scope.value) : null;
  if (hit) {
    if (e.shiftKey) {
      // Shift + 点：加选 / 取消，不拖
      selection.value = toggleSelected(selection.value, hit);
    } else {
      // 点了没选中的：只选它；点了已选中的：保持多选，一起拖
      if (!selection.value.has(hit)) selection.value = new Set([hit]);
      drags = [...selection.value].map((id) => beginDrag(doc, id, world));
      // 拖拽开始：拍下这几个元素"拖之前"的样子；中间 move 多少次都不记
      history.begin(doc, selection.value);
    }
  } else {
    // 空白处：开始拉框；不按 Shift 就先清空，并退出组
    if (!e.shiftKey) {
      selection.value = new Set();
      scope.value = null;
    }
    box.value = { start: screen, now: screen };
  }
  draw();
}

function onPointerMove(e: PointerEvent) {
  const screen = screenPointOf(e);
  if (resizing) {
    resizeTo(doc, resizing, screenToWorld(viewport.value, screen));
    // 文本框：宽度听手柄的，高度不听，按新宽度重新换行算出来
    const node = getNode(doc, resizing.id);
    if (node.type === "text") fitText(node);
    draw();
  } else if (rotating) {
    getNode(doc, rotating.id).rotation = angleFromCenter(rotating.center, screenToWorld(viewport.value, screen));
    draw();
  } else if (drags.length > 0) {
    const world = screenToWorld(viewport.value, screen);
    for (const d of drags) dragTo(doc, d, world);
    draw();
  } else if (box.value) {
    box.value = { start: box.value.start, now: screen };
  } else if (panLast) {
    viewport.value = panBy(viewport.value, screen.x - panLast.x, screen.y - panLast.y);
    panLast = screen;
    draw();
  }
}

function onPointerUp(e: PointerEvent) {
  if (resizing || rotating) {
    history.commit(doc); // 一次拉伸 / 一次旋转算一步
    resizing = null;
    rotating = null;
    draw();
    return;
  }
  if (box.value) {
    // 屏幕上的框 → 画布上的框，再去比元素
    const a = screenToWorld(viewport.value, box.value.start);
    const b = screenToWorld(viewport.value, box.value.now);
    // 从左往右拖 = 整个框住才选；从右往左拖 = 碰到就选
    const mode = box.value.now.x >= box.value.start.x ? "contain" : "intersect";
    const picked = boxSelect(doc, rectFromPoints(a, b), mode, scope.value);
    selection.value = e.shiftKey ? new Set([...selection.value, ...picked]) : picked;
    box.value = null;
    draw();
  }
  if (drags.length > 0) {
    // 拖拽结束：整次拖动合成一步（只是点了一下没动，就不入栈）
    history.commit(doc);
    draw();
  }
  drags = [];
  panLast = null;
}

/** 框选时页面上显示的虚线框（屏幕坐标，界面层自己画） */
function boxStyle(): Record<string, string> {
  const r: Rect = rectFromPoints(box.value!.start, box.value!.now);
  const dashed = box.value!.now.x >= box.value!.start.x ? "solid" : "dashed";
  return { left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px`, borderStyle: dashed };
}

// 成组：选中的几个（必须同一层）打成一个组，整件事算一步撤销
function groupSelected() {
  const ids = [...selection.value];
  if (ids.length < 2) { message.value = "至少选两个才能成组"; return; }
  let n = 1;
  while (doc.nodes[`组${n}`]) n++;
  const groupId = `组${n}`;
  const parentId = getNode(doc, ids[0]!).parentId;
  // 会被改到的：成员（换爸爸）、新组（从无到有）、原来的爸爸（名单变了）
  history.begin(doc, [...ids, groupId, ...(parentId ? [parentId] : [])]);
  try {
    groupNodes(doc, ids, groupId);
  } catch (err) {
    history.commit(doc); // 什么都没改，不会入栈
    message.value = (err as Error).message;
    return;
  }
  history.commit(doc);
  selection.value = new Set([groupId]);
  message.value = `已成组：${groupId}`;
  draw();
}

// 解组：选中的组拆开，孩子们变成选中
function ungroupSelected() {
  const groups = [...selection.value].filter((id) => isGroup(getNode(doc, id)));
  if (groups.length === 0) { message.value = "选中的不是组"; return; }
  const touched = new Set<NodeId>();
  for (const id of groups) {
    const g = getNode(doc, id);
    touched.add(id);
    if (g.parentId) touched.add(g.parentId);
    if (isGroup(g)) g.children.forEach((c) => touched.add(c));
  }
  history.begin(doc, touched);
  const freed = groups.flatMap((id) => ungroupNode(doc, id));
  history.commit(doc);
  if (scope.value && !doc.nodes[scope.value]) scope.value = null;
  selection.value = new Set(freed);
  draw();
}

// ---- 旋转、缩放手柄：只选中一个普通元素时出现 ----
let resizing: ResizeState | null = null;
let rotating: { id: NodeId; center: { x: number; y: number } } | null = null;

/** 当前唯一选中的普通元素在清单里的那一条（画布坐标，带旋转）；没有就 null */
function selectedItem() {
  void tick.value; // 读一下 tick，让 Vue 知道 doc 变了要重算
  if (selection.value.size !== 1) return null;
  const id = [...selection.value][0]!;
  const item = paintList(doc).find((it) => it.id === id);
  return item && item.kind !== "group" ? item : null;
}

/** 两个手柄在屏幕上的位置：右下角 = 缩放；顶边中点再往外 24 像素 = 旋转 */
function handlePositions() {
  const item = selectedItem();
  if (!item) return null;
  const corners = cornersOf(item);
  const center = centerOf(item);
  const above = { x: center.x, y: item.y - 24 / viewport.value.zoom };
  return {
    resize: worldToScreen(viewport.value, corners[2]!),
    rotate: worldToScreen(viewport.value, rotatePoint(above, center, item.rotation)),
  };
}
const handleStyle = (p: { x: number; y: number }) => ({ left: `${p.x - 5}px`, top: `${p.y - 5}px` });

function onHandleDown(kind: "resize" | "rotate", e: PointerEvent) {
  e.stopPropagation(); // 别让画布的 pointerdown 再处理一次
  const item = selectedItem();
  if (!item) return;
  const world = screenToWorld(viewport.value, screenPointOf(e));
  history.begin(doc, [item.id]);
  if (kind === "resize") resizing = beginResize(doc, item.id, world);
  else rotating = { id: item.id, center: centerOf(item) };
  stage.value!.setPointerCapture(e.pointerId);
}

// 双击：文本框 → 进入编辑；组 → 进入组，选它里面那一层
function onDoubleClick(screen: Point) {
  const world = screenToWorld(viewport.value, screen);
  const hit = hitTest(doc, world);
  if (!hit) return;
  const target = selectTarget(doc, hit, scope.value);
  // 双击的就是文本框本身（不在没进去的组里）：进入编辑
  if (getNode(doc, target).type === "text") {
    startEditing(target);
    return;
  }
  if (isGroup(getNode(doc, target))) {
    scope.value = target;
    selection.value = new Set([selectTarget(doc, hit, target)]);
    draw();
  }
}

// 切换渲染器：拆掉旧的、挂上新的，其他代码一行不改
function switchRenderer() {
  renderer.destroy();
  // DOM → Canvas → WebGL → DOM 轮着换；上层只认 RenderAdapter，换哪个都只改这一个变量
  const next = rendererName.value === "DOM" ? "Canvas" : rendererName.value === "Canvas" ? "WebGL" : "DOM";
  renderer = next === "Canvas" ? new CanvasRenderer() : next === "WebGL" ? new WebGLRenderer() : new DomRenderer();
  rendererName.value = next;
  renderer.mount(stage.value!);
  draw();
}

// 保存：只存作品，不存视口、选中、历史
function save() {
  localStorage.setItem(STORAGE_KEY, serialize(doc));
  message.value = "已保存";
}

// 读取：读坏了就提示，当前画布保持不动
function load(silent = false) {
  const text = localStorage.getItem(STORAGE_KEY);
  if (text === null) {
    if (!silent) message.value = "还没有存档";
    return;
  }
  const result = deserialize(text);
  if (!result.ok) {
    message.value = `存档有问题，没有读取：${result.error}`;
    return;
  }
  replaceDocument(doc, result.doc);
  selection.value = new Set();
  history = new History(); // 换了一份作品，旧的撤销记录对不上了
  message.value = silent ? "已恢复上次的存档" : "已读取";
  draw();
}

onMounted(() => {
  renderer.mount(stage.value!);
  load(true); // 打开页面自动恢复
  draw();
});
onBeforeUnmount(() => renderer.destroy());
</script>

<template>
  <div class="toolbar">
    <button @click="moveGroup">组 G 右移 20</button>
    <button @click="raiseA">A 置顶</button>
    <button :disabled="undoCount === 0" @click="undo">撤销 ({{ undoCount }})</button>
    <button :disabled="redoCount === 0" @click="redo">重做 ({{ redoCount }})</button>
    <button @click="groupSelected">成组 (Ctrl+G)</button>
    <button @click="ungroupSelected">解组 (Ctrl+Shift+G)</button>
    <button @click="addText">加文字</button>
    <span v-if="selectedItem()" class="tip">角度 {{ selectedItem()!.rotation }}°</span>
    <span v-if="scope" class="tip">已进入 {{ scope }}（点空白退出）</span>
    <button @click="switchRenderer">渲染：{{ rendererName }}（点击切换）</button>
    <span v-if="frameInfo" class="tip">{{ frameInfo }}</span>
    <button @click="save">保存</button>
    <button @click="load()">读取</button>
    <span v-if="message" class="tip">{{ message }}</span>
    <span>缩放 {{ Math.round(viewport.zoom * 100) }}%</span>
    <span>选中 {{ [...selection].join(", ") || "无" }}</span>
    <span class="tip">Shift 加选 · 空白处拖框（左→右整个框住，右→左碰到就算）· 空格或中键拖画布</span>
  </div>
  <!-- 编辑文本框时，文字工具栏出现在这里（TextEditor 用 Teleport 送过来） -->
  <div id="text-toolbar" class="toolbar"><span v-if="!editingId" class="tip">文字工具：点"加文字"，双击文本框编辑，Esc 或点别处结束</span></div>
  <div class="toolbar">
    <span>压测</span>
    <select v-model.number="benchCount" :disabled="benchRunning">
      <option :value="1000">1000 个</option>
      <option :value="5000">5000 个</option>
      <option :value="10000">10000 个</option>
    </select>
    <button :disabled="benchRunning" @click="runBench('drag')">拖一个元素 3 秒</button>
    <button :disabled="benchRunning" @click="runBench('zoom')">缩放画布 3 秒</button>
    <button :disabled="benchRunning" @click="clearBench">清除压测方块</button>
    <span class="tip">{{ benchRunning ? "测量中，别动鼠标…" : `当前渲染：${rendererName}。切换渲染后再测一遍，结果在左下角累计` }}</span>
  </div>
  <div v-if="benchRows.length" class="bench-panel" @pointerdown.stop>
    <table>
      <tr><th>渲染</th><th>数量</th><th>场景</th><th>平均 FPS</th><th>平均每帧</th><th>最慢一帧</th><th>掉帧</th></tr>
      <tr v-for="(r, i) in benchRows" :key="i">
        <td>{{ r.renderer }}</td><td>{{ r.count }}</td><td>{{ r.scenario }}</td><td>{{ r.avgFps }}</td>
        <td>{{ r.avgMs }} ms</td><td>{{ r.worstMs }} ms</td><td>{{ r.jank }} / {{ r.frames }}</td>
      </tr>
    </table>
    <button @click="benchRows = []">清空结果</button>
  </div>
  <div
    ref="stage"
    class="stage"
    @wheel="onWheel"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
  >
    <div v-if="box" class="box" :style="boxStyle()"></div>
    <template v-if="handlePositions()">
      <div class="handle resize" :style="handleStyle(handlePositions()!.resize)" @pointerdown="onHandleDown('resize', $event)"></div>
      <div class="handle rotate" :style="handleStyle(handlePositions()!.rotate)" @pointerdown="onHandleDown('rotate', $event)"></div>
    </template>
    <div v-if="editingId" class="text-overlay" :style="editorStyle()">
      <TextEditor :key="editingId" embedded :initial="(getNode(doc, editingId) as TextNode).rich" @change="onTextChange" @exit="finishEditing" />
    </div>
  </div>
  <TextEditor />
</template>

<style>
body { margin: 0; font-family: sans-serif; }
.toolbar { padding: 8px; display: flex; gap: 12px; align-items: center; border-bottom: 1px solid #ddd; }
.stage { position: relative; height: calc(100vh - 150px); background: #fafafa; touch-action: none; user-select: none; }
.tip { color: #888; font-size: 12px; }
.handle { position: absolute; width: 10px; height: 10px; background: #fff; border: 2px solid #1e90ff; z-index: 2; box-sizing: border-box; }
.handle.resize { cursor: nwse-resize; }
.handle.rotate { border-radius: 50%; cursor: grab; }
.bench-panel { position: fixed; left: 16px; bottom: 16px; padding: 8px; background: #fff; border: 1px solid #ccc; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,.12); z-index: 10; font-size: 12px; }
.bench-panel td, .bench-panel th { padding: 2px 8px; text-align: left; }
.text-overlay { position: absolute; transform-origin: 0 0; z-index: 3; user-select: text; }
#text-toolbar { min-height: 30px; }
.box { position: absolute; border: 1px solid #1e90ff; background: rgba(30, 144, 255, 0.08); pointer-events: none; z-index: 1; }
</style>
