interface Point {
  x: number;
  y: number;
}

// 把一串点投到 axis 方向上，返回影子从哪到哪
export function project(
  points: Point[],
  axis: Point,
): { min: number; max: number } {
  // ① 每个点算一个影子位置：p.x × axis.x + p.y × axis.y
  //    （提示：模块 8 用过 points.map((p) => ...)，把每个点变成一个数）
  const values = points.map((p) => p.x * axis.x + p.y * axis.y);
  // ② 返回最小的和最大的（提示：Math.min(...数组)）
  return { min: Math.min(...values), max: Math.max(...values) };
}

// a、b 是两个形状的角，axes 是要试的轴
export function intersects(a: Point[], b: Point[], axes: Point[]): boolean {
  // 对每一条轴（提示：for (const axis of axes) { ... }）：
  for (const axis of axes) {
    //   ① 算 a 的影子、b 的影子（用上面的 project）
    const pa = project(a, axis);
    const pb = project(b, axis);
    //   ② 影子分开了 → 直接 return false
    if (pa.max < pb.min || pb.max < pa.min) {
      return false;
    }
  }
  // 所有轴都试完还没 return → return true
  return true;
}
