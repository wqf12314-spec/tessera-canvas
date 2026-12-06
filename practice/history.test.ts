// 闭卷练习：不要看 src/core/history.ts。在 practice/history.ts 里写一个简化版撤销栈：
// 只记一个数字（元素的 x）改之前 / 改之后。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MiniHistory } from './history.ts'

test('commit 后能撤销、能重做', () => {
  const h = new MiniHistory()
  h.commit(0, 30)
  assert.equal(h.undo(), 0) // 撤销：回到改之前
  assert.equal(h.redo(), 30) // 重做：回到改之后
})

test('栈空时撤销 / 重做返回 null', () => {
  const h = new MiniHistory()
  assert.equal(h.undo(), null)
  assert.equal(h.redo(), null)
})

test('后进先出：先撤销最近的一步', () => {
  const h = new MiniHistory()
  h.commit(0, 10)
  h.commit(10, 20)
  assert.equal(h.undo(), 10)
  assert.equal(h.undo(), 0)
})

test('没变化不入栈', () => {
  const h = new MiniHistory()
  h.commit(5, 5)
  assert.equal(h.undo(), null)
})

test('撤销后做新编辑，重做栈清空', () => {
  const h = new MiniHistory()
  h.commit(0, 10)
  h.undo()
  h.commit(0, 99)
  assert.equal(h.redo(), null)
})
