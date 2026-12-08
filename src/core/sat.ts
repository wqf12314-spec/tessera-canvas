import type { Point } from './types.ts'
import { cornersOf, type RotatedBox } from './transform.ts'

/**
 * SAT 分离轴定理：两个凸多边形，只要能找到一个方向，
 * 把它们"投影"到这个方向上（像打光在墙上照出影子），两段影子不重叠，它们就一定没碰到。
 * 所有可能的方向都试过，影子全都重叠，才算碰到了。
 *
 * 要试哪些方向？每条边的"垂直方向"（法线）就够了，不用试无数个。
 * 矩形对边平行，四条边只有两个不同的方向，所以两个矩形一共只查 4 条轴。
 */

/** 一串点投影到 axis 上，影子从哪到哪。投影 = 点乘：p.x·axis.x + p.y·axis.y */
export function project(points: Point[], axis: Point): { min: number; max: number } {
  const values = points.map((p) => p.x * axis.x + p.y * axis.y)
  return { min: Math.min(...values), max: Math.max(...values) }
}

/** 矩形的两条轴：取相邻两条边（上边、右边），各转 90° 得到垂直方向。 */
function axesOfRect(corners: Point[]): Point[] {
  const axes: Point[] = []
  for (let i = 0; i < 2; i++) {
    const a = corners[i]!
    const b = corners[i + 1]!
    const edge = { x: b.x - a.x, y: b.y - a.y }
    axes.push({ x: -edge.y, y: edge.x }) // 边 (x, y) 的垂直方向是 (−y, x)
  }
  return axes
}

/** 两个（可能转过的）矩形有没有碰到。 */
export function rotatedRectsIntersect(a: RotatedBox, b: RotatedBox): boolean {
  const ca = cornersOf(a)
  const cb = cornersOf(b)
  for (const axis of [...axesOfRect(ca), ...axesOfRect(cb)]) {
    const pa = project(ca, axis)
    const pb = project(cb, axis)
    // 影子分开了：a 的影子整个在 b 的左边，或者整个在右边
    if (pa.max < pb.min || pb.max < pa.min) return false
  }
  return true
}
