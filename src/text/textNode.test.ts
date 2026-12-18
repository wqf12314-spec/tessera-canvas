import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNode, createDocument } from '../core/scene.ts'
import { deserialize, serialize } from '../core/persist.ts'
import { hitTest } from '../core/hitTest.ts'
import { paintList } from '../render/paintList.ts'
import { fromPieces } from './richText.ts'
import type { TextNode } from '../core/types.ts'

const textNode = (): TextNode => ({ id: 'T', parentId: null, x: 10, y: 10, width: 100, height: 25, rotation: 0, type: 'text', rich: fromPieces([['你好', { bold: true }]]) })

test('文本框是普通节点：进绘制清单（带文字）、能被点中', () => {
  const doc = createDocument()
  addNode(doc, textNode())
  const item = paintList(doc)[0]!
  assert.equal(item.kind, 'text')
  assert.equal(item.rich!.text, '你好')
  assert.equal(hitTest(doc, { x: 50, y: 20 }), 'T')
})

test('文本框能存档、读回来；文字内容坏了读不进来', () => {
  const doc = createDocument()
  addNode(doc, textNode())
  const back = deserialize(serialize(doc))
  assert.equal(back.ok, true)
  const bad = JSON.parse(serialize(doc))
  bad.nodes.T.rich = '不是对象'
  assert.equal(deserialize(JSON.stringify(bad)).ok, false)
})
