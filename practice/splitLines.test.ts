import { test } from 'node:test'
import assert from 'node:assert/strict'
import { splitLines } from './splitLines.ts'

test('两段', () => {
  assert.deepEqual(splitLines('ab\ncd'), [{ start: 0, end: 2 }, { start: 3, end: 5 }])
})
test('末尾换行 = 多一个空段', () => {
  assert.deepEqual(splitLines('ab\n'), [{ start: 0, end: 2 }, { start: 3, end: 3 }])
})
test('空字符串 = 一个空段', () => {
  assert.deepEqual(splitLines(''), [{ start: 0, end: 0 }])
})
