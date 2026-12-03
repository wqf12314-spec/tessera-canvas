import type { NodeId, SceneDocument } from "../core/types.ts";
import { getNode, isGroup } from "../core/scene.ts";

/** 一条"要画什么"：坐标已经换成画布上的真实位置。 */
export interface PaintItem {
  id: NodeId;
  kind: "rect" | "group";
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string | null;
}

/**
 * 作品数据 → 按叠放顺序排好的绘制清单（先画的在下面）。
 * 纯函数、不碰 DOM，所以能在 Node 里测试；DOM 和 Canvas 两种渲染器共用它。
 * 从根往下走，把父亲的真实位置顺手传给孩子，每个节点只算一次，
 * 不用像 worldPositionOf 那样每个节点都沿父链重新爬一遍。
 */
export function paintList(doc: SceneDocument): PaintItem[] {
  const items: PaintItem[] = [];

  function visit(id: NodeId, parentX: number, parentY: number): void {
    const node = getNode(doc, id);
    const x = parentX + node.x;
    const y = parentY + node.y;
    items.push({
      id,
      kind: node.type,
      x,
      y,
      width: node.width,
      height: node.height,
      fill: node.type === "rect" ? node.fill : null,
    });
    if (isGroup(node))
      for (const childId of node.children) visit(childId, x, y);
  }

  for (const id of doc.rootIds) visit(id, 0, 0);
  return items;
}
