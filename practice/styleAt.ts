// 闭卷：光标在第 index 个字前面，返回"光标处的样式" = 光标左边那个字的样式
// 光标在最开头（index 是 0）就看第 0 个字
// 例子：text "abcde"，runs [0,2) 普通、[2,4) 加粗、[4,5) 红色
//      index 3（c|d）→ 左边是 c（第 2 个字）→ 加粗
//      index 4（d|e）→ 左边是 d（第 3 个字）→ 加粗
type Style = { bold?: boolean; italic?: boolean; color?: string };
type Run = { start: number; end: number; style: Style };

export function styleAt(runs: Run[], index: number): Style {
  // ① 算出要看第几个字 target：index 是 0 就看 0，否则看 index - 1（光标左边那个）
  const target = index === 0 ? 0 : index - 1;
  // ② 在 runs 里找盖住 target 的那段：start <= target 并且 target < end（用 find）
  const run = runs.find((run) => run.start <= target && target < run.end);
  // ③ 找到了 return 它的 style；没找到（比如全文是空的）return {}
  return run ? run.style : {};
}
