<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { addNode, bringToFront, createDocument } from './core/scene.ts'
import { DomRenderer } from './render/DomRenderer.ts'

// ⑥ 界面层：只负责按钮和放画布的容器；画法全交给渲染层
const stage = ref<HTMLDivElement | null>(null)
const doc = createDocument()
const renderer = new DomRenderer()

addNode(doc, { id: 'A', parentId: null, x: 40, y: 40, width: 120, height: 80, rotation: 0, type: 'rect', fill: '#e06c75' })
addNode(doc, { id: 'G', parentId: null, x: 120, y: 80, width: 200, height: 140, rotation: 0, type: 'group', children: [] })
addNode(doc, { id: 'R', parentId: 'G', x: 20, y: 20, width: 100, height: 60, rotation: 0, type: 'rect', fill: '#61afef' })
addNode(doc, { id: 'B', parentId: null, x: 90, y: 60, width: 100, height: 100, rotation: 0, type: 'rect', fill: '#98c379' })

function moveGroup() {
  doc.nodes.G!.x += 20 // 只改组一个数，R 跟着走
  renderer.render(doc)
}
function raiseA() {
  bringToFront(doc, 'A')
  renderer.render(doc)
}

onMounted(() => {
  renderer.mount(stage.value!)
  renderer.render(doc)
})
onBeforeUnmount(() => renderer.destroy())
</script>

<template>
  <div class="toolbar">
    <button @click="moveGroup">组 G 右移 20</button>
    <button @click="raiseA">A 置顶</button>
  </div>
  <div ref="stage" class="stage"></div>
</template>

<style>
body { margin: 0; font-family: sans-serif; }
.toolbar { padding: 8px; display: flex; gap: 8px; border-bottom: 1px solid #ddd; }
.stage { height: calc(100vh - 50px); background: #fafafa; }
</style>
