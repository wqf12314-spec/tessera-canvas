import type { NodeId, Point, SceneDocument } from '../core/types.ts'
import { getNode } from '../core/scene.ts'

/**
 * 一次拖拽从按下到松开要记住的东西。
 * 关键：只记"起点"，之后每次移动都用 当前 − 起点 算总位移，
 * 不是每帧把这一小步加到 x 上（那样小误差会越攒越多，元素慢慢漂离鼠标）。
 */
export interface DragState {
  id: NodeId
  /** 按下时鼠标在画布上的位置 */
  startPointer: Point
  /** 按下时元素自己的 x、y（局部坐标） */
  startNode: Point
}

/** 按下：记起点。 */
export function beginDrag(doc: SceneDocument, id: NodeId, pointer: Point): DragState {
  const node = getNode(doc, id)
  return { id, startPointer: pointer, startNode: { x: node.x, y: node.y } }
}

/**
 * 移动：元素位置 = 起始位置 + (当前鼠标 − 起点鼠标)。
 * pointer 是画布坐标（已经除过 zoom），所以缩放后拖动也跟手。
 * 现在组只有平移，画布上的位移 = 局部坐标的位移；模块 9 有旋转后要换算。
 */
export function dragTo(doc: SceneDocument, state: DragState, pointer: Point): void {
  const node = getNode(doc, state.id)
  node.x = state.startNode.x + (pointer.x - state.startPointer.x)
  node.y = state.startNode.y + (pointer.y - state.startPointer.y)
}
