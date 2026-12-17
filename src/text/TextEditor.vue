<script setup lang="ts">
/**
 * 模块 12：富文本选区和输入法；模块 13：选中一段加粗 / 斜体 / 红色（样式区间拆分合并）；
 * 模块 15：回车换行、多段文字（换行在数据里就是一个 \n 字符）；
 * 模块 16：撤销重做（连续打字合并成一步）、复制粘贴带样式（外面复制来的只取纯文本）。
 * 所有修改都走 edit()：先记一步撤销，再换数据、重画。
 * 规则只有一条：DOM 只听数据的。
 *   - 普通输入（打字、删除、粘贴）：beforeinput 里拦下浏览器（preventDefault），
 *     先把光标换算成"第几个字"改数据，再按数据重画 span，最后把光标放回去。
 *   - 输入法组字（compositionstart → compositionend）：这期间不拦也不重画，让浏览器自己显示拼音；
 *     组字结束拿到最终文字，再一次性写进数据、重画。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { createSample, deleteRange, insertText, lineColOf, runTexts, splitLines, type RichText, type TextStyle } from './richText.ts'
import { offsetToSpanPos, readSelection, setCaret } from './selectionMap.ts'
import { applyStyle, everyHas } from './styleRuns.ts'
import { insertRich, parseRichClipboard, RICH_MIME, sliceRich } from './clipboard.ts'
import { TextHistory, type EditKind } from './textHistory.ts'

const root = ref<HTMLDivElement | null>(null)
let rich: RichText = createSample()
const info = ref('点一下文字看看光标在第几个字')
const runsView = ref('')
const wrongWay = ref(false) // 错误示范：组字期间也按数据重画
let composing = false
let compositionRange = { start: 0, end: 0 } // 组字开始时选中的范围
let history = new TextHistory(500)
const undoCount = ref(0)
const redoCount = ref(0)
/** 上次从这个编辑器复制的内容：万一浏览器没把我们的内部格式放进剪贴板，纯文本对得上就用它 */
let lastCopied: RichText | null = null

/** 唯一改数据的入口：记一步撤销 → 换成新数据 → 重画、放回光标 */
function edit(next: RichText, kind: EditKind, caretBefore: number, caretAfter: number, caretEnd?: number) {
  history.record({ before: rich, after: next, caretBefore, caretAfter }, kind, Date.now())
  rich = next
  render(caretAfter, caretEnd)
  undoCount.value = history.undoCount
  redoCount.value = history.redoCount
}

function undo() {
  const back = history.undo()
  if (!back) return
  rich = back.rich
  render(back.caret)
  undoCount.value = history.undoCount
  redoCount.value = history.redoCount
}

function redo() {
  const next = history.redo()
  if (!next) return
  rich = next.rich
  render(next.caret)
  undoCount.value = history.undoCount
  redoCount.value = history.redoCount
}

/** Ctrl+Z 撤销，Ctrl+Y / Ctrl+Shift+Z 重做；不让浏览器用它自己那套撤销（它不认识我们的数据） */
function onKeyDown(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || composing) return
  const key = e.key.toLowerCase()
  if (key === 'z' && !e.shiftKey) {
    e.preventDefault()
    undo()
  } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
    e.preventDefault()
    redo()
  }
}

function styleText(s: TextStyle): string {
  const parts: string[] = []
  if (s.bold) parts.push('font-weight: bold')
  if (s.italic) parts.push('font-style: italic')
  if (s.color) parts.push(`color: ${s.color}`)
  if (s.fontSize) parts.push(`font-size: ${s.fontSize}px`)
  return parts.join('; ')
}

/** 按数据整段重画 span，再把光标放回第 caret 个字（给了 caretEnd 就选中 [caret, caretEnd)） */
function render(caret: number | null, caretEnd?: number) {
  const el = root.value!
  el.innerHTML = ''
  const texts = runTexts(rich)
  rich.runs.forEach((run, i) => {
    const span = document.createElement('span')
    span.dataset.run = String(i)
    span.setAttribute('style', styleText(run.style))
    span.textContent = texts[i]!
    el.appendChild(span)
  })
  // 全文以 \n 结尾时，最后一行是空的，浏览器不给它高度，光标放不上去 → 补一个占位 <br>（不算数据）
  if (rich.text.endsWith('\n')) {
    const br = document.createElement('br')
    br.dataset.placeholder = ''
    el.appendChild(br)
  }
  if (caret !== null) setCaret(el, caret, caretEnd ?? caret)
  runsView.value = rich.runs
    .map((r) => `[${r.start}, ${r.end})  "${rich.text.slice(r.start, r.end)}"  ${JSON.stringify(r.style)}`)
    .join('\n')
  updateInfo()
}

