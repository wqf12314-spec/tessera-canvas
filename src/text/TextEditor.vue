<script setup lang="ts">
/**
 * 模块 12：富文本选区和输入法；模块 13：选中一段加粗 / 斜体 / 红色（样式区间拆分合并）；
 * 模块 15：回车换行、多段文字（换行在数据里就是一个 \n 字符）；
 * 模块 16：撤销重做（连续打字合并成一步）、复制粘贴带样式（外面复制来的只取纯文本）；
 * 模块 17：下划线 / 删除线 / 字号 / 颜色（字符级，进 runs）、对齐（段落级，进 paras）；
 *   工具栏回显：光标处看左边那个字（styleAt），选中一段看"全都有才亮"（everyHas）；
 * 模块 18：embedded 模式——双击画布上的文本框时，同一个编辑器盖在文本框上面编辑，
 *   每次改动 emit('change') 交回去，按 Esc / 点到别处 emit('exit')。
 * 所有修改都走 edit()：先记一步撤销，再换数据、重画。
 * 规则只有一条：DOM 只听数据的。
 *   - 普通输入（打字、删除、粘贴）：beforeinput 里拦下浏览器（preventDefault），
 *     先把光标换算成"第几个字"改数据，再按数据重画 span，最后把光标放回去。
 *   - 输入法组字（compositionstart → compositionend）：这期间不拦也不重画，让浏览器自己显示拼音；
 *     组字结束拿到最终文字，再一次性写进数据、重画。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { FONT_FAMILY } from './canvasText.ts'
import { createSample, deleteRange, insertText, lineColOf, parasOf, runTexts, setAlign, splitLines, type Align, type RichText, type TextStyle } from './richText.ts'
import { offsetToSpanPos, readSelection, setCaret } from './selectionMap.ts'
import { applyStyle, everyHas, styleAt } from './styleRuns.ts'
import { insertRich, parseRichClipboard, RICH_MIME, sliceRich } from './clipboard.ts'
import { TextHistory, type EditKind } from './textHistory.ts'

const props = defineProps<{
  /** 嵌在画布文本框上编辑：只留工具栏和编辑区 */
  embedded?: boolean
  /** 开始编辑时的文字（embedded 时由画布传进来） */
  initial?: RichText
}>()
const emit = defineEmits<{ change: [rich: RichText]; exit: [] }>()

const root = ref<HTMLDivElement | null>(null)
let rich: RichText = props.initial ?? createSample()
const info = ref('点一下文字看看光标在第几个字')
const runsView = ref('')
const wrongWay = ref(false) // 错误示范：组字期间也按数据重画
let composing = false
let compositionRange = { start: 0, end: 0 } // 组字开始时选中的范围
let history = new TextHistory(500)
const undoCount = ref(0)
const redoCount = ref(0)
/** 工具栏现在显示的状态（光标 / 选区一动就重算） */
const DEFAULT_SIZE = 18
const toolbar = ref({ bold: false, italic: false, underline: false, strike: false, color: '#000000', fontSize: String(DEFAULT_SIZE), align: 'left' as Align })
/** 编辑框里最后一次的选区：点颜色框 / 字号下拉时焦点会离开编辑框、选区读不到，就用这个 */
let lastSel: { start: number; end: number } | null = null
/** 上次从这个编辑器复制的内容：万一浏览器没把我们的内部格式放进剪贴板，纯文本对得上就用它 */
let lastCopied: RichText | null = null

/** 唯一改数据的入口：记一步撤销 → 换成新数据 → 重画、放回光标 */
function edit(next: RichText, kind: EditKind, caretBefore: number, caretAfter: number, caretEnd?: number) {
  history.record({ before: rich, after: next, caretBefore, caretAfter }, kind, Date.now())
  rich = next
  render(caretAfter, caretEnd)
  undoCount.value = history.undoCount
  redoCount.value = history.redoCount
  emit('change', rich)
}

function undo() {
  const back = history.undo()
  if (!back) return
  rich = back.rich
  render(back.caret)
  undoCount.value = history.undoCount
  redoCount.value = history.redoCount
  emit('change', rich)
}

function redo() {
  const next = history.redo()
  if (!next) return
  rich = next.rich
  render(next.caret)
  undoCount.value = history.undoCount
  redoCount.value = history.redoCount
  emit('change', rich)
}

/** Ctrl+Z 撤销，Ctrl+Y / Ctrl+Shift+Z 重做；不让浏览器用它自己那套撤销（它不认识我们的数据） */
function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.embedded && !composing) {
    emit('exit') // 退出编辑，回到画布
    return
  }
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
  const lines = [s.underline && 'underline', s.strike && 'line-through'].filter(Boolean)
  if (lines.length) parts.push(`text-decoration: ${lines.join(' ')}`)
  if (s.color) parts.push(`color: ${s.color}`)
  if (s.fontSize) parts.push(`font-size: ${s.fontSize}px`)
  return parts.join('; ')
}

