import type { NodeId, SceneDocument } from "../core/types.ts";
import type { RenderAdapter } from "./RenderAdapter.ts";
import { paintList } from "./paintList.ts";

/** 用一个个绝对定位的 div 画作品。 */
export class DomRenderer implements RenderAdapter {
  private root: HTMLDivElement | null = null;
  /** id → 已经创建的 div，下次 render 复用，不重建 */
  private elements = new Map<NodeId, HTMLDivElement>();

  mount(container: HTMLElement): void {
    const root = document.createElement("div");
    root.style.position = "relative";
    root.style.width = "100%";
    root.style.height = "100%";
    root.style.overflow = "hidden";
    container.appendChild(root);
    this.root = root;
  }

  render(doc: SceneDocument): void {
    const root = this.root;
    if (!root) throw new Error("先 mount 再 render");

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
      el.style.border = item.kind === "group" ? "1px dashed #888" : "none";
      // appendChild 对已在页面上的元素是"挪到最后"，
      // 所以按清单顺序 append 一遍，DOM 顺序 = 叠放顺序，后面的盖住前面的
      root.appendChild(el);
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

  destroy(): void {
    this.root?.remove();
    this.root = null;
    this.elements.clear();
  }
}
