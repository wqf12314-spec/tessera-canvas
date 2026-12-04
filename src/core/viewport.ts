import type { Point, Viewport } from './types.ts'

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 10

export function createViewport(): Viewport {
  return { x: 0, y: 0, zoom: 1 }
}

/** 画布上的点 → 它现在显示在屏幕的哪里：先放大，再平移。 */
export function worldToScreen(vp: Viewport, p: Point): Point {
  return { x: p.x * vp.zoom + vp.x, y: p.y * vp.zoom + vp.y }
}

/** 屏幕上的点（比如鼠标）→ 它对应画布上的哪里：先减平移，再除放大（倒着做一遍）。 */
export function screenToWorld(vp: Viewport, p: Point): Point {
  return { x: (p.x - vp.x) / vp.zoom, y: (p.y - vp.y) / vp.zoom }
}

/** 拖动画布：鼠标在屏幕上移了多少，画布原点就跟着移多少。 */
export function panBy(vp: Viewport, dx: number, dy: number): Viewport {
  return { ...vp, x: vp.x + dx, y: vp.y + dy }
}

/**
 * 围绕鼠标缩放：鼠标底下那个画布点，缩放前后都待在鼠标底下。
 * 1. 先记下鼠标指着画布上的哪个点 anchor
 * 2. 换成新的 zoom
 * 3. 反推平移：要让 anchor × 新zoom + 新平移 = 鼠标位置
 */
export function zoomAt(vp: Viewport, screenPoint: Point, factor: number): Viewport {
  const anchor = screenToWorld(vp, screenPoint)
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, vp.zoom * factor))
  return {
    zoom,
    x: screenPoint.x - anchor.x * zoom,
    y: screenPoint.y - anchor.y * zoom,
  }
}
