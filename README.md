# Tessera 无限画布编辑器

个人项目（2026-11 起）。Vue 3 + TypeScript。
Tessera = 马赛克里的一块小砖：每个图元是一块砖，拼成整张画布。

**在线体验**：https://wqf12314-spec.github.io/tessera-canvas/ （每次 push 到 main，GitHub Actions 自动跑测试、打包、发布）

## 运行
需要 Node 22.6 以上（测试直接用 Node 自带的测试器跑 TypeScript）。

```bash
npm install
npm test        # 单元测试
npm run dev     # 开发页面
npm run build   # 打包到 dist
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
- [x] 模块 14 WebGL 渲染器：`src/render/WebGLRenderer.ts`、`webglMath.ts`（同一个 RenderAdapter 接口；矩形拆成两个三角形，整张图批量一次 drawArrays；视口作为 uniform 交给着色器；顶点常驻 GPU，只缩放平移时不上传、拖动时只上传变了的方块；DOM → Canvas → WebGL 轮换）
- [x] 模块 15 回车换行和多段文字：`src/text/richText.ts`（换行就是一个 `\n` 字，runs 规矩不变；`splitLines` 切段；拦下浏览器自己插的 div / br）
- [x] 模块 16 文本撤销重做 + 复制粘贴：`src/text/textHistory.ts`、`clipboard.ts`（连续打字合并成一步：同类型 + 500ms 内 + 光标接着；复制放纯文本 + 内部格式两份，外部内容只取纯文本防 XSS；`sliceRich` / `insertRich`）
- [x] 模块 17 更多样式和工具栏回显：`src/text/styleRuns.ts`（下划线 / 删除线 / 字号 / 颜色走字符级 runs，对齐是段落级单独存 `paras`；光标处样式 = 左边那个字 `styleAt`，选区"全都有才亮"）
- [x] 模块 18 文本框上画布：`src/text/layout.ts`、`canvasText.ts`（自己做自动换行 `wrapLine` / `layoutRich`，三种渲染器共用一份排版；高度按内容算出写回 height，命中、框选、SAT 不用改；双击盖一个 DOM 编辑框，跟着视口缩放旋转，整次编辑算一步撤销；WebGL 端文字画在叠加的 Canvas 2D 层上）


## 性能实测（2026-12-12，WebGL 列 2026-12-15）
测法：页面"压测"栏往画布里加 N 个方块，连续 3 秒每帧改一次，用 `requestAnimationFrame` 时间戳算帧率（`src/bench/benchmark.ts`）。
机器：本人 Windows 笔记本 + Chrome，显示器约 180Hz（帧率上限 180）。

| 方块数 | 场景 | DOM 渲染 FPS | Canvas 渲染 FPS | WebGL 渲染 FPS |
|---|---|---|---|---|
| 1000 | 拖一个元素 | 131 | 176.3 | 180 |
| 1000 | 缩放画布 | 102.3 | 180 | 180 |
| 5000 | 拖一个元素 | 24.4 | 180 | 180 |
| 5000 | 缩放画布 | 8.4 | 161.3 | 180 |
| 10000 | 拖一个元素 | 11.5 | 180 | 180 |
| 10000 | 缩放画布 | 2.7 | 84.5 | 180 |

怎么看：
- **Canvas 拖一个元素一直是 180**（顶到刷新率）：脏矩形只重画元素旧位置和新位置合起来那一小块，跟总数关系不大。
- **Canvas 缩放在 1 万个时降到 84.5**：视口变了要整张重画，1 万个都得画一遍，这是 Canvas 的真实代价。
- **DOM 两个场景都随数量明显变慢**：1 万个 div 光是样式计算、排版和绘制就很重；而且当前 DomRenderer 每次 render 都把所有 div 的样式重设一遍（简单但没做差异更新），这部分还能优化。
- **WebGL 六组全是 180、0 掉帧，平均每帧 5.6ms**（就是 180Hz 屏一帧的时间，真实上限比这高，被屏幕卡住了）。1 万个缩放：DOM 2.7 → Canvas 84.5 → WebGL 180。
- **WebGL 第一版反而比 Canvas 慢**（1 万个拖动 49.8、缩放 49.5）：每帧在 CPU 上把 1 万个方块重新排成 12 万个数（每个颜色还跑一次正则）、再整份上传。瓶颈在 CPU 准备数据，不在 GPU 画。改成顶点常驻 GPU：只缩放平移时一个数都不传，只改 uniform；拖动时逐个比对，只重写、只上传变了的那个方块（`bufferSubData`）；颜色解析加缓存。改完六组全满帧。
- 结论：元素少（1000 以内）两种都流畅；上到几千、一万，Canvas + 脏矩形 + rAF 合帧明显更稳，这也是做 RenderAdapter、两种渲染可切换的原因。

设计笔记：`E:\Claude存\画布项目笔记\`
