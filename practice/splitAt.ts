// 闭卷：在第 index 个字处把 run 切成两段（剪刀）
// 例子：runs = [{start:0, end:5, style:{}}]，index = 2
//      → [{start:0, end:2, style:{}}, {start:2, end:5, style:{}}]
// index 正好在边界上（0、5）或者不在这段里：不用剪，原样放进去
type TextRun = { start: number; end: number; style: Record<string, unknown> };

export function splitAt(runs: TextRun[], index: number): TextRun[] {
  // ① 准备一个空数组装结果
  const out: TextRun[] = [];
  // ② 一段一段看（for...of）
  //    如果 index 严格落在这段里面（开头 < index，并且 index < 结尾）：
  //      放进去两段：[开头, index) 和 [index, 结尾)，样式都跟原来一样
  //    否则：原样放进去
  for (const run of runs) {
    if (run.start < index && index < run.end) {
      out.push({ start: run.start, end: index, style: run.style });
      out.push({ start: index, end: run.end, style: run.style });
    } else {
      out.push(run);
    }
  }
  // ③ 返回结果数组
  return out;
}
