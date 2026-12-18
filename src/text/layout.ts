/**
 * 模块 18：文本框自动换行和排版（纯计算，不碰浏览器，能用 node 测）。
 *
 * Canvas 不会自己换行，fillText 给多长就画多长。所以要自己算：
 * 一个字一个字往这一行里放，量一下宽度，放不下了就换到下一行（贪心）。
 * 量宽度的函数从外面传进来：页面里用 Canvas 的 measureText，测试里用假的"每个字 10 像素"。
 */
import { parasOf, splitLines, type RichText, type TextStyle } from './richText.ts'

export const DEFAULT_FONT_SIZE = 18
/** 行高 = 这一行最大的字号 × 1.4 */
export const LINE_HEIGHT = 1.4

/**
 * 最简单的版本（闭卷写这个）：一串没有样式的字，宽度超过 maxWidth 就换行。
 * charWidth 告诉我们每个字多宽。每行至少放一个字（一个字比整行还宽也得放，不然死循环）。
 * 例：每字 10 像素、最宽 25 → "abcde" 切成 ["ab", "cd", "e"]
 */
export function wrapLine(text: string, maxWidth: number, charWidth: (ch: string) => number): string[] {
  const lines: string[] = []
  let line = ''
  let width = 0
  for (const ch of text) {
    const w = charWidth(ch)
    if (line !== '' && width + w > maxWidth) {
      lines.push(line)
      line = ''
      width = 0
    }
    line += ch
    width += w
  }
  lines.push(line)
  return lines
}

/** 一行里同样式的一截：从这行的 x 开始画 text */
export interface LayoutSeg {
  text: string
  style: TextStyle
  x: number
  width: number
}

export interface LayoutLine {
  segs: LayoutSeg[]
  /** 这一行的顶在文本框里的 y */
  y: number
  height: number
  /** 这一行最大的字号，画字时基线放在 y + 行高的大约 0.75 处 */
  fontSize: number
}

export interface TextLayout {
  lines: LayoutLine[]
  height: number
}

export type MeasureChar = (ch: string, style: TextStyle) => number

/**
 * 带样式的完整版：思路跟 wrapLine 一模一样，只是
 *   1. 先按 \n 切段（模块 15 的 splitLines），每段单独换行
 *   2. 每个字的宽度看它自己的样式（加粗、字号不同宽度就不同）
 *   3. 一行排好后，相邻同样式的字合成一截（画的时候少调几次 fillText）
 *   4. 按段落的对齐，把整行往右挪（居中挪一半空白，靠右挪全部空白）
 */
export function layoutRich(rich: RichText, maxWidth: number, measure: MeasureChar): TextLayout {
  const lines: LayoutLine[] = []
  const paras = parasOf(rich)
  let y = 0
  splitLines(rich.text).forEach((para, pi) => {
    // 这一段每个字：第几个字、样式、宽度
    const chars: { ch: string; style: TextStyle; w: number }[] = []
    for (let i = para.start; i < para.end; i++) {
      const style = rich.runs.find((r) => r.start <= i && i < r.end)?.style ?? {}
      const ch = rich.text[i]!
      chars.push({ ch, style, w: measure(ch, style) })
    }
    // 贪心换行，跟 wrapLine 一样：放不下就把攒好的这一行交出去
    const rows: (typeof chars)[] = []
    let row: typeof chars = []
    let width = 0
    for (const c of chars) {
      if (row.length > 0 && width + c.w > maxWidth) {
        rows.push(row)
        row = []
        width = 0
      }
      row.push(c)
      width += c.w
    }
    rows.push(row) // 空段也有一行（光标能停在那里）
    const align = paras[pi]?.align ?? 'left'
    // 空行的字号：看这段开头位置的样式
    const emptySize = rich.runs.find((r) => r.start <= para.start && para.start <= r.end)?.style.fontSize ?? DEFAULT_FONT_SIZE
    for (const r of rows) {
      const segs: LayoutSeg[] = []
      let x = 0
      for (const c of r) {
        const last = segs[segs.length - 1]
        if (last && last.style === c.style) { // 同一个 run 的字样式对象是同一个
          last.text += c.ch
          last.width += c.w
        } else {
          segs.push({ text: c.ch, style: c.style, x, width: c.w })
        }
        x += c.w
      }
      const shift = align === 'center' ? (maxWidth - x) / 2 : align === 'right' ? maxWidth - x : 0
      if (shift > 0) for (const sg of segs) sg.x += shift
      const fontSize = r.length ? Math.max(...r.map((c) => c.style.fontSize ?? DEFAULT_FONT_SIZE)) : emptySize
      const height = fontSize * LINE_HEIGHT
      lines.push({ segs, y, height, fontSize })
      y += height
    }
  })
  return { lines, height: y }
}
