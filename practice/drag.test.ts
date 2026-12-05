// 闭卷练习的测试：不要看 src/interaction/drag.ts，在 practice/drag.ts 里自己写 beginDrag 和 dragTo
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, createDocument, getNode } from '../src/core/scene.ts'
import { beginDrag, dragTo } from './drag.ts'

function docWithA() {
  const doc = createDocument()
  addNode(doc, { id: 'A', parentId: null, x: 40, y: 30, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'red' })
  return doc
}

test('beginDrag 记下手的起点和纸的起点', () => {
  const state = beginDrag(docWithA(), 'A', { x: 45, y: 35 })
  assert.deepEqual(state, { id: 'A', startPointer: { x: 45, y: 35 }, startNode: { x: 40, y: 30 } })
})

test('dragTo：纸的起点 + 手挪了多远', () => {
  const doc = docWithA()
  const state = beginDrag(doc, 'A', { x: 45, y: 35 })
  dragTo(doc, state, { x: 65, y: 25 })
  const a = getNode(doc, 'A')
  assert.deepEqual([a.x, a.y], [60, 20])
})

test('晃很多下，只看最后一次', () => {
  const doc = docWithA()
  const state = beginDrag(doc, 'A', { x: 45, y: 35 })
  for (const x of [46, 50, 58, 61, 55]) dragTo(doc, state, { x, y: 35 })
  assert.equal(getNode(doc, 'A').x, 50)
})
