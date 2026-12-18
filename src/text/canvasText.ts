/**
 * 模块 18：在浏览器里量字宽、画文本框（Canvas 渲染器和 WebGL 的文字层共用）。
 * 排版本身在 layout.ts（纯计算），这里只负责"量"和"画"。
 */
import { DEFAULT_FONT_SIZE, layoutRich, type TextLayout } from './layout.ts'
import type { RichText, TextStyle } from './richText.ts'

/** 画布上的字和编辑时盖上去的编辑框用同一套字体，两边宽度才对得上 */
export const FONT_FAMILY = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif'

export function fontOf(style: TextStyle): string {
  return `${style.italic ? 'italic ' : ''}${style.bold ? 'bold ' : ''}${style.fontSize ?? DEFAULT_FONT_SIZE}px ${FONT_FAMILY}`
}

let measureCtx: CanvasRenderingContext2D | null = null
/** 同一种字体下同一个字只量一次 */
const widthCache = new Map<string, number>()

export function measureChar(ch: string, style: TextStyle): number {
  const font = fontOf(style)
  const key = font + '|' + ch
  const cached = widthCache.get(key)
  if (cached !== undefined) return cached
  measureCtx ??= document.createElement('canvas').getContext('2d')!
  measureCtx.font = font
  const w = measureCtx.measureText(ch).width
  widthCache.set(key, w)
  return w
}

/** 排版结果按"同一份文字 + 同一个宽度"缓存：拖动、缩放时文字没变，不用重排 */
const layoutCache = new WeakMap<RichText, Map<number, TextLayout>>()

export function textLayout(rich: RichText, width: number): TextLayout {
  let byWidth = layoutCache.get(rich)
  if (!byWidth) {
    byWidth = new Map()
    layoutCache.set(rich, byWidth)
  }
  let lay = byWidth.get(width)
  if (!lay) {
    lay = layoutRich(rich, width, measureChar)
    byWidth.set(width, lay)
  }
  return lay
}

/** 文本框高度 = 排出来的总高度（至少一行高） */
export function fittedHeight(rich: RichText, width: number): number {
  return Math.max(textLayout(rich, width).height, DEFAULT_FONT_SIZE * 1.4)
}

/**
 * 在 (left, top) 处画一个文本框的所有字。调用前 ctx 已经平移、旋转好了。
 * 每一截同样式的字调一次 fillText；下划线、删除线自己画一条线。
 */
export function drawRichText(ctx: CanvasRenderingContext2D, rich: RichText, width: number, left: number, top: number): void {
  const lay = textLayout(rich, width)
  ctx.textBaseline = 'alphabetic'
  for (const line of lay.lines) {
    const baseline = top + line.y + line.height * 0.75
    for (const seg of line.segs) {
      const size = seg.style.fontSize ?? DEFAULT_FONT_SIZE
      ctx.font = fontOf(seg.style)
      ctx.fillStyle = seg.style.color ?? '#222'
      ctx.fillText(seg.text, left + seg.x, baseline)
      if (seg.style.underline || seg.style.strike) {
        ctx.strokeStyle = ctx.fillStyle
        ctx.lineWidth = Math.max(1, size / 14)
        for (const [on, dy] of [[seg.style.underline, size * 0.15], [seg.style.strike, -size * 0.3]] as const) {
          if (!on) continue
          ctx.beginPath()
          ctx.moveTo(left + seg.x, baseline + dy)
          ctx.lineTo(left + seg.x + seg.width, baseline + dy)
          ctx.stroke()
        }
      }
    }
  }
}
