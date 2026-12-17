import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromPieces } from './richText.ts'
import { insertRich, parseRichClipboard, sliceRich } from './clipboard.ts'

const B = { bold: true }
const R = { color: '#e53935' }
// "ab" 普通 [0,2)、"cd" 加粗 [2,4)、"e" 红色 [4,5)
const sample = () => fromPieces([['ab', {}], ['cd', B], ['e', R]])
const spans = (r: { runs: { start: number; end: number; style: object }[] }) => r.runs.map((x) => [x.start, x.end, x.style])

test('sliceRich：截出 [1,4) = "bcd"，区间从 0 重新算', () => {
  const piece = sliceRich(sample(), 1, 4)
  assert.equal(piece.text, 'bcd')
  assert.deepEqual(spans(piece), [[0, 1, {}], [1, 3, B]])
})

test('sliceRich：截在一段中间，只拿这一段被盖住的部分', () => {
  const piece = sliceRich(sample(), 3, 5) // "d" 加粗 + "e" 红色
  assert.deepEqual(spans(piece), [[0, 1, B], [1, 2, R]])
})

test('sliceRich：截空的，留一个空段记住样式', () => {
  assert.deepEqual(spans(sliceRich(sample(), 3, 3)), [[0, 0, B]])
})

test('insertRich：把加粗的 "cd" 粘到最前面，后面整体往后挪', () => {
  const r = insertRich(sample(), 0, sliceRich(sample(), 2, 4))
  assert.equal(r.text, 'cdabcde')
  assert.deepEqual(spans(r), [[0, 2, B], [2, 4, {}], [4, 6, B], [6, 7, R]])
})

test('insertRich：粘进同样式的段里，normalize 合成一段', () => {
  const r = insertRich(sample(), 3, fromPieces([['XY', B]])) // c|d 中间粘加粗的 XY
  assert.equal(r.text, 'abcXYde')
  assert.deepEqual(spans(r), [[0, 2, {}], [2, 6, B], [6, 7, R]])
})

test('剪贴板内部格式：正常的能读回来；结构不对、样式里夹带别的东西都不收', () => {
  const piece = sliceRich(sample(), 1, 4)
  assert.deepEqual(parseRichClipboard(JSON.stringify(piece)), piece)
  assert.equal(parseRichClipboard('不是 JSON'), null)
  assert.equal(parseRichClipboard(JSON.stringify({ text: 'ab', runs: [{ start: 0, end: 1, style: {} }] })), null) // 没盖满
  const evil = parseRichClipboard(JSON.stringify({ text: 'ab', runs: [{ start: 0, end: 2, style: { color: 'red;background:url(x)', onclick: 'x' } }] }))
  assert.deepEqual(evil?.runs[0]?.style, {}) // 不认识的键、不合格式的颜色都丢掉
})
