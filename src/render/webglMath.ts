/**
 * WebGL 渲染要用的纯计算，不碰浏览器，能直接用 node 测。
 *
 * GPU 只认三角形：一个矩形 = 两个三角形 = 6 个顶点。
 * 我们把整张图所有矩形的顶点排成一个大数组，一次交给 GPU，一次画完（批量绘制）。
 * 顶点存的是"画布坐标"，视口（平移、缩放）不改顶点，交给着色器在 GPU 上算。
 */
import type { Point } from '../core/types.ts'
import { cornersOf } from '../core/transform.ts'
import type { PaintItem } from './paintList.ts'

/** 每个顶点占几个数：x, y, r, g, b, a */
export const FLOATS_PER_VERTEX = 6

/**
 * 一个矩形 → 两个三角形的 6 个顶点（12 个数：x0,y0, x1,y1, ...）。
 * 四个角按 左上 a、右上 b、右下 c、左下 d：三角形 1 = a b c，三角形 2 = a c d。
 * 转过的矩形也一样，四个角用 cornersOf 先转好。
 */
export function rectToVertices(item: { x: number; y: number; width: number; height: number; rotation: number }): number[] {
  const [a, b, c, d] = cornersOf(item) as [Point, Point, Point, Point]
  return [a.x, a.y, b.x, b.y, c.x, c.y, a.x, a.y, c.x, c.y, d.x, d.y]
}

/** 矩形的四条边 → 8 个顶点（gl.LINES 每两个点连一条线）：ab bc cd da */
export function outlineVertices(item: { x: number; y: number; width: number; height: number; rotation: number }): number[] {
  const [a, b, c, d] = cornersOf(item) as [Point, Point, Point, Point]
  return [a.x, a.y, b.x, b.y, b.x, b.y, c.x, c.y, c.x, c.y, d.x, d.y, d.x, d.y, a.x, a.y]
}

/**
 * 屏幕像素坐标 → WebGL 的裁剪空间坐标。
 * 裁剪空间：画面中心是 (0,0)，左边 -1、右边 1，上边 1、下边 -1（y 跟屏幕是反的）。
 * 着色器里做的就是这一步，这里写一份同样的给测试和讲解用。
 */
export function toClip(p: Point, width: number, height: number): Point {
  return { x: (p.x / width) * 2 - 1, y: 1 - (p.y / height) * 2 }
}

/** 颜色解析要用正则，1 万个方块每帧解析一遍很慢；同一个颜色字符串只解析一次，记在这里 */
const colorCache = new Map<string, [number, number, number, number]>()

/** CSS 颜色 → [r, g, b, a]，每个 0–1。支持 #rgb、#rrggbb、hsl(h, s%, l%)，其他当灰色 */
export function parseColor(css: string | null): [number, number, number, number] {
  if (!css || css === 'transparent') return [0, 0, 0, 0]
  const cached = colorCache.get(css)
  if (cached) return cached
  const rgba = parseColorUncached(css)
  colorCache.set(css, rgba)
  return rgba
}

function parseColorUncached(css: string): [number, number, number, number] {
  const hex = css.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (hex) {
    let h = hex[1]!
    if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('')
    const n = parseInt(h, 16)
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]
  }
  const hsl = css.match(/^hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i)
  if (hsl) {
    const h = Number(hsl[1]) / 360
    const s = Number(hsl[2]) / 100
    const l = Number(hsl[3]) / 100
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    const ch = (t: number) => {
      if (t < 0) t += 1
      if (t > 1) t -= 1
      if (t < 1 / 6) return p + (q - p) * 6 * t
      if (t < 1 / 2) return q
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
      return p
    }
    return [ch(h + 1 / 3), ch(h), ch(h - 1 / 3), 1]
  }
  return [0.5, 0.5, 0.5, 1]
}

const GROUP_COLOR = parseColor('#888888')
const SELECT_COLOR = parseColor('#1e90ff')

/** 一个矩形在顶点数组里占多少个数：6 个顶点 × 每个 6 个数 */
export const FLOATS_PER_RECT = 6 * FLOATS_PER_VERTEX

type RectLike = { x: number; y: number; width: number; height: number; rotation: number }

/**
 * 把一个矩形的 6 个顶点（带颜色）直接写进大数组的第 index 格（每格 36 个数）。
 * 跟 rectToVertices 算的是同一组点，只是不新建小数组，1 万个方块时省很多。
 */
export function writeRect(out: Float32Array, index: number, item: RectLike, rgba: readonly number[]): void {
  const xy = rectToVertices(item)
  let o = index * FLOATS_PER_RECT
  for (let i = 0; i < 12; i += 2) {
    out[o++] = xy[i]!; out[o++] = xy[i + 1]!
    out[o++] = rgba[0]!; out[o++] = rgba[1]!; out[o++] = rgba[2]!; out[o++] = rgba[3]!
  }
}

/** 两帧里同一格的方块有没有变（编号、位置、大小、旋转、颜色都一样才算没变） */
export function sameRect(a: PaintItem, b: PaintItem): boolean {
  return a.id === b.id && a.x === b.x && a.y === b.y && a.width === b.width &&
    a.height === b.height && a.rotation === b.rotation && a.fill === b.fill
}

/** 只要线：组的边框 + 选中框。数量少（组和选中的才有），每帧重算也不贵 */
export function buildLines(items: PaintItem[], selection: ReadonlySet<string>, zoom: number): number[] {
  const lines: number[] = []
  for (const item of items) {
    if (item.kind === 'group') pushColored(lines, outlineVertices(item), GROUP_COLOR)
    if (selection.has(item.id)) {
      for (const px of [0.5, 1.5]) {
        const e = px / zoom
        pushColored(lines, outlineVertices({ ...item, x: item.x - e, y: item.y - e, width: item.width + 2 * e, height: item.height + 2 * e }), SELECT_COLOR)
      }
    }
  }
  return lines
}

/** 把一串 [x,y,x,y,...] 加上颜色，写进 out（每个顶点 6 个数） */
function pushColored(out: number[], xy: number[], rgba: readonly number[]): void {
  for (let i = 0; i < xy.length; i += 2) out.push(xy[i]!, xy[i + 1]!, rgba[0]!, rgba[1]!, rgba[2]!, rgba[3]!)
}

/**
 * 整张图 → 两个大数组：
 *   fills：所有矩形的三角形（gl.TRIANGLES 一次画完）
 *   lines：组的边框和选中框（gl.LINES 一次画完）
 * 选中框画两圈（往外 0.5 和 1.5 个屏幕像素），看起来是 2 像素粗，和 DOM / Canvas 一致。
 */
export function buildBatch(items: PaintItem[], selection: ReadonlySet<string>, zoom: number): { fills: number[]; lines: number[] } {
  const fills: number[] = []
  const lines: number[] = []
  for (const item of items) {
    if (item.kind === 'group') pushColored(lines, outlineVertices(item), GROUP_COLOR)
    else pushColored(fills, rectToVertices(item), parseColor(item.fill))
    if (selection.has(item.id)) {
      for (const px of [0.5, 1.5]) {
        const e = px / zoom
        pushColored(lines, outlineVertices({ ...item, x: item.x - e, y: item.y - e, width: item.width + 2 * e, height: item.height + 2 * e }), SELECT_COLOR)
      }
    }
  }
  return { fills, lines }
}
