/**
 * 压测：往画布里加 N 个方块，然后连续 3 秒每帧改一次（拖一个元素 / 缩放画布），
 * 用 requestAnimationFrame 的时间戳记下每一帧什么时候到，算出平均帧率和最慢的一帧。
 *
 * 为什么用 rAF 时间戳量：浏览器每刷新一次屏幕就调一次 rAF。主线程忙不过来（JS 太慢、DOM 排版太慢），
 * 下一次 rAF 就会迟到，两次时间戳的间隔变大，帧率就掉了。它量到的是"用户真正看到的流畅度"。
 * 注意：帧率上限 = 显示器刷新率（60Hz 屏最多 60，144Hz 屏最多 144）。
 */
import { addNode, removeNode } from '../core/scene.ts'
import type { NodeId, SceneDocument } from '../core/types.ts'

export interface FrameStats {
  frames: number // 一共量了几帧
  avgFps: number // 平均帧率
  avgMs: number // 平均每帧多少毫秒
  worstMs: number // 最慢的一帧多少毫秒
  jank: number // 掉帧次数：间隔超过中位数 1.5 倍的帧
}

/** 一串 rAF 时间戳 → 帧率统计 */
export function frameStats(stamps: number[]): FrameStats {
  const gaps: number[] = []
  for (let i = 1; i < stamps.length; i++) gaps.push(stamps[i]! - stamps[i - 1]!)
  if (gaps.length === 0) return { frames: 0, avgFps: 0, avgMs: 0, worstMs: 0, jank: 0 }
  const total = stamps[stamps.length - 1]! - stamps[0]!
  const sorted = [...gaps].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]!
  const round1 = (n: number) => Math.round(n * 10) / 10
  return {
    frames: gaps.length,
    avgFps: round1((gaps.length / total) * 1000),
    avgMs: round1(total / gaps.length),
    worstMs: round1(sorted[sorted.length - 1]!),
    jank: gaps.filter((g) => g > median * 1.5).length,
  }
}

/** 加 count 个小方块排成方阵，返回它们的 id（压测完用来删掉） */
export function addBenchNodes(doc: SceneDocument, count: number): NodeId[] {
  const cols = Math.ceil(Math.sqrt(count))
  const ids: NodeId[] = []
  for (let i = 0; i < count; i++) {
    const id = `P${i}`
    addNode(doc, {
      id,
      parentId: null,
      type: 'rect',
      x: 360 + (i % cols) * 18,
      y: 20 + Math.floor(i / cols) * 18,
      width: 14,
      height: 14,
      rotation: 0,
      fill: `hsl(${(i * 37) % 360}, 60%, 65%)`,
    })
    ids.push(id)
  }
  return ids
}

export function removeBenchNodes(doc: SceneDocument, ids: NodeId[]): void {
  for (const id of ids) if (doc.nodes[id]) removeNode(doc, id)
}

/** 连续 durationMs 毫秒，每帧调一次 onFrame(已过去的毫秒)，最后返回每帧的时间戳（只在浏览器里用） */
export function measureFrames(durationMs: number, onFrame: (elapsed: number) => void): Promise<number[]> {
  return new Promise((resolve) => {
    const stamps: number[] = []
    let t0 = -1
    const tick = (now: number) => {
      if (t0 < 0) t0 = now
      stamps.push(now)
      if (now - t0 >= durationMs) return resolve(stamps)
      onFrame(now - t0)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}
