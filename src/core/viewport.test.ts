import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_ZOOM, panBy, screenToWorld, worldToScreen, zoomAt } from './viewport.ts'

test('worldToScreen 先放大再平移', () => {
  assert.deepEqual(worldToScreen({ x: 100, y: 50, zoom: 2 }, { x: 10, y: 5 }), { x: 120, y: 60 })
})

test('screenToWorld 是 worldToScreen 倒过来', () => {
  const vp = { x: 100, y: 50, zoom: 2 }
  assert.deepEqual(screenToWorld(vp, worldToScreen(vp, { x: 7, y: -3 })), { x: 7, y: -3 })
})

test('panBy 只改平移，不改缩放', () => {
  assert.deepEqual(panBy({ x: 0, y: 0, zoom: 3 }, 20, -10), { x: 20, y: -10, zoom: 3 })
})

test('zoomAt 缩放后鼠标底下还是同一个画布点', () => {
  const vp = { x: 30, y: 40, zoom: 1 }
  const mouse = { x: 200, y: 150 }
  const before = screenToWorld(vp, mouse)
  const after = screenToWorld(zoomAt(vp, mouse, 2), mouse)
  assert.deepEqual(after, before)
})

test('zoomAt 有上限，不会无限放大', () => {
  assert.equal(zoomAt({ x: 0, y: 0, zoom: 8 }, { x: 0, y: 0 }, 5).zoom, MAX_ZOOM)
})
