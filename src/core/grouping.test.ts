import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, createDocument, getNode, validateDocument, worldPositionOf } from './scene.ts'
import type { RectNode } from './types.ts'
import { groupNodes, selectTarget, ungroupNode } from './grouping.ts'
import { History } from './history.ts'

const rect = (id: string, x: number, y: number): RectNode => ({
  id, parentId: null, x, y, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'red',
})

function abc() {
  const doc = createDocument()
  addNode(doc, rect('A', 20, 30))
  addNode(doc, rect('B', 50, 40))
  addNode(doc, rect('C', 200, 200))
  return doc
}

test('成组后，每个元素的真实位置不变（不跳）', () => {
  const doc = abc()
  groupNodes(doc, ['A', 'B'], 'G')
  assert.deepEqual(worldPositionOf(doc, 'A'), { x: 20, y: 30 })
  assert.deepEqual(worldPositionOf(doc, 'B'), { x: 50, y: 40 })
  assert.deepEqual([getNode(doc, 'A').x, getNode(doc, 'A').y], [0, 0]) // 局部坐标变了
  assert.deepEqual(doc.rootIds, ['G', 'C'])
  assert.deepEqual(validateDocument(doc), [])
})

test('解组后，真实位置还是不变', () => {
  const doc = abc()
  groupNodes(doc, ['A', 'B'], 'G')
  getNode(doc, 'G').x += 100 // 先把整组挪一下
  ungroupNode(doc, 'G')
  assert.deepEqual(worldPositionOf(doc, 'A'), { x: 120, y: 30 })
  assert.deepEqual(doc.rootIds, ['A', 'B', 'C'])
  assert.equal(doc.nodes.G, undefined)
  assert.deepEqual(validateDocument(doc), [])
})

test('组里再套组：两层都不跳', () => {
  const doc = abc()
  groupNodes(doc, ['A', 'B'], 'G1')
  groupNodes(doc, ['G1', 'C'], 'G2')
  assert.deepEqual(worldPositionOf(doc, 'A'), { x: 20, y: 30 })
  assert.deepEqual(worldPositionOf(doc, 'C'), { x: 200, y: 200 })
  ungroupNode(doc, 'G2')
  assert.deepEqual(worldPositionOf(doc, 'B'), { x: 50, y: 40 })
  assert.deepEqual(validateDocument(doc), [])
})

test('不同层的元素不能成组', () => {
  const doc = abc()
  groupNodes(doc, ['A', 'B'], 'G')
  assert.throws(() => groupNodes(doc, ['A', 'C'], 'X'))
})

test('点子元素先选到最外层组；进入组后选直接孩子', () => {
  const doc = abc()
  groupNodes(doc, ['A', 'B'], 'G1')
  groupNodes(doc, ['G1', 'C'], 'G2')
  assert.equal(selectTarget(doc, 'A', null), 'G2')
  assert.equal(selectTarget(doc, 'A', 'G2'), 'G1')
  assert.equal(selectTarget(doc, 'A', 'G1'), 'A')
})

test('成组能整步撤销', () => {
  const doc = abc()
  const h = new History()
  h.begin(doc, ['A', 'B', 'G'])
  groupNodes(doc, ['A', 'B'], 'G')
  h.commit(doc)
  h.undo(doc)
  assert.deepEqual(doc.rootIds, ['A', 'B', 'C'])
  assert.equal(doc.nodes.G, undefined)
  assert.deepEqual(validateDocument(doc), [])
})
