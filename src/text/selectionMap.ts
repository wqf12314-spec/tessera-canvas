/**
 * 选区映射：浏览器的光标位置 ↔ 数据里"全文第几个字"。
 *
 * 每段 run 渲染成一个 <span>。浏览器告诉我们的光标是"某个 span 里的第几个字"，
 * 数据要的是"整段文字的第几个字"。两头靠"前面所有 span 的字数加起来"来回换算。
 *
 * 换算的核心（spanPosToOffset / offsetToSpanPos）只吃字符串数组，不碰 DOM，所以能用 node 直接测；
 * 模块 17 加了段落以后，DOM 版改成渲染时把"从全文第几个字开始"直接写在元素上（data-start），
 * 原理一样，只是累加提前做好了。
 */

/** 光标落在第几个 span 的第几个字 */
export interface SpanPos {
  spanIndex: number
  offsetInSpan: number
}

/** span 里的位置 → 全文第几个字：前面所有 span 的字数加起来，再加 span 里的偏移 */
export function spanPosToOffset(spanTexts: string[], pos: SpanPos): number {
  let total = 0
  for (let i = 0; i < pos.spanIndex; i++) total += spanTexts[i]!.length
  return total + pos.offsetInSpan
}

/**
 * 全文第几个字 → 落在哪个 span 的第几个字。
 * 正好在两个 span 交界时，算前一个 span 的末尾（打字时跟着左边那段的样式走）。
 */
export function offsetToSpanPos(spanTexts: string[], index: number): SpanPos {
  let start = 0
  for (let i = 0; i < spanTexts.length; i++) {
    const end = start + spanTexts[i]!.length
    if (index <= end) return { spanIndex: i, offsetInSpan: Math.max(0, index - start) }
    start = end
  }
  // 超出全文：放到最后一个 span 的末尾
  const last = spanTexts.length - 1
  if (last < 0) return { spanIndex: 0, offsetInSpan: 0 }
  return { spanIndex: last, offsetInSpan: spanTexts[last]!.length }
}

// ---------- 下面是 DOM 版，只在浏览器里用 ----------
//
// 模块 17 起，每段文字渲染成一个 <div data-para data-start>（对齐要按段设，段得是块元素），
// 段里每截样式是一个 <span data-run data-start>。\n 本身不进 DOM，换行由 div 撑出来。
// data-start 就是"前面所有字数加起来"的结果，渲染时算好写在元素上，换算时直接拿来用：
//   全文第几个字 = span 的 data-start + span 里的偏移

const TEXT_NODE = 3

function parasIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll(':scope > [data-para]')) as HTMLElement[]
}

const startOf = (el: HTMLElement) => Number(el.dataset.start)
const endOf = (el: HTMLElement) => startOf(el) + (el.textContent ?? '').length

/** 浏览器给的 (node, offset) → 全文第几个字 */
export function domToOffset(root: HTMLElement, node: Node, offset: number): number {
  const paras = parasIn(root)
  if (paras.length === 0) return 0
  // 光标落在最外层 div 上：offset 是"第几段前面"
  if (node === root) return offset < paras.length ? startOf(paras[offset]!) : endOf(paras[paras.length - 1]!)
  const el = node.nodeType === TEXT_NODE ? node.parentElement : (node as Element)
  const span = el?.closest('[data-run]') as HTMLElement | null
  if (span && root.contains(span)) {
    // 文字节点：offset 就是 span 里第几个字；落在 span 元素本身：0 = 开头，其他 = 末尾
    if (node.nodeType === TEXT_NODE) return startOf(span) + offset
    return offset === 0 ? startOf(span) : endOf(span)
  }
  // 落在段落 div 上（空段、占位 <br>）：0 = 段首，其他 = 段尾
  const para = el?.closest('[data-para]') as HTMLElement | null
  if (para && root.contains(para)) return offset === 0 ? startOf(para) : endOf(para)
  return 0
}

/** 全文第几个字 → 浏览器要的 (node, offset)，用来建 Range 放光标 */
export function offsetToDom(root: HTMLElement, index: number): { node: Node; offset: number } {
  const paras = parasIn(root)
  if (paras.length === 0) return { node: root, offset: 0 }
  // 先找段：段首 <= index <= 段尾（index 正好是 \n 的位置 = 这段的末尾）
  const para = paras.find((p) => startOf(p) <= index && index <= endOf(p)) ?? paras[paras.length - 1]!
  const spans = Array.from(para.querySelectorAll('[data-run]')) as HTMLElement[]
  // 再找段里的 span；交界处算前一个 span 的末尾（打字跟着左边那段的样式走）
  const span = spans.find((sp) => startOf(sp) <= index && index <= endOf(sp))
  if (!span || !span.firstChild) return { node: para, offset: 0 } // 空段：光标放在段首
  return { node: span.firstChild, offset: Math.min(index - startOf(span), span.firstChild.textContent!.length) }
}

/** 读当前选区，换成全文的 [start, end)；光标不在 root 里就返回 null */
export function readSelection(root: HTMLElement): { start: number; end: number } | null {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0 || !sel.anchorNode || !sel.focusNode) return null
  if (!root.contains(sel.anchorNode) || !root.contains(sel.focusNode)) return null
  const a = domToOffset(root, sel.anchorNode, sel.anchorOffset)
  const b = domToOffset(root, sel.focusNode, sel.focusOffset)
  return { start: Math.min(a, b), end: Math.max(a, b) }
}

/** 把光标 / 选区放到全文的 [start, end) */
export function setCaret(root: HTMLElement, start: number, end = start): void {
  const sel = window.getSelection()
  if (!sel) return
  const a = offsetToDom(root, start)
  const b = offsetToDom(root, end)
  const range = document.createRange()
  range.setStart(a.node, a.offset)
  range.setEnd(b.node, b.offset)
  sel.removeAllRanges()
  sel.addRange(range)
}
