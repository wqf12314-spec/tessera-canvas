import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rectToVertices } from './rectToVertices.ts'

test('一个矩形 → abc + acd 共 12 个数', () => {
  assert.deepEqual(rectToVertices(10, 20, 30, 10), [10, 20, 40, 20, 40, 30, 10, 20, 40, 30, 10, 30])
})

test('从原点开始的正方形', () => {
  assert.deepEqual(rectToVertices(0, 0, 5, 5), [0, 0, 5, 0, 5, 5, 0, 0, 5, 5, 0, 5])
})

test('一共 12 个数 = 6 个顶点', () => {
  assert.equal(rectToVertices(1, 2, 3, 4).length, 12)
})
