import type { CanvasNode, NodeId, SceneDocument } from './types.ts'

/** 一个节点在这一步里的"改之前 / 改之后"。null 表示那时它不存在（新加或被删）。 */
export interface Patch {
  id: NodeId
  before: CanvasNode | null
  after: CanvasNode | null
}

/** 撤销栈里的一格 = 用户眼里的"一步"，可能改了好几个节点。 */
export interface HistoryEntry {
  patches: Patch[]
  /** 根列表的顺序变了才记（比如根上的元素置顶） */
  rootIds?: { before: NodeId[]; after: NodeId[] }
}

const copy = <T>(value: T): T => structuredClone(value)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * 撤销 / 重做。只记改动的节点前后两份，不存整份作品的快照。
 *
 * 用法：动手前 begin(要改的 id)，中间随便改多少次，结束时 commit()。
 * 拖拽时 move 了几十次，但 begin 和 commit 各只调一次，所以只算一步。
 */
export class History {
  private undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []
  /** begin 时拍下的"改之前"；null 表示现在没在记 */
  private pending: { nodes: Map<NodeId, CanvasNode | null>; rootIds: NodeId[] } | null = null

  /** 开始一步：把这几个节点和根列表"改之前"的样子拍下来。 */
  begin(doc: SceneDocument, ids: Iterable<NodeId>): void {
    const nodes = new Map<NodeId, CanvasNode | null>()
    for (const id of ids) nodes.set(id, copy(doc.nodes[id] ?? null))
    this.pending = { nodes, rootIds: [...doc.rootIds] }
  }

  /** 结束这一步：拍下"改之后"，有变化才入栈。返回这一步有没有真的入栈。 */
  commit(doc: SceneDocument): boolean {
    const pending = this.pending
    this.pending = null
    if (!pending) return false

    const patches: Patch[] = []
    for (const [id, before] of pending.nodes) {
      const after = copy(doc.nodes[id] ?? null)
      if (!same(before, after)) patches.push({ id, before, after })
    }
    const entry: HistoryEntry = { patches }
    if (!same(pending.rootIds, doc.rootIds)) {
      entry.rootIds = { before: pending.rootIds, after: [...doc.rootIds] }
    }

    // 点了一下没拖动：什么都没变，不入栈，不然用户按撤销会"没反应"
    if (patches.length === 0 && !entry.rootIds) return false

    this.undoStack.push(entry)
    // 有了新编辑，原来"撤销掉的那些步"接不上了，重做栈清空
    this.redoStack = []
    return true
  }

  /** 撤销：把最近一步的每个节点改回 before。 */
  undo(doc: SceneDocument): boolean {
    const entry = this.undoStack.pop()
    if (!entry) return false
    apply(doc, entry, 'before')
    this.redoStack.push(entry)
    return true
  }

  /** 重做：把刚撤销的那一步改回 after。 */
  redo(doc: SceneDocument): boolean {
    const entry = this.redoStack.pop()
    if (!entry) return false
    apply(doc, entry, 'after')
    this.undoStack.push(entry)
    return true
  }

  get undoCount(): number {
    return this.undoStack.length
  }
  get redoCount(): number {
    return this.redoStack.length
  }
}

/** 把一步里记的每个节点设成 before 或 after 那一份。 */
function apply(doc: SceneDocument, entry: HistoryEntry, side: 'before' | 'after'): void {
  for (const patch of entry.patches) {
    const value = patch[side]
    if (value === null) delete doc.nodes[patch.id]
    else doc.nodes[patch.id] = copy(value)
  }
  if (entry.rootIds) {
    // 原地改，不换数组（别的地方可能拿着 doc.rootIds 这个引用）
    doc.rootIds.splice(0, doc.rootIds.length, ...entry.rootIds[side])
  }
}
