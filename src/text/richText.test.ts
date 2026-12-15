import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deleteRange, fromPieces, insertText, lineColOf, runTexts, splitLines } from './richText.ts'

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

test('splitLines：按 \\n 切段，每段 [start, end) 不含换行符', () => {
  assert.deepEqual(splitLines('ab\ncd'), [{ start: 0, end: 2 }, { start: 3, end: 5 }])
  assert.deepEqual(splitLines('ab\n'), [{ start: 0, end: 2 }, { start: 3, end: 3 }]) // 末尾换行 = 多一个空段
  assert.deepEqual(splitLines(''), [{ start: 0, end: 0 }])
  assert.deepEqual(splitLines('\n\n'), [{ start: 0, end: 0 }, { start: 1, end: 1 }, { start: 2, end: 2 }])
})

test('换行就是插一个 \\n：加粗段里回车，runs 照常盖满全文', () => {
  const r = insertText(fromPieces([['ab', {}], ['cd', B]]), 3, '\n') // c|d 中间回车
  assert.equal(r.text, 'abc\nd')
  assert.deepEqual(r.runs.map((x) => [x.start, x.end]), [[0, 2], [2, 5]])
  assert.deepEqual(lineColOf(r.text, 4), { line: 1, col: 0 }) // \n 后面那个字 = 第 1 段开头
  assert.deepEqual(lineColOf(r.text, 3), { line: 0, col: 3 }) // \n 前面 = 第 0 段末尾
})