/**
 * 按数据整个重画，再把光标放回第 caret 个字（给了 caretEnd 就选中 [caret, caretEnd)）。
 * 每段一个 <div>（对齐设在 div 上），段里每截样式一个 <span>；
 * 每个元素都写上 data-start = 它从全文第几个字开始，选区换算直接用。\n 不进 DOM，换行靠 div。
 */
function render(caret: number | null, caretEnd?: number) {
  const el = root.value!
  el.innerHTML = ''
  const paras = parasOf(rich)
  splitLines(rich.text).forEach((line, li) => {
    const div = document.createElement('div')
    div.dataset.para = String(li)
    div.dataset.start = String(line.start)
    div.style.textAlign = paras[li]!.align ?? 'left'
    rich.runs.forEach((run, ri) => {
      // 这截样式跟这一段重叠的部分（开头取大、结尾取小，跟 sliceRich 一样）
      const s = Math.max(run.start, line.start)
      const e = Math.min(run.end, line.end)
      if (s >= e) return
      const span = document.createElement('span')
      span.dataset.run = String(ri)
      span.dataset.start = String(s)
      span.setAttribute('style', styleText(run.style))
      span.textContent = rich.text.slice(s, e)
      div.appendChild(span)
    })
    // 空段：浏览器不给高度，光标放不上去 → 补一个占位 <br>（不算数据）
    if (!div.firstChild) div.appendChild(document.createElement('br'))
    el.appendChild(div)
  })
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
  lastSel = sel
  const pos = offsetToSpanPos(runTexts(rich), sel.start)
  const lc = lineColOf(rich.text, sel.start)
  info.value =
    sel.start === sel.end
      ? `光标：全文第 ${sel.start} 个字 = 第 ${pos.spanIndex} 个 span 的第 ${pos.offsetInSpan} 个字 = 第 ${lc.line} 段第 ${lc.col} 个字（共 ${splitLines(rich.text).length} 段）`
      : `选中：[${sel.start}, ${sel.end})`
  updateToolbar(sel.start, sel.end)
}

/** 工具栏回显：光标处看左边那个字；选中一段时"全都有才亮"，字号 / 颜色不统一就显示空 */
function updateToolbar(start: number, end: number) {
  const align = parasOf(rich)[lineColOf(rich.text, start).line]?.align ?? 'left'
  if (start === end) {
    const s = styleAt(rich.runs, start)
    toolbar.value = {
      bold: !!s.bold, italic: !!s.italic, underline: !!s.underline, strike: !!s.strike,
      color: s.color ?? '#000000', fontSize: String(s.fontSize ?? DEFAULT_SIZE), align,
    }
    return
  }
  const all = (test: (s: TextStyle) => boolean) => everyHas(rich.runs, start, end, test)
  const first = styleAt(rich.runs, start + 1) // 选区第一个字
  const size = first.fontSize ?? DEFAULT_SIZE
  const color = first.color ?? '#000000'
  toolbar.value = {
    bold: all((s) => !!s.bold), italic: all((s) => !!s.italic),
    underline: all((s) => !!s.underline), strike: all((s) => !!s.strike),
    color: all((s) => (s.color ?? '#000000') === color) ? color : '#000000',
    fontSize: all((s) => (s.fontSize ?? DEFAULT_SIZE) === size) ? String(size) : '',
    align,
  }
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
    case 'formatUnderline': // Ctrl+U
      toggleStyle('underline')
      break
    case 'formatStrikeThrough':
      toggleStyle('strike')
      break
    default:
    // 浏览器自带撤销之类这个练习不做，拦下来什么也不发生
  }
}

/** 字符级样式只对选中的字生效；没选中就提示 */
function selectedRange(): { start: number; end: number } | null {
  const sel = readSelection(root.value!) ?? lastSel
  if (!sel || sel.start === sel.end) {
    info.value = '先选中一段字再点'
    return null
  }
  return sel
}

/** 工具栏开关类样式：选中范围里全都有就去掉，否则加上 */
type ToggleKey = 'bold' | 'italic' | 'underline' | 'strike'
function toggleStyle(key: ToggleKey) {
  const sel = selectedRange()
  if (!sel) return
  const has = everyHas(rich.runs, sel.start, sel.end, (s) => !!s[key])
  // 重画后把选区放回去，方便接着点别的样式
  edit({ ...rich, runs: applyStyle(rich.runs, sel.start, sel.end, { [key]: !has }) }, 'style', sel.start, sel.start, sel.end)
}

/** 颜色、字号：选中的字统一改成这个值（走的还是模块 13 的 applyStyle） */
function setValueStyle(patch: TextStyle) {
  const sel = selectedRange()
  if (!sel) return
  edit({ ...rich, runs: applyStyle(rich.runs, sel.start, sel.end, patch) }, 'style', sel.start, sel.start, sel.end)
}

function onColor(e: Event) {
  setValueStyle({ color: (e.target as HTMLInputElement).value })
}

