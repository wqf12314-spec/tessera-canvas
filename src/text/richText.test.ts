import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deleteRange, fromPieces, insertText, runTexts } from './richText.ts'

const B = { bold: true }
const sample = () => fromPieces([['ab', {}], ['cd', B], ['e', {}]]) // [0,2) [2,4) 加粗 [4,5)

test('fromPieces 自动算出首尾相接的区间', () => {
  assert.deepEqual(sample().runs.map((r) => [r.start, r.end]), [[0, 2], [2, 4], [4, 5]])
})

test('在加粗段中间插字：加粗段变长，后面的整体往后挪', () => {
  const r = insertText(sample(), 3, 'XY')
  assert.equal(r.text, 'abcXYde')
  assert.deepEqual(r.runs.map((x) => [x.start, x.end]), [[0, 2], [2, 6], [6, 7]])
})

test('在交界插字：跟左边那段的样式', () => {
  const r = insertText(sample(), 2, 'X') // ab|cd 中间
  assert.deepEqual(runTexts(r), ['abX', 'cd', 'e'])
})

test('在最开头插字：跟第一段', () => {
  assert.deepEqual(runTexts(insertText(sample(), 0, 'X')), ['Xab', 'cd', 'e'])
})

test('跨段删除：加粗段被删空就去掉，两边普通的合成一段', () => {
  const r = deleteRange(sample(), 1, 4) // 删 "bcd"
  assert.equal(r.text, 'ae')
  assert.deepEqual(runTexts(r), ['ae'])
})

test('全删光留一个空 run，再打字还能用', () => {
  const empty = deleteRange(sample(), 0, 5)
  assert.equal(empty.text, '')
  assert.equal(empty.runs.length, 1)
  assert.deepEqual(runTexts(insertText(empty, 0, '新')), ['新'])
})
