import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, createDocument } from '../core/scene.ts'
import type { RectNode } from '../core/types.ts'
import { boxSelect, toggleSelected } from './selection.ts'

const rect = (id: string, parentId: string | null, x: number, y: number): RectNode => ({
  id, parentId, x, y, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'red',
})

function sample() {
  const doc = createDocument()
  addNode(doc, rect('A', null, 0, 0))
  addNode(doc, rect('B', null, 20, 0))
  addNode(doc, { id: 'G', parentId: null, x: 100, y: 100, width: 50, height: 50, rotation: 0, type: 'group', children: [] })
  addNode(doc, rect('R', 'G', 5, 5)) // 真实位置 (105, 105)
  return doc
}

test('toggleSelected 加进来、再点一次去掉', () => {
  const one = toggleSelected(new Set(), 'A')
  assert.deepEqual([...one], ['A'])
  assert.deepEqual([...toggleSelected(one, 'A')], [])
})

test('contain：只选整个在框里的', () => {
  const box = { x: -1, y: -1, width: 25, height: 12 } // A 整个在里面，B 只进来一半
  assert.deepEqual([...boxSelect(sample(), box, 'contain')], ['A'])
})

test('intersect：碰到的都选', () => {
  const box = { x: -1, y: -1, width: 25, height: 12 }
  assert.deepEqual([...boxSelect(sample(), box, 'intersect')], ['A', 'B'])
})

test('没进组时，组整个当一块来框', () => {
  const box = { x: 100, y: 100, width: 20, height: 20 }
  assert.deepEqual([...boxSelect(sample(), box, 'contain')], ['G'])
})

test('进入组以后，框的是组里的元素（按真实位置）', () => {
  const box = { x: 100, y: 100, width: 20, height: 20 }
  assert.deepEqual([...boxSelect(sample(), box, 'contain', 'G')], ['R'])
})
