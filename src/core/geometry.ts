import type { Point } from "./types.ts";

/** 轴对齐的矩形（没有旋转）：左上角 + 宽高。 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 两个点拉出一个框。鼠标可能往左上拖，所以取小的当左上角、宽高取绝对值。 */
export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

/** inner 整个都在 outer 里面（四条边都没出界）。 */
export function rectContains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

/**
 * 两个框有没有重叠（AABB 相交）。
 * 反过来想更简单：只要 a 完全在 b 的左边、右边、上边、下边，四种之一，就不重叠；
 * 四种都不是，就重叠。
 */
export function rectIntersects(a: Rect, b: Rect): boolean {
  const separated =
    a.x + a.width < b.x || // a 在 b 左边
    b.x + b.width < a.x || // a 在 b 右边
    a.y + a.height < b.y || // a 在 b 上边
    b.y + b.height < a.y; // a 在 b 下边
  return !separated;
}
