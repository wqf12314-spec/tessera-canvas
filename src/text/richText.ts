/**
 * 富文本数据：一整串文字 + 一组样式区间 runs。
 * runs 首尾相接、不重叠、盖满全文：[0,6) 普通、[6,8) 加粗、[8,9) 普通……
 * 浏览器里的 span 只是按这份数据画出来的，DOM 不当数据用。
 */
export interface TextStyle {
  bold?: boolean
  italic?: boolean
  color?: string
  fontSize?: number
}

export interface TextRun {
  start: number // 包含
  end: number // 不包含
  style: TextStyle
}

export interface RichText {
  text: string
  runs: TextRun[]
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
  return { text: rich.text.slice(0, at) + str + rich.text.slice(at), runs }
}

/** 删掉 [start, end) 的字。被删空的 run 去掉；全删光时留一个空 run，记住样式 */
export function deleteRange(rich: RichText, start: number, end: number): RichText {
  if (end <= start) return rich
  const cut = end - start
  // 删除点前面的不动，后面的往前挪 cut，落在被删区间里的缩到 start
  const move = (x: number) => (x <= start ? x : x >= end ? x - cut : start)
  let runs = rich.runs.map((r) => ({ ...r, start: move(r.start), end: move(r.end) })).filter((r) => r.end > r.start)
  if (runs.length === 0) runs = [{ start: 0, end: 0, style: rich.runs[0]?.style ?? {} }]
  return { text: rich.text.slice(0, start) + rich.text.slice(end), runs }
}
