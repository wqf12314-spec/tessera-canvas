import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromPieces, setAlign } from './richText.ts'
import { layoutRich, wrapLine, LINE_HEIGHT } from './layout.ts'

const ten = () => 10 // 假的量宽度：每个字 10 像素

test('wrapLine：每字 10、最宽 25 → 两个字一行', () => {
  assert.deepEqual(wrapLine('abcde', 25, ten), ['ab', 'cd', 'e'])
})

test('wrapLine：正好放满不换行；空字符串也有一行；一个字比整行宽也得放', () => {
  assert.deepEqual(wrapLine('abc', 30, ten), ['abc'])
  assert.deepEqual(wrapLine('', 30, ten), [''])
  assert.deepEqual(wrapLine('ab', 5, ten), ['a', 'b'])
})

test('layoutRich：换行 + 段落 + 同样式合成一截', () => {
  const rich = fromPieces([['ab', {}], ['cd', { bold: true }], ['\ne', {}]])
  const lay = layoutRich(rich, 30, ten)
  // 第 0 段 "abcd" 宽 40 > 30：切成 "abc" | "d"；第 1 段 "e"
  assert.deepEqual(lay.lines.map((l) => l.segs.map((s) => s.text)), [['ab', 'c'], ['d'], ['e']])
  assert.equal(lay.lines[0]!.segs[1]!.x, 20) // "c" 从第 20 像素开始画
  assert.equal(lay.height, 3 * 18 * LINE_HEIGHT)
})

test('layoutRich：居中把整行往右挪一半空白；空段也占一行', () => {
  const rich = setAlign(fromPieces([['ab\n', {}]]), 0, 0, 'center')
  const lay = layoutRich(rich, 100, ten)
  assert.equal(lay.lines[0]!.segs[0]!.x, 40) // (100 - 20) / 2
  assert.equal(lay.lines.length, 2)
  assert.equal(lay.lines[1]!.segs.length, 0)
})

test('layoutRich：大字号的行更高', () => {
  const lay = layoutRich(fromPieces([['a', { fontSize: 30 }], ['\nb', {}]]), 100, ten)
  assert.deepEqual(lay.lines.map((l) => l.height), [30 * LINE_HEIGHT, 18 * LINE_HEIGHT])
})
