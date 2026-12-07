import type { Point } from './types.ts'

/** 一个可能转过的矩形：x、y、宽高是"没转时"的样子，rotation 是绕自己中心转的角度（度，顺时针）。 */
export interface RotatedBox {
  x: number
  y: number
  width: number
  height: number
  rotation: number
}

const toRad = (deg: number) => (deg * Math.PI) / 180

/**
 * 把一个"箭头"（向量）转 deg 度。屏幕 y 往下，所以正角度是顺时针，和 CSS rotate 一致。
 * x' = x·cos − y·sin，y' = x·sin + y·cos
 */
export function rotateVector(v: Point, deg: number): Point {
  const c = Math.cos(toRad(deg))
  const s = Math.sin(toRad(deg))
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }
}

/** 点 p 绕 center 转 deg 度：先变成"从中心出发的箭头"，转箭头，再加回中心。 */
export function rotatePoint(p: Point, center: Point, deg: number): Point {
  const v = rotateVector({ x: p.x - center.x, y: p.y - center.y }, deg)
  return { x: center.x + v.x, y: center.y + v.y }
}

export function centerOf(box: RotatedBox): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** 转过以后四个角在画布上的位置：左上、右上、右下、左下。 */
export function cornersOf(box: RotatedBox): Point[] {
  const c = centerOf(box)
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    { x: box.x, y: box.y + box.height },
  ].map((p) => rotatePoint(p, c, box.rotation))
}

/** 刚好包住几个点的正框（不转的框）。 */
export function boundsOfPoints(points: Point[]): { x: number; y: number; width: number; height: number } {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top }
}

/**
 * 点是否落在转过的矩形里。
 * 逆变换：把点绕矩形中心"反着转"回去，问题就变成了"点在不在没转的矩形里"，
 * 这个模块 4 已经会了。
 */
export function containsPoint(box: RotatedBox, p: Point): boolean {
  const q = rotatePoint(p, centerOf(box), -box.rotation)
  return q.x >= box.x && q.x <= box.x + box.width && q.y >= box.y && q.y <= box.y + box.height
}
