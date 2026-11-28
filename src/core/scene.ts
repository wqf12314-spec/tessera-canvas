import type {
  CanvasNode,
  GroupNode,
  NodeId,
  Point,
  SceneDocument,
} from "./types.ts";

export function createDocument(): SceneDocument {
  return { version: 1, rootIds: [], nodes: {} };
}

export function getNode(doc: SceneDocument, id: NodeId): CanvasNode {
  const node = doc.nodes[id];
  if (!node) throw new Error(`节点不存在：${id}`);
  return node;
}

export function isGroup(node: CanvasNode): node is GroupNode {
  return node.type === "group";
}

/** 某个父节点下的子节点 id 列表；parentId 为 null 时返回根列表。 */
export function childIdsOf(
  doc: SceneDocument,
  parentId: NodeId | null,
): NodeId[] {
  if (parentId === null) return doc.rootIds;
  const parent = getNode(doc, parentId);
  if (!isGroup(parent)) throw new Error(`${parentId} 不是组，不能有子节点`);
  return parent.children;
}

/**
 * 把节点放进文档。parentId 和父节点的 children 两边同时写，保证一致。
 * index 不传就放到最上层（列表末尾）。
 */
export function addNode(
  doc: SceneDocument,
  node: CanvasNode,
  index?: number,
): void {
  if (doc.nodes[node.id]) throw new Error(`id 重复：${node.id}`);
  const siblings = childIdsOf(doc, node.parentId);
  doc.nodes[node.id] = node;
  siblings.splice(index ?? siblings.length, 0, node.id);
}

/** 删除节点；删组时连同它下面所有后代一起删。 */
export function removeNode(doc: SceneDocument, id: NodeId): void {
  const node = getNode(doc, id);
  const siblings = childIdsOf(doc, node.parentId);
  siblings.splice(siblings.indexOf(id), 1);
  deleteSubtree(doc, id);
}

function deleteSubtree(doc: SceneDocument, id: NodeId): void {
  const node = getNode(doc, id);
  if (isGroup(node))
    for (const childId of node.children) deleteSubtree(doc, childId);
  delete doc.nodes[id];
}

/** 从父节点一路到根，返回祖先 id（近的在前）。 */
export function ancestorsOf(doc: SceneDocument, id: NodeId): NodeId[] {
  const result: NodeId[] = [];
  let current = getNode(doc, id).parentId;
  while (current !== null) {
    result.push(current);
    current = getNode(doc, current).parentId;
  }
  return result;
}

/**
 * 局部坐标 → 画布上的真实位置：沿父链一层层加上去。
 * 现在只处理平移；模块 9 加旋转时改成矩阵相乘。
 */
export function worldPositionOf(doc: SceneDocument, id: NodeId): Point {
  const node = getNode(doc, id);
  let x = node.x;
  let y = node.y;
  for (const ancestorId of ancestorsOf(doc, id)) {
    const ancestor = getNode(doc, ancestorId);
    x += ancestor.x;
    y += ancestor.y;
  }
  return { x, y };
}

/**
 * 检查文档内部是否自洽，返回发现的问题（空数组 = 没问题）。
 * 读存档、写测试时用；正常编辑不会产生这些问题。
 */
export function validateDocument(doc: SceneDocument): string[] {
  const problems: string[] = [];
  const seen = new Set<NodeId>();

  function visit(id: NodeId, expectedParent: NodeId | null): void {
    const node = doc.nodes[id];
    if (!node) return void problems.push(`列表里有 ${id}，但 nodes 里没有`);
    if (seen.has(id))
      return void problems.push(`${id} 出现了不止一次（重复或成环）`);
    seen.add(id);
    if (node.parentId !== expectedParent) {
      problems.push(
        `${id} 的 parentId 是 ${node.parentId}，但它在 ${expectedParent ?? "根"} 的列表里`,
      );
    }
    if (isGroup(node)) for (const childId of node.children) visit(childId, id);
  }

  for (const id of doc.rootIds) visit(id, null);
  for (const id of Object.keys(doc.nodes)) {
    if (!seen.has(id))
      problems.push(`${id} 在 nodes 里，但哪个列表都没有它（孤儿节点）`);
  }
  return problems;
}
/** 置顶：把节点挪到兄弟列表的末尾（画在最上面）。 */
export function bringToFront(doc: SceneDocument, id: NodeId): void {
  const node = getNode(doc, id);
  // TODO 1：拿到它所在的座位表（提示：removeNode 第 39 行怎么拿的）
  const siblings = childIdsOf(doc, node.parentId);
  // TODO 2：从座位表里把它删掉（提示：removeNode 第 40 行）
  siblings.splice(siblings.indexOf(id), 1);
  // TODO 3：把 id 放到座位表最后
  siblings.push(id);
}
