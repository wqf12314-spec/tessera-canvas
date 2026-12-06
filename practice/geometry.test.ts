// 闭卷练习：不要看 src/core/geometry.ts，在 practice/geometry.ts 里自己写 rectIntersects
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rectIntersects } from './geometry.ts'

const a = { x: 0, y: 0, width: 10, height: 10 }

test('叠在一起：相交', () => {
  assert.equal(rectIntersects(a, { x: 5, y: 5, width: 10, height: 10 }), true)
})

test('在左 / 右 / 上 / 下：都不相交', () => {
  assert.equal(rectIntersects(a, { x: 20, y: 0, width: 10, height: 10 }), false)
  assert.equal(rectIntersects(a, { x: -20, y: 0, width: 10, height: 10 }), false)
  assert.equal(rectIntersects(a, { x: 0, y: 20, width: 10, height: 10 }), false)
  assert.equal(rectIntersects(a, { x: 0, y: -20, width: 10, height: 10 }), false)
})

test('一个完全在另一个里面：也算相交', () => {
  assert.equal(rectIntersects(a, { x: 2, y: 2, width: 3, height: 3 }), true)
})
