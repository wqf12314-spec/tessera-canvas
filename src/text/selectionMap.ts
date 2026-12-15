/**
 * 选区映射：浏览器的光标位置 ↔ 数据里"全文第几个字"。
 *
 * 每段 run 渲染成一个 <span>。浏览器告诉我们的光标是"某个 span 里的第几个字"，
 * 数据要的是"整段文字的第几个字"。两头靠"前面所有 span 的字数加起来"来回换算。
 *
 * 换算的核心（spanPosToOffset / offsetToSpanPos）只吃字符串数组，不碰 DOM，所以能用 node 直接测；
 * 下面的 domToOffset / offsetToDom 只是把 DOM 节点翻译成"第几个 span"再调用它们。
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

const TEXT_NODE = 3

/** 只算带 data-run 的 span；末尾换行的占位 <br> 不算 */
function spansOf(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll(':scope > [data-run]')) as HTMLElement[]
}

/** 浏览器给的 (node, offset) → 全文第几个字 */
export function domToOffset(root: HTMLElement, node: Node, offset: number): number {
  const spans = spansOf(root)
  const texts = spans.map((s) => s.textContent ?? '')
  // 光标落在最外层 div 上时，offset 的意思是"第几个孩子前面"
  if (node === root) {
    return spanPosToOffset(texts, { spanIndex: Math.min(offset, spans.length), offsetInSpan: 0 })
  }
  const el = node.nodeType === TEXT_NODE ? node.parentElement : (node as Element)
  const span = el?.closest('[data-run]') as HTMLElement | null
  const spanIndex = span ? spans.indexOf(span) : -1
  // 落在末尾换行的占位 <br> 上：就是全文最后
  if (spanIndex < 0) return el?.hasAttribute('data-placeholder') ? texts.join('').length : 0
  // 文字节点：offset 就是 span 里第几个字；落在 span 元素本身：0 = 开头，其他 = 末尾
  const offsetInSpan = node.nodeType === TEXT_NODE ? offset : offset === 0 ? 0 : texts[spanIndex]!.length
  return spanPosToOffset(texts, { spanIndex, offsetInSpan })
}

/** 全文第几个字 → 浏览器要的 (node, offset)，用来建 Range 放光标 */
export function offsetToDom(root: HTMLElement, index: number): { node: Node; offset: number } {
  const spans = spansOf(root)
  const pos = offsetToSpanPos(spans.map((s) => s.textContent ?? ''), index)
  const span = spans[pos.spanIndex]
  if (!span) return { node: root, offset: 0 }
  const text = span.firstChild
  if (!text) return { node: span, offset: 0 } // 空 span 里没有文字节点
  return { node: text, offset: pos.offsetInSpan }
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
