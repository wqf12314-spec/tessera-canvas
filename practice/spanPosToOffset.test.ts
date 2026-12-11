import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spanPosToOffset } from './spanPosToOffset.ts'

const texts = ['Hello 世界，这里有', '加粗', '和']

test('0 号车厢里：前面没有车厢，就是车厢里的偏移', () => {
  assert.equal(spanPosToOffset(texts, { spanIndex: 0, offsetInSpan: 3 }), 3)
})

test('1 号车厢第 1 个字后面：12 + 1 = 13', () => {
  assert.equal(spanPosToOffset(texts, { spanIndex: 1, offsetInSpan: 1 }), 13)
})

test('2 号车厢最开头：12 + 2 + 0 = 14', () => {
  assert.equal(spanPosToOffset(texts, { spanIndex: 2, offsetInSpan: 0 }), 14)
})
