import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, createDocument } from './scene.ts'
import { deserialize, serialize } from './persist.ts'

function sample() {
  const doc = createDocument()
  addNode(doc, { id: 'G', parentId: null, x: 100, y: 50, width: 50, height: 50, rotation: 0, type: 'group', children: [] })
  addNode(doc, { id: 'R', parentId: 'G', x: 10, y: 5, width: 10, height: 10, rotation: 0, type: 'rect', fill: 'red' })
  return doc
}

test('存了再读，一模一样', () => {
  const result = deserialize(serialize(sample()))
  assert.equal(result.ok, true)
  if (result.ok) assert.deepEqual(result.doc, sample())
})

test('不是 JSON：读档失败，不抛错', () => {
  const result = deserialize('{坏了')
  assert.deepEqual(result, { ok: false, error: '不是合法的 JSON' })
})

test('不认识的版本：拒绝', () => {
  const result = deserialize(JSON.stringify({ version: 99, rootIds: [], nodes: {} }))
  assert.equal(result.ok, false)
})

test('没有 version 的老存档：迁移成 v1', () => {
  const v0 = { elements: [{ id: 'A', x: 1, y: 2, width: 3, height: 4, fill: 'blue' }] }
  const result = deserialize(JSON.stringify(v0))
  assert.equal(result.ok, true)
  if (result.ok) {
    assert.equal(result.doc.version, 1)
    assert.deepEqual(result.doc.rootIds, ['A'])
    assert.equal(result.doc.nodes.A?.rotation, 0) // 旧版没有的字段补了默认值
  }
})

test('字段被手改坏：拒绝并说出原因', () => {
  const data = JSON.parse(serialize(sample()))
  data.nodes.R.x = 'abc'
  const result = deserialize(JSON.stringify(data))
  assert.deepEqual(result, { ok: false, error: 'R 的 x 不是数字' })
})

test('树的关系对不上（parentId 和 children 不一致）：拒绝', () => {
  const data = JSON.parse(serialize(sample()))
  data.nodes.G.children = [] // R 说爸爸是 G，G 的名单里却没有 R
  const result = deserialize(JSON.stringify(data))
  assert.equal(result.ok, false)
})
