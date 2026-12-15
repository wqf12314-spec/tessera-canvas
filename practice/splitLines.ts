// 闭卷：按换行符 \n 把全文切成段落，返回每段的 [start, end)（不含 \n 本身）
// 例子："ab\ncd" → [{start:0,end:2}, {start:3,end:5}]
//      "ab\n"   → [{start:0,end:2}, {start:3,end:3}]（最后一段是空段）
//      ""       → [{start:0,end:0}]
export function splitLines(text: string): { start: number; end: number }[] {
  // ① 准备一个空数组 lines，和这一段从哪开始的 start（第一段从 0 开始）
  const lines: { start: number; end: number }[] = [];
  let start = 0;
  // ② for 循环一个字一个字看：遇到 \n，就把 [start, 这个 \n 的位置)
  //  放进 lines，
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") {
      lines.push({ start: start, end: i });
      start = i + 1;
    }
  }
  //    下一段从 \n 后面一个字开始

  // ③ 循环完，最后一段还没放进去（它后面没有 \n），补上 [start, 全文长度)，return
  lines.push({ start: start, end: text.length });
  return lines;
}
