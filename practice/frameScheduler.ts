export function createFrameScheduler(
  draw: () => void, // 真正画画的函数
  requestFrame: (callback: () => void) => unknown, // 就是 requestAnimationFrame
) {
  // ① 一个开关：记住"这一帧已经约过车了没有"（提示：let，一开始是 false）
  let pending = false;

  return {
    schedule(): void {
      // ② 已经约过了 → 直接 return，不再约
      if (pending) return;
      // ③ 没约过 → 把开关打开，然后约下一班车：requestFrame(() => { ... })

      pending = true;
      requestFrame(() => {
        pending = false;
        draw();
      });

      // ④ 车来了（回调里面）：先把开关关上，再调用 draw()
    },
  };
}
