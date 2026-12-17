/**
 * 富文本数据：一整串文字 + 一组样式区间 runs。
 * runs 首尾相接、不重叠、盖满全文：[0,6) 普通、[6,8) 加粗、[8,9) 普通……
 * 浏览器里的 span 只是按这份数据画出来的，DOM 不当数据用。
 */
import { normalize } from './styleRuns.ts'
/** 字符级样式：每个字可以不一样，存在 runs 里 */
export interface TextStyle {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  color?: string
  fontSize?: number
}

export type Align = 'left' | 'center' | 'right'

/**
 * 模块 17：段落级样式。对齐是"一整段"的属性，一段里不可能左半截居中、右半截靠右，
 * 所以不放进 runs（runs 管的是"第几个字到第几个字"），按段落另存一份：paras[第几段]。
 */
export interface ParaStyle {
  align?: Align
}

export interface TextRun {
  start: number // 包含
  end: number // 不包含
  style: TextStyle
}

export interface RichText {
  text: string
  runs: TextRun[]
  /** 每段一个，跟 splitLines 切出来的段一一对应；没有就是全部靠左 */
  paras?: ParaStyle[]
}

/** 用一段段 [文字, 样式] 拼出 RichText，自动算 start / end */
export function fromPieces(pieces: [string, TextStyle][]): RichText {
  let text = ''
  const runs: TextRun[] = []
  for (const [piece, style] of pieces) {
    runs.push({ start: text.length, end: text.length + piece.length, style })
    text += piece
  }
  if (runs.length === 0) runs.push({ start: 0, end: 0, style: {} })
  return { text, runs }
}

export function createSample(): RichText {
  return fromPieces([
    ['Hello 世界，这里有', {}],
    ['加粗', { bold: true }],
    ['和', {}],
    ['红色', { color: '#e53935' }],
    ['。', {}],
  ])
}

/** 每段 run 对应的文字，也就是每个 span 里的字 */
export function runTexts(rich: RichText): string[] {
  return rich.runs.map((r) => rich.text.slice(r.start, r.end))
}

/** 在第 at 个字前面插入 str。新字跟着左边那段的样式（在最开头就跟第一段） */
export function insertText(rich: RichText, at: number, str: string): RichText {
  const len = str.length
  if (len === 0) return rich
  if (rich.runs.length === 0) return fromPieces([[str, {}]])
  let target = rich.runs.findIndex((r) => r.start < at && at <= r.end)
  if (target < 0) target = 0
  const runs = rich.runs.map((r, i) => {
    if (i === target) return { ...r, end: r.end + len } // 这一段变长
    if (i > target) return { ...r, start: r.start + len, end: r.end + len } // 后面的整体往后挪
    return r
  })
  return { text: rich.text.slice(0, at) + str + rich.text.slice(at), runs, ...parasAfterInsert(rich, at, str) }
}

/** 删掉 [start, end) 的字。被删空的 run 去掉、相邻同样式合并；全删光时留一个空 run，记住样式 */
export function deleteRange(rich: RichText, start: number, end: number): RichText {
  if (end <= start) return rich
  const cut = end - start
  // 删除点前面的不动，后面的往前挪 cut，落在被删区间里的缩到 start
  const move = (x: number) => (x <= start ? x : x >= end ? x - cut : start)
  // 删完后两边可能样式一样（中间那段被删空了），normalize 把它们合回一段
  const runs = normalize(rich.runs.map((r) => ({ ...r, start: move(r.start), end: move(r.end) })))
  return { text: rich.text.slice(0, start) + rich.text.slice(end), runs, ...parasAfterDelete(rich, start, end) }
}

/**
 * 模块 15：按换行符 \n 把全文切成段落，返回每段的 [start, end)（不含 \n 本身）。
 * 换行在数据里就是一个普通的字 \n，runs 照常盖满全文，不用为段落另存一份结构。
 * 例："ab\ncd" → [0,2) [3,5)；"ab\n" → [0,2) [3,3)（最后一段是空段）；"" → [0,0)
 */
export function splitLines(text: string): { start: number; end: number }[] {
  const lines: { start: number; end: number }[] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') {
      lines.push({ start, end: i })
      start = i + 1
    }
  }
  lines.push({ start, end: text.length })
  return lines
}

/** 全文第 index 个字在第几段、这段的第几个字（都从 0 开始） */
export function lineColOf(text: string, index: number): { line: number; col: number } {
  const lines = splitLines(text)
  const line = lines.findIndex((l) => index <= l.end)
  const i = line < 0 ? lines.length - 1 : line
  return { line: i, col: index - lines[i]!.start }
}

// ---------- 模块 17：段落样式跟着回车 / 删除走 ----------

const countLines = (str: string) => str.split('\n').length - 1

/** 第 at 个字在第几段（前面有几个 \n 就是第几段） */
export function lineIndexAt(text: string, at: number): number {
  return countLines(text.slice(0, at))
}

/** 补齐成"每段一个"，缺的当靠左 */
export function parasOf(rich: RichText): ParaStyle[] {
  const n = countLines(rich.text) + 1
  return Array.from({ length: n }, (_, i) => rich.paras?.[i] ?? {})
}

/** 插入的文字里有 k 个 \n = 新长出 k 段，跟着光标所在那段的对齐（在中间回车，两半都保持原来的对齐） */
export function parasAfterInsert(rich: RichText, at: number, str: string): { paras?: ParaStyle[] } {
  if (!rich.paras) return {}
  const k = countLines(str)
  if (k === 0) return { paras: rich.paras }
  const paras = parasOf(rich)
  const p = lineIndexAt(rich.text, at)
  paras.splice(p + 1, 0, ...Array.from({ length: k }, () => ({ ...paras[p] })))
  return { paras }
}

/** 删掉的文字里有 k 个 \n = 后面 k 段并进当前段，合并后的段用前面那段的对齐 */
export function parasAfterDelete(rich: RichText, start: number, end: number): { paras?: ParaStyle[] } {
  if (!rich.paras) return {}
  const k = countLines(rich.text.slice(start, end))
  if (k === 0) return { paras: rich.paras }
  const paras = parasOf(rich)
  paras.splice(lineIndexAt(rich.text, start) + 1, k)
  return { paras }
}

/** 给 [start, end) 碰到的每一段设对齐（只有光标时就是光标所在那段） */
export function setAlign(rich: RichText, start: number, end: number, align: Align): RichText {
  const paras = parasOf(rich)
  const first = lineIndexAt(rich.text, start)
  const last = lineIndexAt(rich.text, end)
  for (let i = first; i <= last; i++) paras[i] = { ...paras[i], align }
  return { ...rich, paras }
}
