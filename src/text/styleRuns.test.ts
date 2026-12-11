import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyStyle, everyHas, normalize, splitAt } from './styleRuns.ts'
import { deleteRange, fromPieces } from './richText.ts'
import type { TextRun } from './richText.ts'

const plain = (len: number): TextRun[] => [{ start: 0, end: len, style: {} }]
const view = (runs: TextRun[]) => runs.map((r) => [r.start, r.end, r.style])

test('splitAt：在中间切成两段；正好在边界上就不切', () => {
  assert.deepEqual(view(splitAt(plain(5), 2)), [[0, 2, {}], [2, 5, {}]])
  assert.deepEqual(view(splitAt(plain(5), 0)), [[0, 5, {}]])
  assert.deepEqual(view(splitAt(plain(5), 5)), [[0, 5, {}]])
})

test('normalize：相邻同样式合并，空段去掉，{bold:false} 当成普通', () => {
  const runs: TextRun[] = [
    { start: 0, end: 2, style: {} },
    { start: 2, end: 2, style: { color: 'red' } },
    { start: 2, end: 4, style: { bold: false } },
    { start: 4, end: 5, style: { bold: true } },
  ]
  assert.deepEqual(view(normalize(runs)), [[0, 4, {}], [4, 5, { bold: true }]])
})

test('加粗中间一段：切成三段', () => {
  assert.deepEqual(view(applyStyle(plain(5), 1, 3, { bold: true })), [[0, 1, {}], [1, 3, { bold: true }], [3, 5, {}]])
})

test('面试题：加粗 [1,3) 再红色 [2,4)，重叠处两个样式都在', () => {
  const runs = applyStyle(applyStyle(plain(5), 1, 3, { bold: true }), 2, 4, { color: 'red' })
  assert.deepEqual(view(runs), [
    [0, 1, {}],
    [1, 2, { bold: true }],
    [2, 3, { bold: true, color: 'red' }],
    [3, 4, { color: 'red' }],
    [4, 5, {}],
  ])
})

test('取消加粗后和两边合回一段', () => {
  const bold = applyStyle(plain(5), 1, 3, { bold: true })
  assert.deepEqual(view(applyStyle(bold, 1, 3, { bold: false })), [[0, 5, {}]])
})

test('everyHas：选中范围里是不是全都加粗了', () => {
  const runs = applyStyle(plain(5), 1, 3, { bold: true })
  assert.equal(everyHas(runs, 1, 3, (s) => !!s.bold), true)
  assert.equal(everyHas(runs, 0, 3, (s) => !!s.bold), false)
})

test('面试题：删掉中间的加粗段，两边普通的合回一段', () => {
  const r = deleteRange(fromPieces([['ab', {}], ['cd', { bold: true }], ['e', {}]]), 2, 4)
  assert.equal(r.text, 'abe')
  assert.deepEqual(view(r.runs), [[0, 3, {}]])
})
