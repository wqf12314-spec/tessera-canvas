import type { NodeId, SceneDocument, Viewport } from "../core/types.ts";
import type { RenderAdapter } from "./RenderAdapter.ts";
import { paintList, type PaintItem } from "./paintList.ts";
import { fontOf, textLayout } from "../text/canvasText.ts";
import type { RichText } from "../text/richText.ts";

/** 用一个个绝对定位的 div 画作品。 */
export class DomRenderer implements RenderAdapter {
  /** 窗户：固定在页面上，超出的部分裁掉 */
  private root: HTMLDivElement | null = null;
  /** 画布层：所有元素放在这里面，视口只改它一个的 transform */
  private world: HTMLDivElement | null = null;
  /** id → 已经创建的 div，下次 render 复用，不重建 */
  private elements = new Map<NodeId, HTMLDivElement>();
  /** 文本框上次画的是哪份文字、多宽：没变就不重建里面的字 */
  private drawnText = new WeakMap<HTMLDivElement, { rich: RichText; width: number }>();

  mount(container: HTMLElement): void {
    const root = document.createElement("div");
    root.style.position = "relative";
    root.style.width = "100%";
    root.style.height = "100%";
    root.style.overflow = "hidden";

    const world = document.createElement("div");
    world.style.position = "absolute";
    world.style.left = "0";
    world.style.top = "0";
    world.style.transformOrigin = "0 0";

    root.appendChild(world);
    container.appendChild(root);
    this.root = root;
    this.world = world;
  }

  render(doc: SceneDocument, viewport: Viewport, selection: ReadonlySet<NodeId>): void {
    const world = this.world;
    if (!world) throw new Error("先 mount 再 render");

    // 平移缩放只改画布层一个 transform，里面的元素坐标一个都不动
    world.style.transform = `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`;

    const alive = new Set<NodeId>();
    for (const item of paintList(doc)) {
      let el = this.elements.get(item.id);
      if (!el) {
        el = document.createElement("div");
        el.dataset.id = item.id;
        el.style.position = "absolute";
        el.style.boxSizing = "border-box";
        this.elements.set(item.id, el);
      }
      el.style.left = `${item.x}px`;
      el.style.top = `${item.y}px`;
      el.style.width = `${item.width}px`;
      el.style.height = `${item.height}px`;
      el.style.background = item.fill ?? "transparent";
      // 绕自己中心转（CSS 默认就绕中心），left/top 用的是没转时的左上角
      el.style.transform = item.rotation ? `rotate(${item.rotation}deg)` : "";
      el.style.border = item.kind === "group" ? "1px dashed #888" : "none";
      if (item.kind === "text") this.drawText(el, item);
      // 选中的元素画一圈蓝色外框（outline 不占位置，不会把元素撑大）
      el.style.outline = selection.has(item.id) ? "2px solid #1e90ff" : "none";
      // appendChild 对已在页面上的元素是"挪到最后"，
      // 所以按清单顺序 append 一遍，DOM 顺序 = 叠放顺序，后面的盖住前面的
      world.appendChild(el);
      alive.add(item.id);
    }

    // 作品里已经没有的节点，把它的 div 删掉
    for (const [id, el] of this.elements) {
      if (!alive.has(id)) {
        el.remove();
        this.elements.delete(id);
      }
    }
  }

  /**
   * 文本框：不让浏览器自己换行，按跟 Canvas 同一份排版（layoutRich）把每一截字摆到算好的位置，
   * 三种渲染器换行位置才完全一样，高度也对得上。
   */
  private drawText(el: HTMLDivElement, item: PaintItem): void {
    const last = this.drawnText.get(el);
    if (last && last.rich === item.rich && last.width === item.width) return;
    this.drawnText.set(el, { rich: item.rich!, width: item.width });
    el.replaceChildren();
    for (const line of textLayout(item.rich!, item.width).lines) {
      for (const seg of line.segs) {
        const span = document.createElement("span");
        span.textContent = seg.text;
        // pointer-events:none：点到字上也算点到文本框这个 div（跟方块一样），不然双击收不到
        span.style.cssText = "position:absolute; white-space:pre; line-height:1; pointer-events:none;";
        span.style.font = fontOf(seg.style);
        span.style.left = `${seg.x}px`;
        // 跟 Canvas 一样：基线在行高 0.75 处；span 的 line-height 为 1，顶部大约在基线往上 0.8 个字号
        span.style.top = `${line.y + line.height * 0.75 - (seg.style.fontSize ?? 18) * 0.8}px`;
        span.style.color = seg.style.color ?? "#222";
        const deco = [seg.style.underline && "underline", seg.style.strike && "line-through"].filter(Boolean);
        if (deco.length) span.style.textDecoration = deco.join(" ");
        el.appendChild(span);
      }
    }
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
    this.world = null;
    this.elements.clear();
  }
}
