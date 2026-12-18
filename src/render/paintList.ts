import type { NodeId, SceneDocument } from '../core/types.ts'
import { getNode, isGroup } from '../core/scene.ts'
import type { RichText } from '../text/richText.ts'
import { boundsOfPoints, cornersOf } from '../core/transform.ts'

/** 一条"要画什么"：坐标已经换成画布上的真实位置。 */
export interface PaintItem {
  id: NodeId
  parentId: NodeId | null
  kind: 'rect' | 'group' | 'text'
  x: number
  y: number
  width: number
  height: number
  /** 绕自己中心转的角度（度）；组的框永远是正的，为 0 */
  rotation: number
  fill: string | null
  /** 文本框的内容（只有 kind 是 text 才有） */
  rich?: RichText
}

/**
 * 作品数据 → 按叠放顺序排好的绘制清单（先画的在下面）。
 * 纯函数、不碰 DOM，所以能在 Node 里测试；DOM 和 Canvas 两种渲染器共用它。
 * 从根往下走，把父亲的真实位置顺手传给孩子，每个节点只算一次，
 * 不用像 worldPositionOf 那样每个节点都沿父链重新爬一遍。
 *
 * 组的框不用存：画完孩子以后，用孩子们的框现算一个"刚好包住所有孩子"的框，
 * 这样拖了组里的元素，组的虚线框也跟着变，不会过期。
 */
export function paintList(doc: SceneDocument): PaintItem[] {
  const items: PaintItem[] = []

  /** 返回这个节点（含所有后代）在画布上占的框，给爸爸算包围盒用。 */
  function visit(id: NodeId, parentX: number, parentY: number): PaintItem {
    const node = getNode(doc, id)
    const x = parentX + node.x
    const y = parentY + node.y
    const item: PaintItem = {
      id,
      parentId: node.parentId,
      kind: node.type,
      x,
      y,
      width: node.width,
      height: node.height,
      rotation: isGroup(node) ? 0 : node.rotation,
      fill: node.type === 'rect' ? node.fill : null,
      ...(node.type === 'text' ? { rich: node.rich } : {}),
    }
    items.push(item)
    if (isGroup(node) && node.children.length > 0) {
      // 孩子可能转过：用它们转过以后的四个角来包
      const corners = node.children.flatMap((childId) => cornersOf(visit(childId, x, y)))
      Object.assign(item, boundsOfPoints(corners))
    }
    return item
  }

  for (const id of doc.rootIds) visit(id, 0, 0)
  return items
}
