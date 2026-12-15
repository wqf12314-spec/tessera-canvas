import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildBatch, buildLines, FLOATS_PER_RECT, FLOATS_PER_VERTEX, parseColor, rectToVertices, sameRect, toClip, writeRect } from './webglMath.ts'
import type { PaintItem } from './paintList.ts'

const close = (a: number[], b: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 1e-9, `${i}: ${v} vs ${b[i]}`))

test('矩形 → 两个三角形 6 个顶点：abc + acd', () => {
  // a(10,20) b(40,20) c(40,30) d(10,30)
  assert.deepEqual(rectToVertices({ x: 10, y: 20, width: 30, height: 10, rotation: 0 }), [
    10, 20, 40, 20, 40, 30,
    10, 20, 40, 30, 10, 30,
  ])
})

test('转 90° 的正方形：四个角轮换了一格', () => {
  // 0..10 的正方形绕中心 (5,5) 转 90°：左上 (0,0) 转到右上 (10,0)
  close(rectToVertices({ x: 0, y: 0, width: 10, height: 10, rotation: 90 }), [10, 0, 10, 10, 0, 10, 10, 0, 0, 10, 0, 0])
})

test('像素坐标 → 裁剪空间：左上 (-1,1)、中心 (0,0)、右下 (1,-1)', () => {
  assert.deepEqual(toClip({ x: 0, y: 0 }, 800, 600), { x: -1, y: 1 })
  assert.deepEqual(toClip({ x: 400, y: 300 }, 800, 600), { x: 0, y: 0 })
  assert.deepEqual(toClip({ x: 800, y: 600 }, 800, 600), { x: 1, y: -1 })
})

test('颜色解析：#rrggbb、#rgb、hsl', () => {
  assert.deepEqual(parseColor('#ff0000'), [1, 0, 0, 1])
  assert.deepEqual(parseColor('#0f0'), [0, 1, 0, 1])
  close(parseColor('hsl(240, 100%, 50%)'), [0, 0, 1, 1])
  assert.deepEqual(parseColor(null), [0, 0, 0, 0])
})

test('批量：2 个矩形 = 12 个三角形顶点；选中 1 个多两圈线框 = 16 个线顶点', () => {
  const item = (id: string, x: number): PaintItem => ({ id, parentId: null, kind: 'rect', x, y: 0, width: 10, height: 10, rotation: 0, fill: '#ff0000' })
  const { fills, lines } = buildBatch([item('A', 0), item('B', 20)], new Set(['B']), 1)
  assert.equal(fills.length, 12 * FLOATS_PER_VERTEX)
  assert.equal(lines.length, 16 * FLOATS_PER_VERTEX)
})

test('writeRect 写进大数组第 1 格：位置跟 rectToVertices 一样，每个点后面跟颜色', () => {
  const out = new Float32Array(2 * FLOATS_PER_RECT)
  writeRect(out, 1, { x: 10, y: 20, width: 30, height: 10, rotation: 0 }, [1, 0, 0, 1])
  assert.deepEqual(Array.from(out.subarray(0, FLOATS_PER_RECT)), new Array(FLOATS_PER_RECT).fill(0)) // 第 0 格没动
  const cell = Array.from(out.subarray(FLOATS_PER_RECT))
  const xy = cell.filter((_, i) => i % FLOATS_PER_VERTEX < 2)
  assert.deepEqual(xy, rectToVertices({ x: 10, y: 20, width: 30, height: 10, rotation: 0 }))
  assert.deepEqual(cell.slice(2, 6), [1, 0, 0, 1])
})

test('sameRect：只挪了 x 就算变了；同一个颜色字符串只解析一次（拿到的是同一个数组）', () => {
  const a = { id: 'A', parentId: null, kind: 'rect', x: 0, y: 0, width: 10, height: 10, rotation: 0, fill: '#ff0000' } as const
  assert.equal(sameRect(a, { ...a }), true)
  assert.equal(sameRect(a, { ...a, x: 1 }), false)
  assert.equal(parseColor('#123456'), parseColor('#123456'))
})

test('buildLines：没选中、没组就一条线都没有', () => {
  const a = { id: 'A', parentId: null, kind: 'rect', x: 0, y: 0, width: 10, height: 10, rotation: 0, fill: '#ff0000' } as const
  assert.equal(buildLines([a], new Set(), 1).length, 0)
  assert.equal(buildLines([a], new Set(['A']), 1).length, 16 * FLOATS_PER_VERTEX)
})
