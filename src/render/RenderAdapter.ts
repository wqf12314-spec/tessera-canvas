import type { NodeId, SceneDocument, Viewport } from '../core/types.ts'

/**
 * 渲染层对上面各层只露出这三个方法。
 * 上层只知道"把这份作品画出来"，不知道底下用的是 DOM 还是 Canvas。
 * 模块 11 加 CanvasRenderer 时，只要再实现一遍这三个方法，上层一行不改。
 */
export interface RenderAdapter {
  /** 挂到页面上的某个容器里，只调一次 */
  mount(container: HTMLElement): void
  /** 按作品数据、当前视口和选中的元素画一遍；任何一个变了就再调一次 */
  render(doc: SceneDocument, viewport: Viewport, selection: ReadonlySet<NodeId>): void
  /** 拆掉自己创建的所有东西 */
  destroy(): void
}
