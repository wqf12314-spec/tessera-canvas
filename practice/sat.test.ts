// 闭卷练习：不要看 src/core/sat.ts。在 practice/sat.ts 里写两个函数：
// project(点们, 方向) → 影子 {min, max}；intersects(A 的角, B 的角, 要试的轴) → 碰没碰到
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intersects, project } from './sat.ts'

test('project：投到横向就是看 x 的范围', () => {
  assert.deepEqual(project([{ x: 3, y: 9 }, { x: 7, y: 1 }], { x: 1, y: 0 }), { min: 3, max: 7 })
})

test('project：投到斜向 (1, 1) 就是 x + y', () => {
  assert.deepEqual(project([{ x: 3, y: 9 }, { x: 7, y: 1 }], { x: 1, y: 1 }), { min: 8, max: 12 })
})

// 讲解里那两个：菱形和角落的小方块
const diamond = [{ x: 170, y: 70 }, { x: 240, y: 140 }, { x: 170, y: 210 }, { x: 100, y: 140 }]
const square = [{ x: 225, y: 185 }, { x: 255, y: 185 }, { x: 255, y: 215 }, { x: 225, y: 215 }]

test('只试横竖两条轴：误判成碰到', () => {
  assert.equal(intersects(diamond, square, [{ x: 1, y: 0 }, { x: 0, y: 1 }]), true)
})

test('加上斜向的轴：发现分开了', () => {
  assert.equal(intersects(diamond, square, [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: -1 }]), false)
})

test('真的叠在一起：所有轴都重叠', () => {
  const near = [{ x: 160, y: 130 }, { x: 180, y: 130 }, { x: 180, y: 150 }, { x: 160, y: 150 }]
  assert.equal(intersects(diamond, near, [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: -1 }]), true)
})
