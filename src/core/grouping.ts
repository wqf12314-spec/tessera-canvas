import type { GroupNode, NodeId, SceneDocument } from "./types.ts";
import { childIdsOf, getNode, isGroup } from "./scene.ts";

/**
 * 成组 / 解组。核心只有一句：**真实位置不能变**。
 * 节点的 x、y 是相对爸爸的。换了爸爸，如果 x、y 不改，它在画布上就会"跳"到别处。
 * 所以换爸爸时：新的局部坐标 = 原来的真实位置 − 新爸爸的真实位置。
 */

/** 把同一个爸爸下的几个节点打成一个新组；返回新组的 id。 */
export function groupNodes(
  doc: SceneDocument,
  ids: NodeId[],
  groupId: NodeId,
): NodeId {
  if (ids.length < 2) throw new Error("至少选两个才能成组");
  if (doc.nodes[groupId]) throw new Error(`id 重复：${groupId}`);
  const parentId = getNode(doc, ids[0]!).parentId;
  if (ids.some((id) => getNode(doc, id).parentId !== parentId))
    throw new Error("只能把同一层的元素成组");

  const siblings = childIdsOf(doc, parentId);
  // 按原来的叠放顺序排好，成组后上下关系不变
  const members = [...ids].sort(
    (a, b) => siblings.indexOf(a) - siblings.indexOf(b),
  );

  // 组的原点放在成员们最左上的位置（局部坐标，和成员同一个爸爸）
  const originX = Math.min(...members.map((id) => getNode(doc, id).x));
  const originY = Math.min(...members.map((id) => getNode(doc, id).y));
  const right = Math.max(
    ...members.map((id) => getNode(doc, id).x + getNode(doc, id).width),
  );
  const bottom = Math.max(
    ...members.map((id) => getNode(doc, id).y + getNode(doc, id).height),
  );

  const group: GroupNode = {
    id: groupId,
    parentId,
    type: "group",
    x: originX,
    y: originY,
    width: right - originX,
    height: bottom - originY,
    rotation: 0,
    children: members,
  };

  // 组放在原来最下面那个成员的位置
  const insertAt = siblings.indexOf(members[0]!);
  for (const id of members) siblings.splice(siblings.indexOf(id), 1);
  siblings.splice(insertAt, 0, groupId);
  doc.nodes[groupId] = group;

  // 换爸爸：成员和组原来是同一个爸爸，所以 新局部 = 旧局部 − 组的局部
  for (const id of members) {
    const node = getNode(doc, id);
    node.x -= originX;
    node.y -= originY;
    node.parentId = groupId;
  }
  return groupId;
}

/** 解组：孩子们交还给组的爸爸，放在组原来的位置；返回这些孩子的 id。 */
export function ungroupNode(doc: SceneDocument, groupId: NodeId): NodeId[] {
  const group = getNode(doc, groupId);
  if (!isGroup(group)) throw new Error(`${groupId} 不是组`);
  const siblings = childIdsOf(doc, group.parentId);
  const at = siblings.indexOf(groupId);
  const children = [...group.children];

  // 换爸爸：孩子的新爸爸是组的爸爸，所以 新局部 = 旧局部 + 组的局部
  for (const id of children) {
    const node = getNode(doc, id);
    node.x += group.x;
    node.y += group.y;
    node.parentId = group.parentId;
  }
  siblings.splice(at, 1, ...children);
  delete doc.nodes[groupId];
  return children;
}

/**
 * 点中了 hitId，实际该选谁？
 * 规则：先选到最外层的组；双击"进入"某个组以后（scope = 那个组），就选那个组的直接孩子。
 * 做法：从被点中的元素往上爬，爬到"爸爸就是 scope"为止。
 */
export function selectTarget(
  doc: SceneDocument,
  hitId: NodeId,
  scope: NodeId | null,
): NodeId {
  let current = getNode(doc, hitId);
  while (current.parentId !== scope && current.parentId !== null) {
    current = getNode(doc, current.parentId);
  }
  return current.id;
}
