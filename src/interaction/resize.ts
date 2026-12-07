import type { NodeId, Point, SceneDocument } from '../core/types.ts'
import { getNode, worldPositionOf } from '../core/scene.ts'
import { cornersOf, rotateVector } from '../core/transform.ts'

export const MIN_SIZE = 10

/**
 * 拖右下角缩放，左上角固定不动。元素可能是转过的。
 * 简历那句"逆变换 - 计算 - 正变换"就是 resizeTo 里的三步。
 */
export interface ResizeState {
  id: NodeId
  startPointer: Point
  startWidth: number
  startHeight: number
  rotation: number
  /** 按下时左上角在画布上的真实位置（转过以后的），整个过程它不许动 */
  fixedCorner: Point
  /** 爸爸的真实位置，最后把真实位置换回局部坐标用 */
  parentWorld: Point
}

export function beginResize(doc: SceneDocument, id: NodeId, pointer: Point): ResizeState {
  const node = getNode(doc, id)
  const world = worldPositionOf(doc, id)
  const parentWorld = { x: world.x - node.x, y: world.y - node.y }
  const corners = cornersOf({ ...world, width: node.width, height: node.height, rotation: node.rotation })
  return {
    id,
    startPointer: pointer,
    startWidth: node.width,
    startHeight: node.height,
    rotation: node.rotation,
    fixedCorner: corners[0]!,
    parentWorld,
  }
}

export function resizeTo(doc: SceneDocument, state: ResizeState, pointer: Point): void {
  const node = getNode(doc, state.id)

  // ① 逆变换：鼠标在画布上挪的这一下，转回"元素自己的方向"，
  //    得到"沿元素的宽挪了多少、沿元素的高挪了多少"
  const moved = { x: pointer.x - state.startPointer.x, y: pointer.y - state.startPointer.y }
  const local = rotateVector(moved, -state.rotation)

  // ② 计算：在不转的世界里，宽高就是简单相加
  const width = Math.max(MIN_SIZE, state.startWidth + local.x)
  const height = Math.max(MIN_SIZE, state.startHeight + local.y)

  // ③ 正变换：从固定的左上角出发，沿元素自己的方向走半个宽、半个高，找到新中心；
  //    元素是绕中心转的，所以"没转时的左上角" = 新中心 − 半个宽高
  const half = rotateVector({ x: width / 2, y: height / 2 }, state.rotation)
  const center = { x: state.fixedCorner.x + half.x, y: state.fixedCorner.y + half.y }

  node.width = width
  node.height = height
  node.x = center.x - width / 2 - state.parentWorld.x
  node.y = center.y - height / 2 - state.parentWorld.y
}

/** 拖旋转手柄：中心指向鼠标的方向。手柄在正上方时角度是 0，所以要 +90。 */
export function angleFromCenter(center: Point, pointer: Point): number {
  const deg = (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI + 90
  return Math.round(deg) // 取整，面板上好看
}
