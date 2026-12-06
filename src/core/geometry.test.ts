import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rectContains, rectFromPoints, rectIntersects } from './geometry.ts'

test('rectFromPoints 往左上拖也得到正的宽高', () => {
  assert.deepEqual(rectFromPoints({ x: 50, y: 40 }, { x: 10, y: 20 }), { x: 10, y: 20, width: 40, height: 20 })
})

test('rectContains 整个在里面才算', () => {
  const box = { x: 0, y: 0, width: 100, height: 100 }
  assert.equal(rectContains(box, { x: 10, y: 10, width: 20, height: 20 }), true)
  assert.equal(rectContains(box, { x: 90, y: 10, width: 20, height: 20 }), false)
})

test('rectIntersects 碰到就算，分开就不算', () => {
  const a = { x: 0, y: 0, width: 10, height: 10 }
  assert.equal(rectIntersects(a, { x: 5, y: 5, width: 10, height: 10 }), true)
  assert.equal(rectIntersects(a, { x: 20, y: 0, width: 10, height: 10 }), false) // 在右边
  assert.equal(rectIntersects(a, { x: 0, y: 20, width: 10, height: 10 }), false) // 在下边
  assert.equal(rectIntersects(a, { x: 2, y: 2, width: 3, height: 3 }), true) // 完全在里面也算相交
})
