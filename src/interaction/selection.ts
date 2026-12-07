import type { NodeId, SceneDocument } from '../core/types.ts'
import { rectContains, rectIntersects, type Rect } from '../core/geometry.ts'
import { paintList } from '../render/paintList.ts'

/**
 * 选中状态单独放一个 Set，不存在元素上（不写 selected: true）：
 * 选中是"我现在在看哪几个"，不是作品的一部分，不该进存档和撤销。
 * 每次返回新的 Set，不改旧的，方便 Vue 发现变化。
 */

/** Shift + 点击：没选中就加进来，已选中就去掉。 */
export function toggleSelected(selection: ReadonlySet<NodeId>, id: NodeId): Set<NodeId> {
  const next = new Set(selection)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

/**
 * 框选：box 是画布坐标的框。
 * contain = 元素整个在框里才算（从左往右拖）；intersect = 碰到就算（从右往左拖）。
 * 只框当前这一层（scope 的直接孩子，没进组时就是根上的）：组整个当一块来框。
 */
export function boxSelect(
  doc: SceneDocument,
  box: Rect,
  mode: 'contain' | 'intersect',
  scope: NodeId | null = null,
): Set<NodeId> {
  const hit = new Set<NodeId>()
  for (const item of paintList(doc)) {
    if (item.parentId !== scope) continue
    const ok = mode === 'contain' ? rectContains(box, item) : rectIntersects(box, item)
    if (ok) hit.add(item.id)
  }
  return hit
}
