// 闭卷练习：不要看 src/core/transform.ts。在 practice/rotate.ts 里写 containsPoint：
// 点 p 在不在转过的矩形 box 里？rotatePoint 已经给你了，直接 import 用。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { containsPoint } from './rotate.ts'

test('没转时：和模块 4 一样', () => {
  const box = { x: 0, y: 0, width: 100, height: 50, rotation: 0 }
  assert.equal(containsPoint(box, { x: 10, y: 10 }), true)
  assert.equal(containsPoint(box, { x: 10, y: 80 }), false)
})

test('转了 45°：中心还在里面，原来的角落已经不在了', () => {
  const box = { x: 0, y: 0, width: 100, height: 100, rotation: 45 }
  assert.equal(containsPoint(box, { x: 50, y: 50 }), true)
  assert.equal(containsPoint(box, { x: 2, y: 2 }), false)
})

test('转了 90°：宽 100 高 20 的横条竖起来了', () => {
  const box = { x: 0, y: 40, width: 100, height: 20, rotation: 90 } // 中心 (50, 50)
  assert.equal(containsPoint(box, { x: 50, y: 5 }), true) // 竖起来后上面这里有了
  assert.equal(containsPoint(box, { x: 5, y: 50 }), false) // 原来左边这里没了
})