function onFontSize(e: Event) {
  const size = Number((e.target as HTMLSelectElement).value)
  setValueStyle({ fontSize: size === DEFAULT_SIZE ? undefined : size })
}

/** 对齐是段落级：只有光标也能设，改的是光标 / 选区碰到的那几段 */
function onAlign(align: Align) {
  const sel = readSelection(root.value!)
  if (!sel) return
  edit(setAlign(rich, sel.start, sel.end, align), 'style', sel.start, sel.start, sel.end === sel.start ? undefined : sel.end)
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
  lastSel = null
  history = new TextHistory(500)
  undoCount.value = 0
  redoCount.value = 0
  rich = createSample()
  render(null)
}

onMounted(() => {
  if (props.embedded) {
    render(rich.text.length) // 一进来光标放在最后
    root.value!.focus()
  } else {
    render(null)
  }
  document.addEventListener('selectionchange', updateInfo)
})
onBeforeUnmount(() => document.removeEventListener('selectionchange', updateInfo))
</script>

<template>
  <div :class="embedded ? 'text-embedded' : 'text-panel'" @pointerdown.stop @wheel.stop @dblclick.stop>
    <div v-if="!embedded" class="title">模块 12–17 · 富文本：选区、输入法、样式、换行、撤销、复制粘贴、工具栏回显</div>
    <!-- embedded 时工具栏搬到页面顶上那一栏（不然会跟着文本框一起被缩放、旋转） -->
    <Teleport to="#text-toolbar" :disabled="!embedded">
    <div class="bar">
      <!-- mousedown.prevent：点按钮时不让编辑框丢掉选区 -->
      <button @mousedown.prevent :class="{ on: toolbar.bold }" title="加粗 Ctrl+B" @click="toggleStyle('bold')"><b>B</b></button>
      <button @mousedown.prevent :class="{ on: toolbar.italic }" title="斜体 Ctrl+I" @click="toggleStyle('italic')"><i>I</i></button>
      <button @mousedown.prevent :class="{ on: toolbar.underline }" title="下划线 Ctrl+U" @click="toggleStyle('underline')"><u>U</u></button>
      <button @mousedown.prevent :class="{ on: toolbar.strike }" title="删除线" @click="toggleStyle('strike')"><s>S</s></button>
      <input type="color" title="颜色" :value="toolbar.color" @mousedown.stop @change="onColor" />
      <select title="字号" :value="toolbar.fontSize" @change="onFontSize">
        <option value="" disabled>混合</option>
        <option v-for="n in [12, 14, 18, 24, 32]" :key="n" :value="String(n)">{{ n }}</option>
      </select>
    </div>
    <div class="bar">
      <button v-for="a in (['left', 'center', 'right'] as const)" :key="a" @mousedown.prevent :class="{ on: toolbar.align === a }" @click="onAlign(a)">
        {{ a === 'left' ? '靠左' : a === 'center' ? '居中' : '靠右' }}
      </button>
      <button @mousedown.prevent :disabled="!undoCount" @click="undo">撤销 ({{ undoCount }})</button>
      <button @mousedown.prevent :disabled="!redoCount" @click="redo">重做 ({{ redoCount }})</button>
    </div>
    </Teleport>
    <div
      ref="root"
      class="editor"
      :style="{ fontFamily: FONT_FAMILY }"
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
    <template v-if="!embedded">
    <div class="info">{{ info }}</div>
    <label class="wrong"><input v-model="wrongWay" type="checkbox" /> 错误示范：输入法组字时也按数据重画</label>
    <button @click="reset">恢复示例</button>
    <pre class="runs">{{ runsView }}</pre>
    </template>
  </div>
</template>

<style scoped>
.text-panel { position: fixed; right: 16px; bottom: 16px; width: 380px; padding: 10px; background: #fff; border: 1px solid #ccc; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,.12); z-index: 10; font-size: 13px; display: flex; flex-direction: column; gap: 6px; }
.title { font-weight: bold; }
/* 嵌在文本框上：没有边框和内边距，字号、行高跟画布上的排版一致，白底盖住画布上原来的字 */
.text-embedded { width: 100%; }
.text-embedded .editor { border: none; border-radius: 0; padding: 0; min-height: 0; line-height: 1.4; background: #fff; outline: 2px solid #1e90ff; word-break: break-all; line-break: anywhere; } /* 不用浏览器的避头尾规则，跟画布上的贪心换行一致 */
.bar { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.bar button.on { background: #1e90ff; color: #fff; border-color: #1e90ff; }
.bar input[type="color"] { width: 32px; height: 24px; padding: 0; border: 1px solid #bbb; }
.editor { border: 1px solid #bbb; border-radius: 4px; padding: 8px; min-height: 28px; font-size: 18px; white-space: pre-wrap; outline-color: #1e90ff; }
.info { color: #555; }
.wrong { color: #c62828; }
.runs { margin: 0; padding: 6px; background: #f6f6f6; font-size: 12px; white-space: pre-wrap; }
button { align-self: flex-start; }
</style>
