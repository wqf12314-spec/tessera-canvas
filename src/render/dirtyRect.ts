import type { NodeId } from '../core/types.ts'
import { boundsOfPoints, cornersOf } from '../core/transform.ts'
import type { Rect } from '../core/geometry.ts'
import type { PaintItem } from './paintList.ts'

/** 一个元素在画布上占的正框（转过的用四个角包）。 */
export function boundsOf(item: PaintItem): Rect {
  return boundsOfPoints(cornersOf(item))
}

function same(a: PaintItem, b: PaintItem): boolean {
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height &&
    a.rotation === b.rotation && a.fill === b.fill && a.rich === b.rich
  )
}

function union(a: Rect | null, b: Rect): Rect {
  if (!a) return b
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  }
}

/**
 * 脏矩形：这次和上次比，哪块区域要重画。
 * 一个元素变了：它原来待的地方要擦掉（旧框），新地方要画上（新框），两个框都算脏。
 * 新加的只有新框，删掉的只有旧框。最后把所有脏框合成一个大框。
 * 返回 null = 什么都没变，这一帧不用画。
 * 叠放顺序变了很难只画一块，返回 'full' 让渲染器整张重画。
 */
export function dirtyRect(prev: PaintItem[], next: PaintItem[]): Rect | null | 'full' {
  const order = (items: PaintItem[]) => items.map((it) => it.id).join('|')
  const prevIds = prev.map((it) => it.id)
  const nextIds = new Set(next.map((it) => it.id))
  // 只比都还在的那些元素的先后顺序
  const keptPrev = prev.filter((it) => nextIds.has(it.id))
  const prevIdSet = new Set(prevIds)
  const keptNext = next.filter((it) => prevIdSet.has(it.id))
  if (order(keptPrev) !== order(keptNext)) return 'full'

  const before = new Map<NodeId, PaintItem>(prev.map((it) => [it.id, it]))
  let dirty: Rect | null = null
  for (const item of next) {
    const old = before.get(item.id)
    if (!old) dirty = union(dirty, boundsOf(item)) // 新加的
    else if (!same(old, item)) dirty = union(union(dirty, boundsOf(old)), boundsOf(item)) // 变了
    before.delete(item.id)
  }
  for (const removed of before.values()) dirty = union(dirty, boundsOf(removed)) // 删掉的
  return dirty
}
