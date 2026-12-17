import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromPieces, insertText } from './richText.ts'
import { TextHistory } from './textHistory.ts'

const empty = fromPieces([])

/** 从空文字开始，在 times 这些时间点一个字一个字打进 chars */
function typeChars(h: TextHistory, chars: string, times: number[]) {
  let rich = empty
  ;[...chars].forEach((ch, i) => {
    const next = insertText(rich, i, ch)
    h.record({ before: rich, after: next, caretBefore: i, caretAfter: i + 1 }, 'typing', times[i]!)
    rich = next
  })
  return rich
}

test('连续快速打 3 个字 = 1 步，撤销一下全没了', () => {
  const h = new TextHistory(500)
  typeChars(h, 'abc', [0, 100, 200])
  assert.equal(h.undoCount, 1)
  assert.equal(h.undo()!.rich.text, '')
})

test('停顿超过 500ms 就切成新的一步', () => {
  const h = new TextHistory(500)
  typeChars(h, 'abc', [0, 100, 900])
  assert.equal(h.undoCount, 2)
  assert.equal(h.undo()!.rich.text, 'ab')
})

test('撤销后再打字：重做栈清空，而且不会并进撤销前那一步', () => {
  const h = new TextHistory(500)
  const ab = typeChars(h, 'ab', [0, 100])
  const back = h.undo()!
  assert.equal(h.redoCount, 1)
  const x = insertText(back.rich, 0, 'x')
  h.record({ before: back.rich, after: x, caretBefore: 0, caretAfter: 1 }, 'typing', 150)
  assert.equal(h.redoCount, 0)
  assert.equal(h.undoCount, 1)
  assert.notEqual(ab, x)
})

test('打字和加粗不合并；重做回到改之后', () => {
  const h = new TextHistory(500)
  const ab = typeChars(h, 'ab', [0, 100])
  const bold = { ...ab, runs: [{ start: 0, end: 2, style: { bold: true } }] }
  h.record({ before: ab, after: bold, caretBefore: 0, caretAfter: 2 }, 'style', 150)
  assert.equal(h.undoCount, 2)
  h.undo()
  assert.equal(h.redo()!.rich, bold)
})
