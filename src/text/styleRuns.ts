/**
 * 模块 13：样式区间的拆分和合并。
 * runs 始终保持三条规矩：首尾相接、不重叠、盖满全文。
 * 给 [start, end) 加样式分三步：
 *   1. splitAt：在 start、end 两个位置把 run 切开，让区间边界正好落在 run 边界上
 *   2. 区间里的每一段，把新样式合并进去（{...旧样式, ...新样式}，不会冲掉原来的其他样式）
 *   3. normalize：相邻样式一样的段合成一段，空段去掉
 */
import type { TextRun, TextStyle } from "./richText.ts";

/** 去掉值是 false / undefined 的样式，{bold:false} 和 {} 算同一种 */
export function cleanStyle(style: TextStyle): TextStyle {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(style)) {
    if (value !== false && value !== undefined) out[key] = value;
  }
  return out as TextStyle;
}

export function sameStyle(a: TextStyle, b: TextStyle): boolean {
  const ca = cleanStyle(a) as Record<string, unknown>;
  const cb = cleanStyle(b) as Record<string, unknown>;
  const keys = Object.keys(ca);
  return (
    keys.length === Object.keys(cb).length && keys.every((k) => ca[k] === cb[k])
  );
}

/** 在第 index 个字处把 run 切成两段。index 正好在边界上（或超出）就不用切 */
export function splitAt(runs: TextRun[], index: number): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    if (run.start < index && index < run.end) {
      out.push({ start: run.start, end: index, style: run.style });
      out.push({ start: index, end: run.end, style: run.style });
    } else {
      out.push(run);
    }
  }
  return out;
}

/** 相邻样式相同的合成一段；空段去掉（全空时留一个） */
export function normalize(runs: TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    if (run.end <= run.start) continue;
    const last = out[out.length - 1];
    if (last && sameStyle(last.style, run.style)) {
      out[out.length - 1] = { ...last, end: run.end };
    } else {
      out.push({ ...run, style: cleanStyle(run.style) });
    }
  }
  if (out.length === 0)
    out.push({ start: 0, end: 0, style: cleanStyle(runs[0]?.style ?? {}) });
  return out;
}

/** 给 [start, end) 加样式：先切、再合并样式、最后整理 */
export function applyStyle(
  runs: TextRun[],
  start: number,
  end: number,
  patch: TextStyle,
): TextRun[] {
  if (end <= start) return runs;
  const cut = splitAt(splitAt(runs, start), end);
  const styled = cut.map((run) =>
    run.start >= start && run.end <= end
      ? { ...run, style: { ...run.style, ...patch } }
      : run,
  );
  return normalize(styled);
}

/** [start, end) 里是不是每个字都有这个样式（工具栏按钮用来决定是加还是去掉） */
export function everyHas(
  runs: TextRun[],
  start: number,
  end: number,
  test: (s: TextStyle) => boolean,
): boolean {
  return runs
    .filter((r) => r.end > start && r.start < end)
    .every((r) => test(r.style));
}

/**
 * 模块 17：光标处的样式 = 光标左边那个字的样式（在最开头就看第一个字）。
 * 跟 insertText 的规矩一致：新打的字跟着左边那段走，所以工具栏亮的就是"接下来打的字会是什么样"。
 */
export function styleAt(runs: TextRun[], index: number): TextStyle {
  const target = index <= 0 ? 0 : index - 1
  const run = runs.find((r) => r.start <= target && target < r.end) ?? runs[runs.length - 1]
  return cleanStyle(run?.style ?? {})
}
