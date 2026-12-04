// 闭卷练习的测试：不要看 src/core/viewport.ts，在 practice/viewport.ts 里自己写两个函数
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { screenToWorld, worldToScreen } from './viewport.ts'

const vp = { x: 100, y: 50, zoom: 2 }

test('worldToScreen：画布点 × zoom + 平移', () => {
  assert.deepEqual(worldToScreen(vp, { x: 10, y: 5 }), { x: 120, y: 60 })
})

test('screenToWorld：(屏幕点 − 平移) ÷ zoom', () => {
  assert.deepEqual(screenToWorld(vp, { x: 120, y: 60 }), { x: 10, y: 5 })
})

test('两个函数互为反向', () => {
  assert.deepEqual(screenToWorld(vp, worldToScreen(vp, { x: -7, y: 3 })), { x: -7, y: 3 })
})
