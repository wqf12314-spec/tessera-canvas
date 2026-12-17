/**
 * 模块 16：复制粘贴带样式。
 * 类比：从尺子上剪下一截（连同上面贴的胶带），粘到另一把尺子的某个位置。
 *   sliceRich：剪下 [start, end) 这一截，胶带坐标从 0 重新算
 *   insertRich：在 at 处把尺子剪开，左半截 + 剪下的那截 + 右半截，首尾接起来
 */
import { parasAfterInsert, type RichText, type TextRun, type TextStyle } from './richText.ts'
import { normalize } from './styleRuns.ts'

/** 截出 [start, end) 的文字和样式区间，区间坐标从 0 重新算 */
export function sliceRich(rich: RichText, start: number, end: number): RichText {
  const runs: TextRun[] = []
  for (const run of rich.runs) {
    const s = Math.max(run.start, start)
    const e = Math.min(run.end, end)
    if (s < e) runs.push({ start: s - start, end: e - start, style: run.style })
  }
  // 截出来是空的（start === end）：留一个空段，记住那个位置的样式
  if (runs.length === 0) runs.push({ start: 0, end: 0, style: styleAround(rich, start) })
  return { text: rich.text.slice(start, end), runs }
}

/** 第 index 个字左边那段的样式（在最开头就用第一段） */
function styleAround(rich: RichText, index: number): TextStyle {
  const run = rich.runs.find((r) => r.start < index && index <= r.end) ?? rich.runs[0]
  return run?.style ?? {}
}

/** 几段 RichText 首尾接成一段：后面每段的区间往后挪"前面一共多少字" */
export function concatRich(parts: RichText[]): RichText {
  let text = ''
  const runs: TextRun[] = []
  for (const part of parts) {
    const offset = text.length
    for (const r of part.runs) runs.push({ start: r.start + offset, end: r.end + offset, style: r.style })
    text += part.text
  }
  return { text, runs: normalize(runs) }
}

/** 在第 at 个字处插入一段带样式的文字（粘贴用） */
export function insertRich(rich: RichText, at: number, piece: RichText): RichText {
  if (piece.text.length === 0) return rich
  const joined = concatRich([sliceRich(rich, 0, at), piece, sliceRich(rich, at, rich.text.length)])
  // 段落对齐：粘进来的换行跟打回车一样，新段跟着当前段的对齐
  return { ...joined, ...parasAfterInsert(rich, at, piece.text) }
}

/** 剪贴板里我们自己的格式；外面复制来的内容没有这个类型，只能拿纯文本 */
export const RICH_MIME = 'application/x-tessera-rich'

const ALLOWED: (keyof TextStyle)[] = ['bold', 'italic', 'underline', 'strike', 'color', 'fontSize']

/**
 * 读剪贴板里的内部格式。剪贴板内容不可信（可能被别的网页写进来），
 * 所以要检查结构，样式只留认识的几个键、颜色只收 #rrggbb，不对就返回 null 退回纯文本。
 */
export function parseRichClipboard(json: string): RichText | null {
  try {
    const data = JSON.parse(json) as { text?: unknown; runs?: unknown }
    if (typeof data.text !== 'string' || !Array.isArray(data.runs)) return null
    const len = data.text.length
    const runs: TextRun[] = []
    for (const r of data.runs as Record<string, unknown>[]) {
      const start = Number(r.start)
      const end = Number(r.end)
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > len || start > end) return null
      const raw = (r.style ?? {}) as Record<string, unknown>
      const style: TextStyle = {}
      for (const key of ALLOWED) {
        const v = raw[key]
        if ((key === 'bold' || key === 'italic' || key === 'underline' || key === 'strike') && v === true) style[key] = true
        if (key === 'color' && typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) style.color = v
        if (key === 'fontSize' && typeof v === 'number' && v > 0 && v < 200) style.fontSize = v
      }
      runs.push({ start, end, style })
    }
    if (len === 0 || runs.length === 0) return null
    const sorted = runs.sort((a, b) => a.start - b.start)
    // 必须首尾相接、盖满全文
    let at = 0
    for (const r of sorted) {
      if (r.start !== at) return null
      at = r.end
    }
    if (at !== len) return null
    return { text: data.text, runs: normalize(sorted) }
  } catch {
    return null
  }
}
