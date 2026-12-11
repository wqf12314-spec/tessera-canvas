# Tessera 无限画布编辑器

个人项目（2026-11 起）。Vue 3 + TypeScript。
Tessera = 马赛克里的一块小砖：每个图元是一块砖，拼成整张画布。

## 运行
需要 Node 22.6 以上（测试直接用 Node 自带的测试器跑 TypeScript）。

```bash
npm install
npm test        # 单元测试
npm run dev     # 开发页面（模块 2 之后才有画面）
```

## 进度
- [x] 模块 1 数据模型和场景树：`src/core/types.ts`、`src/core/scene.ts`
- [x] 模块 2 分层和渲染适配器：`src/render/RenderAdapter.ts`、`paintList.ts`、`DomRenderer.ts`
- [x] 模块 3 视口平移缩放：`src/core/viewport.ts`（滚轮围绕鼠标缩放、拖动平移）
- [x] 模块 4 选中和拖拽：`src/core/hitTest.ts`、`src/interaction/drag.ts`（点中最上层、基于起点算位移、pointer capture）
- [x] 模块 5 多选和框选：`src/core/geometry.ts`、`src/interaction/selection.ts`（Shift 加选、左→右包含 / 右→左相交）
- [x] 模块 6 撤销 / 重做：`src/core/history.ts`（before/after 补丁、拖动合成一步、没变化不入栈、新编辑清空重做）
- [x] 模块 7 保存和恢复：`src/core/persist.ts`（只存作品、version + 旧存档迁移、读档逐层校验）
- [x] 模块 8 组合和嵌套组：`src/core/grouping.ts`（成组 / 解组真实位置不变、组框现算、点子元素先选外层组、双击进组）
- [x] 模块 9 旋转和缩放：`src/core/transform.ts`、`src/interaction/resize.ts`（绕中心旋转、逆变换命中、逆变换 - 计算 - 正变换缩放，固定对角不动）
- [x] 模块 10 SAT：`src/core/sat.ts`（旋转矩形相交，框选"碰到就选"模式先用正框粗筛再用 SAT 精判）
- [x] 模块 11 Canvas 渲染：`src/render/CanvasRenderer.ts`、`frameScheduler.ts`、`dirtyRect.ts`（同一接口、rAF 一帧画一次、脏矩形只重画变化区域、devicePixelRatio）
- [x] 模块 12 富文本选区和输入法：`src/text/selectionMap.ts`、`richText.ts`、`TextEditor.vue`（span 字数累加做 DOM 位置 ↔ 全文第几个字、数据驱动重画后放回光标、组字期间不改 DOM）
- [x] 模块 13 样式区间拆分合并：`src/text/styleRuns.ts`（splitAt 在边界切开 → 区间内合并新样式 → normalize 合并相邻同样式；重叠样式共存、删字后自动合并；面板上选中文字点加粗 / 斜体 / 红色或 Ctrl+B / Ctrl+I）

设计笔记：`E:\Claude存\画布项目笔记\`
