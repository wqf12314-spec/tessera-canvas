import { test } from 'node:test'
import assert from 'node:assert/strict'
import { offsetToSpanPos, spanPosToOffset } from './selectionMap.ts'

// 三个 span："Hello "（6 个字）、"加粗"（2 个字）、"和"（1 个字）
const texts = ['Hello ', '加粗', '和']

test('span 里的位置 → 全文第几个字：前面 span 的字数加起来再加偏移', () => {
  assert.equal(spanPosToOffset(texts, { spanIndex: 0, offsetInSpan: 3 }), 3)
  assert.equal(spanPosToOffset(texts, { spanIndex: 1, offsetInSpan: 1 }), 7) // 6 + 1
  assert.equal(spanPosToOffset(texts, { spanIndex: 2, offsetInSpan: 1 }), 9) // 6 + 2 + 1
})

test('全文第几个字 → 落在哪个 span 的第几个字', () => {
  assert.deepEqual(offsetToSpanPos(texts, 0), { spanIndex: 0, offsetInSpan: 0 })
  assert.deepEqual(offsetToSpanPos(texts, 7), { spanIndex: 1, offsetInSpan: 1 })
})

test('正好在交界：算前一个 span 的末尾', () => {
  assert.deepEqual(offsetToSpanPos(texts, 6), { spanIndex: 0, offsetInSpan: 6 })
  assert.deepEqual(offsetToSpanPos(texts, 8), { spanIndex: 1, offsetInSpan: 2 })
})

test('超出全文放到最后；没有 span 时是 0', () => {
  assert.deepEqual(offsetToSpanPos(texts, 99), { spanIndex: 2, offsetInSpan: 1 })
  assert.deepEqual(offsetToSpanPos([], 3), { spanIndex: 0, offsetInSpan: 0 })
})

test('来回换算一圈，每个位置都回到自己', () => {
  for (let i = 0; i <= 9; i++) assert.equal(spanPosToOffset(texts, offsetToSpanPos(texts, i)), i)
})
