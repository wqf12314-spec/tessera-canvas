import { rotatePoint } from "../src/core/transform.ts"; // 这个函数直接用，不用你写

interface Point {
  x: number;
  y: number;
}
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export function containsPoint(box: Box, p: Point): boolean {
  // 先写中文，再翻译：
  // ① 算出中心：x + 宽的一半，y + 高的一半
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // ② 把 p 绕中心"反着转"：rotatePoint(点, 中心, 角度)，反着转就是角度前面加个负号
  const back = rotatePoint(p, center, -box.rotation);
  // ③ 拿转回来的点，判断在不在没转的方框里（模块 4 那四个条件）
  return (
    back.x >= box.x &&
    back.x <= box.x + box.width &&
    back.y >= box.y &&
    back.y <= box.y + box.height
  );
}
