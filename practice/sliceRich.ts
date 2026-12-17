// 闭卷：从富文本里截出 [start, end) 这一截，文字和样式区间都要，区间坐标从 0 重新算
// 例子：text "abcde"，runs [0,2) 普通、[2,4) 加粗、[4,5) 红色
//      截 [1,4) → text "bcd"，runs [0,1) 普通、[1,3) 加粗
type Style = { bold?: boolean; italic?: boolean; color?: string };
type Run = { start: number; end: number; style: Style };
type Rich = { text: string; runs: Run[] };

export function sliceRich(rich: Rich, start: number, end: number): Rich {
  // ① 准备空数组 runs
  const runs: Run[] = [];
  // ② for 每一段 run：
  //    这段和 [start, end) 重叠的部分 = 左边取两个开头里大的、右边取两个结尾里小的
  // （Math.max / Math.min，用 const 接住）
  //    重叠部分不是空的（左 < 右）才要：坐标减掉 start 再放进 runs，样式照抄
  for (const run of rich.runs) {
    const left = Math.max(run.start, start);
    const right = Math.min(run.end, end);
    if (left < right) {
      runs.push({ start: left - start, end: right - start, style: run.style });
    }
  }
  // ③ return 截出来的文字（text.slice）和 runs
  return { text: rich.text.slice(start, end), runs };
}
