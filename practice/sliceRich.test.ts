import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sliceRich } from './sliceRich.ts'

const B = { bold: true }
const R = { color: '#e53935' }
const sample = () => ({ text: 'abcde', runs: [{ start: 0, end: 2, style: {} }, { start: 2, end: 4, style: B }, { start: 4, end: 5, style: R }] })

test('截 [1,4) = "bcd"', () => {
  assert.deepEqual(sliceRich(sample(), 1, 4), { text: 'bcd', runs: [{ start: 0, end: 1, style: {} }, { start: 1, end: 3, style: B }] })
})
test('截 [3,5)：加粗的 d + 红色的 e', () => {
  assert.deepEqual(sliceRich(sample(), 3, 5), { text: 'de', runs: [{ start: 0, end: 1, style: B }, { start: 1, end: 2, style: R }] })
})
test('截全部 = 原样', () => {
  assert.deepEqual(sliceRich(sample(), 0, 5), sample())
})
