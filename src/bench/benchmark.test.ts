import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addBenchNodes, frameStats, removeBenchNodes } from './benchmark.ts'
import { createDocument } from '../core/scene.ts'

test('每帧 16.7ms：大约 60 帧，没有掉帧', () => {
  const stamps = Array.from({ length: 61 }, (_, i) => i * 16.7)
  const s = frameStats(stamps)
  assert.equal(s.frames, 60)
  assert.equal(s.avgFps, 59.9)
  assert.equal(s.worstMs, 16.7)
  assert.equal(s.jank, 0)
})

test('中间卡了一帧 50ms：最慢一帧 50，掉帧 1 次', () => {
  const s = frameStats([0, 16, 32, 82, 98, 114])
  assert.equal(s.worstMs, 50)
  assert.equal(s.jank, 1)
})

test('时间戳不够两个：全是 0', () => {
  assert.equal(frameStats([5]).frames, 0)
})

test('加 1000 个方块再删掉，文档回到原样', () => {
  const doc = createDocument()
  const ids = addBenchNodes(doc, 1000)
  assert.equal(Object.keys(doc.nodes).length, 1000)
  assert.equal(doc.rootIds.length, 1000)
  removeBenchNodes(doc, ids)
  assert.equal(Object.keys(doc.nodes).length, 0)
  assert.equal(doc.rootIds.length, 0)
})
