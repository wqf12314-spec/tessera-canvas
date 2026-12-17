import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deleteRange, fromPieces, insertText, parasOf, setAlign } from './richText.ts'
import { styleAt } from './styleRuns.ts'
import { insertRich } from './clipboard.ts'

const B = { bold: true }
// "ab" 普通 [0,2)、"cd" 加粗 [2,4)、"e" 红色 [4,5)
const sample = () => fromPieces([['ab', {}], ['cd', B], ['e', { color: '#e53935' }]])

test('styleAt：光标处的样式 = 光标左边那个字的样式', () => {
  const runs = sample().runs
  assert.deepEqual(styleAt(runs, 0), {}) // 最开头：看第一个字 a
  assert.deepEqual(styleAt(runs, 2), {}) // b|c：左边是 b，普通
  assert.deepEqual(styleAt(runs, 3), B) // c|d：左边是 c，加粗
  assert.deepEqual(styleAt(runs, 4), B) // d|e：交界处跟左边，加粗
  assert.deepEqual(styleAt(runs, 5), { color: '#e53935' }) // 最后面：左边是 e
})

test('styleAt 跟 insertText 一致：交界处新打的字跟着左边那段', () => {
  const r = insertText(sample(), 4, 'X') // d|e 交界处打 X
  const x = r.runs.find((run) => run.start <= 4 && 4 < run.end)!
  assert.deepEqual(x.style, styleAt(sample().runs, 4))
})

test('对齐按段存：只改光标所在那段', () => {
  const r = setAlign(fromPieces([['ab\ncd\nef', {}]]), 4, 4, 'center') // 光标在第 1 段
  assert.deepEqual(parasOf(r).map((p) => p.align ?? 'left'), ['left', 'center', 'left'])
})

test('居中的段中间回车：两半都居中；删掉换行：合并后用前一段的对齐', () => {
  let r = setAlign(fromPieces([['ab\ncd', {}]]), 0, 0, 'center') // 第 0 段居中
  r = insertText(r, 1, '\n') // a|b 中间回车
  assert.deepEqual(parasOf(r).map((p) => p.align ?? 'left'), ['center', 'center', 'left'])
  r = deleteRange(r, 3, 4) // 删掉 "b" 后面的 \n，第 1、2 段合并
  assert.equal(r.text, 'a\nbcd')
  assert.deepEqual(parasOf(r).map((p) => p.align ?? 'left'), ['center', 'center'])
})

test('粘贴带换行的文字：新段跟着当前段的对齐', () => {
  const r = insertRich(setAlign(fromPieces([['ab', {}]]), 0, 0, 'right'), 1, fromPieces([['X\nY', {}]]))
  assert.equal(r.text, 'aX\nYb')
  assert.deepEqual(parasOf(r).map((p) => p.align ?? 'left'), ['right', 'right'])
})
