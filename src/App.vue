<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { addNode, bringToFront, createDocument } from "./core/scene.ts";
import { createViewport, panBy, screenToWorld, zoomAt } from "./core/viewport.ts";
import { hitTest } from "./core/hitTest.ts";
import type { NodeId, Point } from "./core/types.ts";
import { beginDrag, dragTo, type DragState } from "./interaction/drag.ts";
import { DomRenderer } from "./render/DomRenderer.ts";

// ⑥ 界面层：只负责按钮和放画布的容器；画法全交给渲染层
const stage = ref<HTMLDivElement | null>(null);
const doc = createDocument();
const renderer = new DomRenderer();
// 视口、选中都是交互状态，不放进 doc（不存档、不进撤销）
const viewport = ref(createViewport());
const selection = ref(new Set<NodeId>());

addNode(doc, { id: "A", parentId: null, x: 40, y: 40, width: 120, height: 80, rotation: 0, type: "rect", fill: "#e06c75" });
addNode(doc, { id: "G", parentId: null, x: 120, y: 80, width: 200, height: 140, rotation: 0, type: "group", children: [] });
addNode(doc, { id: "R", parentId: "G", x: 20, y: 20, width: 100, height: 60, rotation: 0, type: "rect", fill: "#61afef" });
addNode(doc, { id: "B", parentId: null, x: 90, y: 60, width: 100, height: 100, rotation: 0, type: "rect", fill: "#98c379" });

function draw() {
  renderer.render(doc, viewport.value, selection.value);
}

function moveGroup() {
  doc.nodes.G!.x += 20; // 只改组一个数，R 跟着走
  draw();
}
function raiseA() {
  bringToFront(doc, "A");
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

// 按下时决定这一次是"拖元素"还是"拖画布"，松开前不变
let drag: DragState | null = null; // 拖元素：记的是画布坐标的起点
let panLast: Point | null = null; // 拖画布：记的是上一次的屏幕坐标

function onPointerDown(e: PointerEvent) {
  const screen = screenPointOf(e);
  const world = screenToWorld(viewport.value, screen);
  const hit = hitTest(doc, world);
  if (hit) {
    selection.value = new Set([hit]);
    drag = beginDrag(doc, hit, world);
  } else {
    selection.value = new Set();
    panLast = screen;
  }
  // 鼠标拖出窗口也继续收到 move / up，不会"松了手元素还粘在鼠标上"
  stage.value!.setPointerCapture(e.pointerId);
  draw();
}

function onPointerMove(e: PointerEvent) {
  const screen = screenPointOf(e);
  if (drag) {
    dragTo(doc, drag, screenToWorld(viewport.value, screen));
    draw();
  } else if (panLast) {
    viewport.value = panBy(viewport.value, screen.x - panLast.x, screen.y - panLast.y);
    panLast = screen;
    draw();
  }
}

function onPointerUp() {
  drag = null;
  panLast = null;
}

onMounted(() => {
  renderer.mount(stage.value!);
  draw();
});
onBeforeUnmount(() => renderer.destroy());
</script>

<template>
  <div class="toolbar">
    <button @click="moveGroup">组 G 右移 20</button>
    <button @click="raiseA">A 置顶</button>
    <span>缩放 {{ Math.round(viewport.zoom * 100) }}%</span>
    <span>选中 {{ [...selection].join(", ") || "无" }}</span>
  </div>
  <div
    ref="stage"
    class="stage"
    @wheel="onWheel"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
  ></div>
</template>

<style>
body { margin: 0; font-family: sans-serif; }
.toolbar { padding: 8px; display: flex; gap: 12px; align-items: center; border-bottom: 1px solid #ddd; }
.stage { height: calc(100vh - 50px); background: #fafafa; touch-action: none; user-select: none; }
</style>
