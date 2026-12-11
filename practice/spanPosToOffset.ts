// 闭卷：span 里的位置 → 全文第几个字
// 例子：spanTexts = ['Hello 世界，这里有', '加粗', '和']，pos = { spanIndex: 1, offsetInSpan: 1 } → 13
export function spanPosToOffset(
  spanTexts: string[], // 每个 span（车厢）里的字
  pos: { spanIndex: number; offsetInSpan: number }, // 第几号车厢、车厢里光标左边有几个字
): number {
  // ① 准备一个会变的总数，一开始是 0
  let total = 0;
  // ② 把"前面的车厢"一节一节加起来（for，i 从 0 开始；想清楚是 < 还是 <=）
  //    每次加的是：第 i 节车厢的字数
  for (let i = 0; i < pos.spanIndex; i++) {
    total += spanTexts[i].length;
  }

  // ③ 返回：总数 + 车厢里光标左边的字数
  return total + pos.offsetInSpan;
}
