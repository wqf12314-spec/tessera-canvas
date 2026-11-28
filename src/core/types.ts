// 数据层的形状：五层里其他四层都按这里的类型读写数据。

export type NodeId = string

/** 所有节点共有的字段。x、y 是相对父节点的局部坐标，不是画布上的绝对位置。 */
export interface BaseNode {
  id: NodeId
  parentId: NodeId | null // null 表示直接放在画布根上
  x: number
  y: number
  width: number
  height: number
  rotation: number // 角度，绕自身中心；模块 9 才用到
}

export interface RectNode extends BaseNode {
  type: 'rect'
  fill: string
}

export interface GroupNode extends BaseNode {
  type: 'group'
  children: NodeId[] // 顺序 = 叠放顺序，后面的盖在前面的上面
}

// 文字节点在模块 12 加进来
export type CanvasNode = RectNode | GroupNode

/** 一份作品：所有节点平铺在 nodes 表里，rootIds 记录根上有哪些节点。 */
export interface SceneDocument {
  version: 1
  rootIds: NodeId[]
  nodes: Record<NodeId, CanvasNode>
}

export interface Point {
  x: number
  y: number
}
