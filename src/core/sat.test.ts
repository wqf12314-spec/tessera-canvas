import { test } from 'node:test'
import assert from 'node:assert/strict'
import { project, rotatedRectsIntersect } from './sat.ts'
import { boundsOfPoints, cornersOf } from './transform.ts'
import { rectIntersects } from './geometry.ts'

const box = (x: number, y: number, width: number, height: number, rotation = 0) => ({ x, y, width, height, rotation })

test('project：投影到 x 轴上，就是看 x 从多少到多少', () => {
  assert.deepEqual(project([{ x: 3, y: 9 }, { x: 7, y: 1 }], { x: 1, y: 0 }), { min: 3, max: 7 })
})

test('都没转：和 AABB 结果一样', () => {
  assert.equal(rotatedRectsIntersect(box(0, 0, 10, 10), box(5, 5, 10, 10)), true)
  assert.equal(rotatedRectsIntersect(box(0, 0, 10, 10), box(20, 0, 10, 10)), false)
})

test('关键情况：正框说"碰到了"，其实没碰到，只有 SAT 判断对', () => {
  const diamond = box(0, 0, 100, 100, 45) // 转 45° 变成菱形，正框是 (-20.7 ~ 120.7)
  const corner = box(105, 105, 10, 10) // 放在菱形的正框右下角里，但离菱形本身还很远
  const outline = boundsOfPoints(cornersOf(diamond))
  assert.equal(rectIntersects(outline, corner), true) // 用正框粗算：误判成碰到
  assert.equal(rotatedRectsIntersect(diamond, corner), false) // SAT：没碰到
})

test('两个都转过、真的叠在一起：碰到', () => {
  assert.equal(rotatedRectsIntersect(box(0, 0, 100, 20, 30), box(40, 0, 20, 100, -20)), true)
})
