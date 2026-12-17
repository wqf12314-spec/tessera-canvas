import { test } from 'node:test'
import assert from 'node:assert/strict'
import { styleAt } from './styleAt.ts'

const B = { bold: true }
const R = { color: '#e53935' }
const runs = [{ start: 0, end: 2, style: {} }, { start: 2, end: 4, style: B }, { start: 4, end: 5, style: R }]

test('最开头看第 0 个字', () => {
  assert.deepEqual(styleAt(runs, 0), {})
})
test('交界处看左边：c|d 加粗、d|e 也是加粗', () => {
  assert.deepEqual(styleAt(runs, 3), B)
  assert.deepEqual(styleAt(runs, 4), B)
})
test('最后面看最后一个字；空文字返回 {}', () => {
  assert.deepEqual(styleAt(runs, 5), R)
  assert.deepEqual(styleAt([], 0), {})
})
