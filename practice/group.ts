interface Point {
  x: number;
  y: number;
}
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// 成组：真实位置 → 组里的局部坐标
export function toLocal(world: Point, group: Point): Point {
  // TODO
  return { x: world.x - group.x, y: world.y - group.y };
}

// 解组：组里的局部坐标 → 真实位置
export function toWorld(local: Point, group: Point): Point {
  // TODO
  return { x: local.x + group.x, y: local.y + group.y };
}

// 刚好包住所有框的大框
export function unionBounds(boxes: Box[]): Box {
  // TODO：找最左、最上、最右、最下，再算宽高
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}
