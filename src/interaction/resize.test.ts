import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, createDocument, getNode, worldPositionOf } from '../core/scene.ts'
import { cornersOf } from '../core/transform.ts'
import { angleFromCenter, beginResize, resizeTo } from './resize.ts'

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

function docWith(rotation: number) {
  const doc = createDocument()
  addNode(doc, { id: 'A', parentId: null, x: 0, y: 0, width: 40, height: 20, rotation, type: 'rect', fill: 'red' })
  return doc
}
const worldCorners = (doc: ReturnType<typeof docWith>) => {
  const n = getNode(doc, 'A')
  return cornersOf({ ...worldPositionOf(doc, 'A'), width: n.width, height: n.height, rotation: n.rotation })
}

test('没转时：往右下拉多少，宽高就加多少', () => {
  const doc = docWith(0)
  const s = beginResize(doc, 'A', { x: 40, y: 20 })
  resizeTo(doc, s, { x: 50, y: 25 })
  const a = getNode(doc, 'A')
  assert.deepEqual([a.x, a.y, a.width, a.height], [0, 0, 50, 25])
})

test('转了 90°：鼠标往下拉 10，长的是宽（元素自己的"右"现在朝下）', () => {
  const doc = docWith(90)
  const s = beginResize(doc, 'A', { x: 0, y: 0 })
  resizeTo(doc, s, { x: 0, y: 10 })
  const a = getNode(doc, 'A')
  assert.ok(near(a.width, 50) && near(a.height, 20))
})

test('转了 30° 拉角：固定的左上角一点都不动', () => {
  const doc = docWith(30)
  const before = worldCorners(doc)[0]!
  const s = beginResize(doc, 'A', { x: 0, y: 0 })
  resizeTo(doc, s, { x: 17, y: 9 })
  const after = worldCorners(doc)[0]!
  assert.ok(near(before.x, after.x) && near(before.y, after.y))
})

test('拉得太小会停在最小尺寸', () => {
  const doc = docWith(0)
  const s = beginResize(doc, 'A', { x: 40, y: 20 })
  resizeTo(doc, s, { x: -100, y: -100 })
  assert.deepEqual([getNode(doc, 'A').width, getNode(doc, 'A').height], [10, 10])
})

test('旋转手柄：在中心正上方是 0°，正右方是 90°', () => {
  assert.equal(angleFromCenter({ x: 0, y: 0 }, { x: 0, y: -50 }), 0)
  assert.equal(angleFromCenter({ x: 0, y: 0 }, { x: 50, y: 0 }), 90)
})
