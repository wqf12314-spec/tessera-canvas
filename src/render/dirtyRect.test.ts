import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dirtyRect } from './dirtyRect.ts'
import type { PaintItem } from './paintList.ts'

const item = (id: string, x: number, y: number): PaintItem => ({
  id, parentId: null, kind: 'rect', x, y, width: 10, height: 10, rotation: 0, fill: 'red',
})

test('什么都没变：不用画', () => {
  assert.equal(dirtyRect([item('A', 0, 0)], [item('A', 0, 0)]), null)
})

test('A 从 (0,0) 挪到 (30,0)：旧位置和新位置合成一个脏框', () => {
  assert.deepEqual(dirtyRect([item('A', 0, 0), item('B', 100, 100)], [item('A', 30, 0), item('B', 100, 100)]), {
    x: 0, y: 0, width: 40, height: 10,
  })
})

test('删掉 B：B 原来那块是脏的', () => {
  assert.deepEqual(dirtyRect([item('A', 0, 0), item('B', 100, 100)], [item('A', 0, 0)]), {
    x: 100, y: 100, width: 10, height: 10,
  })
})

test('叠放顺序变了：整张重画', () => {
  assert.equal(dirtyRect([item('A', 0, 0), item('B', 5, 5)], [item('B', 5, 5), item('A', 0, 0)]), 'full')
})
