// 闭卷：自动换行。一串字一个一个往这一行里放，放不下就换到下一行
// charWidth(字) 告诉你这个字多宽；maxWidth 是一行最多多宽
// 例子：每个字 10 像素、最宽 25 → "abcde" 切成 ["ab", "cd", "e"]
// 规矩：每行至少放一个字（一个字比整行还宽也得放进去，不然永远放不下）
export function wrapLine(
  text: string,
  maxWidth: number,
  charWidth: (ch: string) => number,
): string[] {
  // ① 准备：lines 空数组；当前这一行 line = ''；当前这一行已经多宽 width = 0
  const lines = [];
  let line = "";
  let width = 0;
  // ② for 每个字 ch：
  //    先量它多宽 w
  //    如果这一行不是空的，并且 width + w 超过 maxWidth：把 line 放进 lines，line 和 width 清零
  //    然后把 ch 加到 line 后面，width 加上 w

  for (const ch of text) {
    const w = charWidth(ch);
    if (line && width + w > maxWidth) {
      lines.push(line);
      line = "";
      width = 0;
    }
    line += ch;
    width += w;
  }
  // ③ 循环完，最后一行还没放进去（跟 splitLines 一样），补上，return
  lines.push(line);
  return lines;
}
