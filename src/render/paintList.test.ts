import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, bringToFront, createDocument } from '../core/scene.ts'
import type { GroupNode, RectNode } from '../core/types.ts'
import { paintList } from './paintList.ts'

const rect = (id: string, parentId: string | null, x: number, y: number): RectNode => ({
  id, parentId, x, y, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'red',
})
const group = (id: string, parentId: string | null, x: number, y: number): GroupNode => ({
  id, parentId, x, y, width: 50, height: 50, rotation: 0, type: 'group', children: [],
})

function sample() {
  const doc = createDocument()
  addNode(doc, rect('A', null, 0, 0))
  addNode(doc, group('G', null, 100, 50))
  addNode(doc, rect('R', 'G', 10, 5))
  addNode(doc, rect('B', null, 0, 0))
  return doc
}

test('paintList 按叠放顺序列出：先画的在下面，组先画自己再画孩子', () => {
  assert.deepEqual(paintList(sample()).map((item) => item.id), ['A', 'G', 'R', 'B'])
})

test('paintList 给出的是真实位置，不是局部坐标', () => {
  const r = paintList(sample()).find((item) => item.id === 'R')
  assert.deepEqual([r?.x, r?.y], [110, 55])
})

test('置顶后绘制顺序跟着变', () => {
  const doc = sample()
  bringToFront(doc, 'A')
  assert.deepEqual(paintList(doc).map((item) => item.id), ['G', 'R', 'B', 'A'])
})