function updateInfo() {
  const el = root.value
  if (!el) return
  const sel = readSelection(el)
  if (!sel) return
  const pos = offsetToSpanPos(runTexts(rich), sel.start)
  const lc = lineColOf(rich.text, sel.start)
  info.value =
    sel.start === sel.end
      ? `光标：全文第 ${sel.start} 个字 = 第 ${pos.spanIndex} 个 span 的第 ${pos.offsetInSpan} 个字 = 第 ${lc.line} 段第 ${lc.col} 个字（共 ${splitLines(rich.text).length} 段）`
      : `选中：[${sel.start}, ${sel.end})`
}

function onBeforeInput(ev: Event) {
  const e = ev as InputEvent
  if (composing || e.isComposing) return // 组字中：让浏览器自己改 DOM，我们不碰
  e.preventDefault() // 其余输入一律自己改数据再重画
  const sel = readSelection(root.value!)
  if (!sel) return
  let { start, end } = sel
  switch (e.inputType) {
    case 'insertText':
    case 'insertReplacementText': {
      const str = e.data ?? ''
      edit(insertText(deleteRange(rich, start, end), start, str), 'typing', start, start + str.length)
      break
    }
    case 'insertFromPaste': // 正常走 onPaste；这里只是兜底
    case 'insertFromDrop': {
      // 换行统一成 \n（Windows 是 \r\n），保留换行
      const str = (e.dataTransfer?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n')
      edit(insertText(deleteRange(rich, start, end), start, str), 'paste', start, start + str.length)
      break
    }
    case 'historyUndo':
      undo()
      break
    case 'historyRedo':
      redo()
      break
    case 'insertParagraph': // 回车
    case 'insertLineBreak': // Shift+回车
      // 不让浏览器自己插 <div> / <br>（那样 DOM 结构就跟数据对不上了），只往数据里插一个 \n
      edit(insertText(deleteRange(rich, start, end), start, '\n'), 'paragraph', start, start + 1)
      break
    case 'deleteContentBackward':
      if (start === end) start = Math.max(0, start - 1)
      edit(deleteRange(rich, start, end), 'delete', sel.start, start)
      break
    case 'deleteContentForward':
      if (start === end) end = Math.min(rich.text.length, end + 1)
      edit(deleteRange(rich, start, end), 'delete', start, start)
      break
    case 'formatBold': // Ctrl+B
      toggleStyle('bold')
      break
    case 'formatItalic': // Ctrl+I
      toggleStyle('italic')
      break
    default:
    // 浏览器自带撤销之类这个练习不做，拦下来什么也不发生
  }
}

/** 工具栏：选中范围里全都有这个样式就去掉，否则加上 */
const RED = '#e53935'
type StyleKey = 'bold' | 'italic' | 'red'
function toggleStyle(key: StyleKey) {
  const sel = readSelection(root.value!)
  if (!sel || sel.start === sel.end) {
    info.value = '先选中一段字再点'
    return
  }
  const { start, end } = sel
  const has =
    key === 'red'
      ? everyHas(rich.runs, start, end, (s) => s.color === RED)
      : everyHas(rich.runs, start, end, (s) => !!s[key])
  const patch = key === 'red' ? { color: has ? undefined : RED } : { [key]: !has }
  // 重画后把选区放回去，方便接着点别的样式
  edit({ ...rich, runs: applyStyle(rich.runs, start, end, patch) }, 'style', start, start, end)
}

function onCompositionStart() {
  composing = true
  compositionRange = readSelection(root.value!) ?? { start: 0, end: 0 }
}

function onInput() {
  // 错误示范：组字期间按数据重画 → 正在打的拼音被冲掉、光标被挪走
  if (composing && wrongWay.value) render(compositionRange.start)
}

function onCompositionEnd(ev: Event) {
  const e = ev as CompositionEvent
  composing = false
  const { start, end } = compositionRange
  // 浏览器组字时改的 DOM 被数据重画覆盖掉
  edit(insertText(deleteRange(rich, start, end), start, e.data ?? ''), 'typing', start, start + (e.data ?? '').length)
}

/** 复制：剪贴板里放两份——纯文本（给别的软件用）+ 我们自己的格式（带样式，粘回来用） */
function onCopy(e: ClipboardEvent) {
  const sel = readSelection(root.value!)
  if (!sel || sel.start === sel.end || !e.clipboardData) return
  e.preventDefault()
  const piece = sliceRich(rich, sel.start, sel.end)
  e.clipboardData.setData('text/plain', piece.text)
  e.clipboardData.setData(RICH_MIME, JSON.stringify(piece))
  lastCopied = piece
}

function onCut(e: ClipboardEvent) {
  const sel = readSelection(root.value!)
  if (!sel || sel.start === sel.end) return
  onCopy(e)
  edit(deleteRange(rich, sel.start, sel.end), 'cut', sel.start, sel.start)
}

/**
 * 粘贴：有我们自己的格式就带样式粘；从网页、Word 复制来的只取纯文本，
 * 不要它的 HTML（里面可能有脚本，样式也会把编辑器弄乱）。
 */
function onPaste(e: ClipboardEvent) {
  e.preventDefault()
  const sel = readSelection(root.value!)
  if (!sel || !e.clipboardData) return
  const plain = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
  const ours = parseRichClipboard(e.clipboardData.getData(RICH_MIME))
  const piece = ours ?? (lastCopied && lastCopied.text === plain ? lastCopied : null)
  const base = deleteRange(rich, sel.start, sel.end)
  const len = piece ? piece.text.length : plain.length
  if (len === 0) return
  const next = piece ? insertRich(base, sel.start, piece) : insertText(base, sel.start, plain)
  edit(next, 'paste', sel.start, sel.start + len)
  info.value = piece ? '粘贴：带样式（内部格式）' : '粘贴：外部内容，只取纯文本'
}

function reset() {
  history = new TextHistory(500)
  undoCount.value = 0
  redoCount.value = 0
  rich = createSample()
  render(null)
}

onMounted(() => {
  render(null)
  document.addEventListener('selectionchange', updateInfo)
})
onBeforeUnmount(() => document.removeEventListener('selectionchange', updateInfo))
</script>

<template>
  <div class="text-panel" @pointerdown.stop @wheel.stop>
    <div class="title">模块 12–16 · 富文本：选区、输入法、样式、换行、撤销、复制粘贴</div>
    <div class="bar">
      <!-- mousedown.prevent：点按钮时不让编辑框丢掉选区 -->
      <button @mousedown.prevent @click="toggleStyle('bold')"><b>B</b> 加粗</button>
      <button @mousedown.prevent @click="toggleStyle('italic')"><i>I</i> 斜体</button>
      <button @mousedown.prevent @click="toggleStyle('red')" style="color: #e53935">红色</button>
      <button @mousedown.prevent :disabled="!undoCount" @click="undo">撤销 ({{ undoCount }})</button>
      <button @mousedown.prevent :disabled="!redoCount" @click="redo">重做 ({{ redoCount }})</button>
    </div>
    <div
      ref="root"
      class="editor"
      contenteditable="true"
      spellcheck="false"
      @beforeinput="onBeforeInput"
      @input="onInput"
      @compositionstart="onCompositionStart"
      @compositionend="onCompositionEnd"
      @copy="onCopy"
      @cut="onCut"
      @paste="onPaste"
      @keydown.stop="onKeyDown"
      @keyup.stop
    ></div>
    <div class="info">{{ info }}</div>
    <label class="wrong"><input v-model="wrongWay" type="checkbox" /> 错误示范：输入法组字时也按数据重画</label>
    <button @click="reset">恢复示例</button>
    <pre class="runs">{{ runsView }}</pre>
  </div>
</template>

<style scoped>
.text-panel { position: fixed; right: 16px; bottom: 16px; width: 380px; padding: 10px; background: #fff; border: 1px solid #ccc; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,.12); z-index: 10; font-size: 13px; display: flex; flex-direction: column; gap: 6px; }
.title { font-weight: bold; }
.bar { display: flex; gap: 6px; }
.editor { border: 1px solid #bbb; border-radius: 4px; padding: 8px; min-height: 28px; font-size: 18px; white-space: pre-wrap; outline-color: #1e90ff; }
.info { color: #555; }
.wrong { color: #c62828; }
.runs { margin: 0; padding: 6px; background: #f6f6f6; font-size: 12px; white-space: pre-wrap; }
button { align-self: flex-start; }
</style>
