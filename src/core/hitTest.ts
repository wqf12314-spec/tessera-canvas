import type { NodeId, Point, SceneDocument } from './types.ts'
import { paintList } from '../render/paintList.ts'
import { containsPoint } from './transform.ts'

/**
 * 鼠标点在画布上的 point，点中了谁？
 * 绘制清单是"先画的在下面"，所以倒着找：从最上面那个开始，第一个包含这个点的就是它。
 * 组本身是透明的框，现在不让它被点中（模块 8 再处理"点子元素先选组"）。
 * 转过的元素：把点反着转回去再判断（containsPoint 里的逆变换）。
 */
export function hitTest(doc: SceneDocument, point: Point): NodeId | null {
  const items = paintList(doc)
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!
    if (item.kind === 'group') continue
    if (containsPoint(item, point)) return item.id
  }
  return null
}
