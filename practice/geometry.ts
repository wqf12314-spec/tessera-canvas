export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectIntersects(a: Rect, b: Rect): boolean {
  // TODO：反过来想，四种"分开"的情况，有一种就不相交
  const separated =
    a.x + a.width < b.x || // a 在 b 左边
    b.x + b.width < a.x || // a 在 b 右边
    a.y + a.height < b.y || // a 在 b 上边
    b.y + b.height < a.y;

  return !separated;
}
