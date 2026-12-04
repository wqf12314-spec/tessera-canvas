import type { Point, Viewport } from "../src/core/types";

export function worldToScreen(vp: Viewport, p: Point): Point {
  return {
    x: p.x * vp.zoom + vp.x,
    y: p.y * vp.zoom + vp.y,
  };
}
export function screenToWorld(vp: Viewport, p: Point): Point {
  return {
    x: (p.x - vp.x) / vp.zoom,
    y: (p.y - vp.y) / vp.zoom,
  };
}
