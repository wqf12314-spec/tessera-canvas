import { test } from 'node:test'
import assert from 'node:assert/strict'
import { splitAt } from './splitAt.ts'

const B = { bold: true }

test('在中间剪一刀：变两段，样式不变', () => {
  assert.deepEqual(splitAt([{ start: 0, end: 5, style: B }], 2), [
    { start: 0, end: 2, style: B },
    { start: 2, end: 5, style: B },
  ])
})

test('正好在边界上：不用剪', () => {
  const runs = [{ start: 0, end: 2, style: {} }, { start: 2, end: 5, style: B }]
  assert.deepEqual(splitAt(runs, 2), runs)
  assert.deepEqual(splitAt(runs, 0), runs)
  assert.deepEqual(splitAt(runs, 5), runs)
})

test('多段里只剪 index 所在的那一段', () => {
  const runs = [{ start: 0, end: 2, style: {} }, { start: 2, end: 5, style: B }]
  assert.deepEqual(splitAt(runs, 3), [
    { start: 0, end: 2, style: {} },
    { start: 2, end: 3, style: B },
    { start: 3, end: 5, style: B },
  ])
})
