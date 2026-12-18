import type { CanvasNode, SceneDocument } from './types.ts'
import { validateDocument } from './scene.ts'

/**
 * 存档和读档。只存作品（version、rootIds、nodes），
 * 视口、选中、撤销历史都不存：它们是"我怎么在看 / 怎么在改"，不是作品本身。
 */

export const CURRENT_VERSION = 1

export function serialize(doc: SceneDocument): string {
  return JSON.stringify(doc)
}

export type LoadResult = { ok: true; doc: SceneDocument } | { ok: false; error: string }

/**
 * 读档：任何一步不对都返回 ok: false 和原因，绝不把坏数据交给画布。
 * 顺序：能不能解析 → 旧版本先迁移 → 版本认不认识 → 每个节点字段对不对 → 树的关系对不对。
 */
export function deserialize(text: string): LoadResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return fail('不是合法的 JSON')
  }
  if (!isObject(data)) return fail('存档不是一个对象')

  // 迁移：老存档一级一级升到当前版本，以后有 v2 就在这里再加一级
  if (!('version' in data)) data = migrateV0ToV1(data)
  if (!isObject(data)) return fail('旧存档迁移失败')

  if (data.version !== CURRENT_VERSION) return fail(`不认识的版本：${String(data.version)}`)
  if (!Array.isArray(data.rootIds) || !data.rootIds.every((id) => typeof id === 'string')) {
    return fail('rootIds 必须是字符串数组')
  }
  if (!isObject(data.nodes)) return fail('nodes 必须是对象')

  for (const [key, node] of Object.entries(data.nodes)) {
    const problem = checkNode(key, node)
    if (problem) return fail(problem)
  }

  const doc = data as unknown as SceneDocument
  const problems = validateDocument(doc)
  if (problems.length > 0) return fail(problems[0]!)
  return { ok: true, doc }
}

/**
 * v0 = 最早的存档：只有一个 elements 数组，没有组、没有 version
 * （就像 9 月 canvas-editor 第一版只存 elements）。
 * 升级成 v1：每个元素变成根上的矩形节点。
 */
function migrateV0ToV1(old: Record<string, unknown>): unknown {
  if (!Array.isArray(old.elements)) return null
  const rootIds: string[] = []
  const nodes: Record<string, unknown> = {}
  for (const el of old.elements) {
    if (!isObject(el) || typeof el.id !== 'string') return null
    rootIds.push(el.id)
    nodes[el.id] = {
      id: el.id,
      parentId: null,
      type: 'rect',
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
      rotation: el.rotation ?? 0, // v0 没有旋转，补默认值
      fill: el.fill ?? '#cccccc',
    }
  }
  return { version: 1, rootIds, nodes }
}

/** 检查一个节点的字段，有问题返回原因，没问题返回 null。 */
function checkNode(key: string, node: unknown): string | null {
  if (!isObject(node)) return `${key} 不是对象`
  if (node.id !== key) return `${key} 的 id 和它在 nodes 里的名字对不上`
  if (node.parentId !== null && typeof node.parentId !== 'string') return `${key} 的 parentId 不对`
  for (const field of ['x', 'y', 'width', 'height', 'rotation'] as const) {
    if (typeof node[field] !== 'number' || !Number.isFinite(node[field])) return `${key} 的 ${field} 不是数字`
  }
  if (node.type === 'rect') {
    if (typeof node.fill !== 'string') return `${key} 缺少 fill`
  } else if (node.type === 'group') {
    if (!Array.isArray(node.children)) return `${key} 缺少 children`
  } else if (node.type === 'text') {
    const rich = node.rich
    if (!isObject(rich) || typeof rich.text !== 'string' || !Array.isArray(rich.runs)) return `${key} 的文字内容不对`
  } else {
    return `${key} 的类型不认识：${String(node.type)}`
  }
  return null
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fail(error: string): LoadResult {
  return { ok: false, error }
}

/** 读进来的作品替换掉当前作品：原地改，别的地方拿着的 doc 引用还能用。 */
export function replaceDocument(target: SceneDocument, source: SceneDocument): void {
  target.rootIds.splice(0, target.rootIds.length, ...source.rootIds)
  for (const id of Object.keys(target.nodes)) delete target.nodes[id]
  for (const [id, node] of Object.entries(source.nodes)) target.nodes[id] = node as CanvasNode
}
