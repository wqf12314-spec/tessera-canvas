import { test } from 'node:test'
import assert from 'node:assert/strict'
import { containsPoint, cornersOf, rotatePoint } from './transform.ts'

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

test('rotatePoint：右边的点绕原点顺时针转 90° 到下边（屏幕 y 往下）', () => {
  const p = rotatePoint({ x: 10, y: 0 }, { x: 0, y: 0 }, 90)
  assert.ok(near(p.x, 0) && near(p.y, 10))
})

test('cornersOf：没转时就是四个角', () => {
  assert.deepEqual(cornersOf({ x: 0, y: 0, width: 20, height: 10, rotation: 0 }), [
    { x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 10 },
  ])
})

test('cornersOf：转 90° 后，宽 20 高 10 的框竖了起来', () => {
  const [tl] = cornersOf({ x: 0, y: 0, width: 20, height: 10, rotation: 90 })
  // 中心 (10, 5)；原左上角 (0, 0) 绕中心顺时针转 90° → (15, -5)
  assert.ok(near(tl!.x, 15) && near(tl!.y, -5))
})

test('containsPoint：转了 45°，原来的角落已经不在里面了', () => {
  const box = { x: 0, y: 0, width: 100, height: 100, rotation: 45 }
  assert.equal(containsPoint(box, { x: 50, y: 50 }), true) // 中心
  assert.equal(containsPoint(box, { x: 2, y: 2 }), false) // 没转时的左上角
})
