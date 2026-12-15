<script setup lang="ts">
/**
 * 模块 12：富文本选区和输入法；模块 13：选中一段加粗 / 斜体 / 红色（样式区间拆分合并）；
 * 模块 15：回车换行、多段文字（换行在数据里就是一个 \n 字符）。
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

const root = ref<HTMLDivElement | null>(null)
let rich: RichText = createSample()
const info = ref('点一下文字看看光标在第几个字')
const runsView = ref('')
const wrongWay = ref(false) // 错误示范：组字期间也按数据重画
let composing = false
let compositionRange = { start: 0, end: 0 } // 组字开始时选中的范围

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
    case 'insertReplacementText':
    case 'insertFromPaste':
    case 'insertFromDrop': {
      // 粘贴进来的换行统一成 \n（Windows 是 \r\n），保留换行
      const str = (e.data ?? e.dataTransfer?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n')
      rich = insertText(deleteRange(rich, start, end), start, str)
      render(start + str.length)
      break
    }
    case 'insertParagraph': // 回车
    case 'insertLineBreak': // Shift+回车
      // 不让浏览器自己插 <div> / <br>（那样 DOM 结构就跟数据对不上了），只往数据里插一个 \n
      rich = insertText(deleteRange(rich, start, end), start, '\n')
      render(start + 1)
      break
    case 'deleteContentBackward':
      if (start === end) start = Math.max(0, start - 1)
      rich = deleteRange(rich, start, end)
      render(start)
      break
    case 'deleteContentForward':
      if (start === end) end = Math.min(rich.text.length, end + 1)
      rich = deleteRange(rich, start, end)
      render(start)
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
  rich = { ...rich, runs: applyStyle(rich.runs, start, end, patch) }
  render(start, end) // 重画后把选区放回去，方便接着点别的样式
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
  rich = insertText(deleteRange(rich, start, end), start, e.data ?? '')
  render(start + (e.data ?? '').length) // 浏览器组字时改的 DOM 被数据重画覆盖掉
}

function reset() {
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
    <div class="title">模块 12–15 · 富文本：选区、输入法、样式区间、回车换行</div>
    <div class="bar">
      <!-- mousedown.prevent：点按钮时不让编辑框丢掉选区 -->
      <button @mousedown.prevent @click="toggleStyle('bold')"><b>B</b> 加粗</button>
      <button @mousedown.prevent @click="toggleStyle('italic')"><i>I</i> 斜体</button>
      <button @mousedown.prevent @click="toggleStyle('red')" style="color: #e53935">红色</button>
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
      @keydown.stop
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
