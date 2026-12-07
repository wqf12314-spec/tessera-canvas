// 闭卷练习：不要看 src/core/grouping.ts 和 src/render/paintList.ts
// 在 practice/group.ts 里写三个函数：toLocal、toWorld、unionBounds
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toLocal, toWorld, unionBounds } from './group.ts'

const group = { x: 100, y: 50 } // 组在画布上的位置

test('toLocal：成组时，真实位置 − 组的位置', () => {
  assert.deepEqual(toLocal({ x: 110, y: 55 }, group), { x: 10, y: 5 })
})

test('toWorld：解组时，局部 + 组的位置', () => {
  assert.deepEqual(toWorld({ x: 10, y: 5 }, group), { x: 110, y: 55 })
})

test('unionBounds：刚好包住所有框的大框', () => {
  const boxes = [
    { x: 0, y: 0, width: 10, height: 10 },
    { x: 30, y: 20, width: 10, height: 5 },
  ]
  assert.deepEqual(unionBounds(boxes), { x: 0, y: 0, width: 40, height: 25 })
})
