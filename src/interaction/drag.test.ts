import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, createDocument, getNode } from '../core/scene.ts'
import { beginDrag, dragTo } from './drag.ts'

function docWithA() {
  const doc = createDocument()
  addNode(doc, { id: 'A', parentId: null, x: 40, y: 30, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'red' })
  return doc
}

test('元素位置 = 起始位置 + 鼠标总位移', () => {
  const doc = docWithA()
  const state = beginDrag(doc, 'A', { x: 45, y: 35 })
  dragTo(doc, state, { x: 65, y: 25 })
  const a = getNode(doc, 'A')
  assert.deepEqual([a.x, a.y], [60, 20])
})

test('移动很多次，结果只看最后一次鼠标在哪，不会越攒越多', () => {
  const doc = docWithA()
  const state = beginDrag(doc, 'A', { x: 45, y: 35 })
  for (const x of [46, 50, 58, 61, 55]) dragTo(doc, state, { x, y: 35 })
  assert.equal(getNode(doc, 'A').x, 50) // 40 + (55 - 45)
})

test('拖回起点，元素回到原位', () => {
  const doc = docWithA()
  const state = beginDrag(doc, 'A', { x: 45, y: 35 })
  dragTo(doc, state, { x: 300, y: 300 })
  dragTo(doc, state, { x: 45, y: 35 })
  const a = getNode(doc, 'A')
  assert.deepEqual([a.x, a.y], [40, 30])
})
