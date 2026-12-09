/**
 * 一帧只画一次。
 * 拖拽时一帧里 pointermove 可能来好几次，每次都立刻画就是白画：屏幕一帧只刷新一次，
 * 中间画的那几遍用户根本看不到。
 * 所以 schedule 只是"记一下要画"，真正的画放到下一次 requestAnimationFrame 里，
 * 这一帧里不管 schedule 多少次，都只画一次，而且画的是最新的状态。
 *
 * requestFrame 从外面传进来：浏览器里传 requestAnimationFrame，测试里传一个假的，
 * 这样不用浏览器也能测。
 */
export function createFrameScheduler(
  draw: () => void,
  requestFrame: (callback: () => void) => unknown = (cb) => requestAnimationFrame(cb),
) {
  let pending = false

  return {
    schedule(): void {
      if (pending) return // 这一帧已经约好要画了，不用再约
      pending = true
      requestFrame(() => {
        pending = false
        draw()
      })
    },
  }
}
