import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, bringToFront, createDocument, getNode } from './scene.ts'
import { History } from './history.ts'

function docWithAB() {
  const doc = createDocument()
  addNode(doc, { id: 'A', parentId: null, x: 0, y: 0, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'red' })
  addNode(doc, { id: 'B', parentId: null, x: 50, y: 0, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'blue' })
  return doc
}

test('撤销回到改之前，重做回到改之后', () => {
  const doc = docWithAB()
  const h = new History()
  h.begin(doc, ['A'])
  getNode(doc, 'A').x = 30
  h.commit(doc)

  h.undo(doc)
  assert.equal(getNode(doc, 'A').x, 0)
  h.redo(doc)
  assert.equal(getNode(doc, 'A').x, 30)
})

test('拖动中改了很多次，只算一步', () => {
  const doc = docWithAB()
  const h = new History()
  h.begin(doc, ['A'])
  for (const x of [1, 5, 12, 20, 33]) getNode(doc, 'A').x = x
  h.commit(doc)
  assert.equal(h.undoCount, 1)
  h.undo(doc)
  assert.equal(getNode(doc, 'A').x, 0) // 一次撤销直接回到拖之前
})

test('一步可以同时改好几个节点（多选一起拖）', () => {
  const doc = docWithAB()
  const h = new History()
  h.begin(doc, ['A', 'B'])
  getNode(doc, 'A').x += 5
  getNode(doc, 'B').x += 5
  h.commit(doc)
  h.undo(doc)
  assert.deepEqual([getNode(doc, 'A').x, getNode(doc, 'B').x], [0, 50])
})

test('没变化不入栈', () => {
  const doc = docWithAB()
  const h = new History()
  h.begin(doc, ['A'])
  assert.equal(h.commit(doc), false)
  assert.equal(h.undoCount, 0)
})

test('撤销后又做了新编辑，重做栈清空', () => {
  const doc = docWithAB()
  const h = new History()
  h.begin(doc, ['A']); getNode(doc, 'A').x = 10; h.commit(doc)
  h.undo(doc)
  assert.equal(h.redoCount, 1)
  h.begin(doc, ['B']); getNode(doc, 'B').x = 99; h.commit(doc)
  assert.equal(h.redoCount, 0)
})

test('根上置顶也能撤销', () => {
  const doc = docWithAB()
  const h = new History()
  h.begin(doc, ['A'])
  bringToFront(doc, 'A')
  h.commit(doc)
  assert.deepEqual(doc.rootIds, ['B', 'A'])
  h.undo(doc)
  assert.deepEqual(doc.rootIds, ['A', 'B'])
})

test('撤销拿到的是一份拷贝，之后改它不会弄脏历史', () => {
  const doc = docWithAB()
  const h = new History()
  h.begin(doc, ['A']); getNode(doc, 'A').x = 10; h.commit(doc)
  h.undo(doc)
  getNode(doc, 'A').x = 777 // 没走 begin/commit 的乱改
  h.redo(doc)
  assert.equal(getNode(doc, 'A').x, 10)
})
