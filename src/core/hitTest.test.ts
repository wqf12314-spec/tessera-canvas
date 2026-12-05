import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, createDocument } from './scene.ts'
import type { GroupNode, RectNode } from './types.ts'
import { hitTest } from './hitTest.ts'

const rect = (id: string, parentId: string | null, x: number, y: number): RectNode => ({
  id, parentId, x, y, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'red',
})
const group = (id: string, x: number, y: number): GroupNode => ({
  id, parentId: null, x, y, width: 50, height: 50, rotation: 0, type: 'group', children: [],
})

test('两个重叠时，点中的是上面那个（数组后面的）', () => {
  const doc = createDocument()
  addNode(doc, rect('A', null, 0, 0))
  addNode(doc, rect('B', null, 5, 5))
  assert.equal(hitTest(doc, { x: 7, y: 7 }), 'B')
  assert.equal(hitTest(doc, { x: 2, y: 2 }), 'A')
})

test('组里的元素按真实位置判断', () => {
  const doc = createDocument()
  addNode(doc, group('G', 100, 50))
  addNode(doc, rect('R', 'G', 10, 5)) // 真实位置 (110, 55)
  assert.equal(hitTest(doc, { x: 112, y: 57 }), 'R')
  assert.equal(hitTest(doc, { x: 12, y: 7 }), null)
})

test('点在空白处返回 null', () => {
  const doc = createDocument()
  addNode(doc, rect('A', null, 0, 0))
  assert.equal(hitTest(doc, { x: 50, y: 50 }), null)
})
