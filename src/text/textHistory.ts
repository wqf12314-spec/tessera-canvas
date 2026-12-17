/**
 * 模块 16：文本的撤销重做。思路跟模块 6 一样，只记"改之前 / 改之后"两份。
 * RichText 每次修改都生成新对象（不在原对象上改），所以存引用就行，不用深拷贝。
 *
 * 连续打字合并成一步：像写作文，一口气写完一句话算一步，撤销一下整句没了，
 * 而不是一个字一个字地撤。满足下面全部条件才并进上一步：
 *   1. 操作类型一样，而且是打字或删字（回车、加粗、粘贴永远单独一步）
 *   2. 跟上一步隔得不久（默认 500ms 以内）
 *   3. 接着上一步的光标继续（中途点到别处再打，就是新的一步）
 *   4. 中间没按过撤销
 */
import type { RichText } from './richText.ts'

export type EditKind = 'typing' | 'delete' | 'paragraph' | 'style' | 'paste' | 'cut'

export interface TextStep {
  before: RichText
  after: RichText
  caretBefore: number
  caretAfter: number
}

interface Entry extends TextStep {
  kind: EditKind
  time: number
}

const MERGEABLE: EditKind[] = ['typing', 'delete']

export class TextHistory {
  private undoStack: Entry[] = []
  private redoStack: Entry[] = []
  private canMerge = false
  private mergeMs: number

  constructor(mergeMs = 500) {
    this.mergeMs = mergeMs
  }

  /** 记一步。now 由外面传进来（页面里传 Date.now()，测试里随便给），方便测试 */
  record(step: TextStep, kind: EditKind, now: number): void {
    if (step.before === step.after) return // 没变化（比如在开头按退格）不记
    const last = this.undoStack[this.undoStack.length - 1]
    const merge =
      this.canMerge &&
      last !== undefined &&
      last.kind === kind &&
      MERGEABLE.includes(kind) &&
      now - last.time <= this.mergeMs &&
      last.caretAfter === step.caretBefore
    if (merge) {
      // 并进上一步：before 还是最早那份，after 换成最新的
      last.after = step.after
      last.caretAfter = step.caretAfter
      last.time = now
    } else {
      this.undoStack.push({ ...step, kind, time: now })
    }
    this.redoStack = [] // 有了新编辑，撤销掉的那些步接不上了
    this.canMerge = true
  }

  /** 撤销：返回要回到的那份文字和光标；没得撤返回 null */
  undo(): { rich: RichText; caret: number } | null {
    const entry = this.undoStack.pop()
    if (!entry) return null
    this.redoStack.push(entry)
    this.canMerge = false
    return { rich: entry.before, caret: entry.caretBefore }
  }

  redo(): { rich: RichText; caret: number } | null {
    const entry = this.redoStack.pop()
    if (!entry) return null
    this.undoStack.push(entry)
    this.canMerge = false
    return { rich: entry.after, caret: entry.caretAfter }
  }

  get undoCount(): number {
    return this.undoStack.length
  }

  get redoCount(): number {
    return this.redoStack.length
  }
}
