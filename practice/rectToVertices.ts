// 闭卷：一个（没转的）矩形 → 两个三角形的 6 个顶点，返回 12 个数 [x0,y0, x1,y1, ...]
// 例子：x=10, y=20, 宽 30, 高 10 → 四个角 a(10,20) b(40,20) c(40,30) d(10,30)
//      → 三角形 1 = a b c，三角形 2 = a c d
export function rectToVertices(
  x: number,
  y: number,
  width: number,
  height: number,
): number[] {
  // ① 算出四个角：左上 a、右上 b、右下 c、左下 d（每个角是 { x, y }，用 const 接住）
  const a = { x: x, y: y }; // 左上角
  const b = { x: x + width, y: y };
  const c = { x: x + width, y: y + height }; // 右下角
  const d = { x: x, y: y + height }; // 左下角
  // ② 按 a b c、a c d 的顺序，把 6 个点的 x、y 依次排进一个数组，return
  return [a.x, a.y, b.x, b.y, c.x, c.y, a.x, a.y, c.x, c.y, d.x, d.y];
}
