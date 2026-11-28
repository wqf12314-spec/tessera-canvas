import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  ancestorsOf,
  createDocument,
  getNode,
  removeNode,
  validateDocument,
  worldPositionOf,
  bringToFront,
} from "./scene.ts";
import type { GroupNode, RectNode, SceneDocument } from "./types.ts";

function rect(
  id: string,
  parentId: string | null,
  x: number,
  y: number,
): RectNode {
  return {
    id,
    type: "rect",
    parentId,
    x,
    y,
    width: 100,
    height: 50,
    rotation: 0,
    fill: "#8de1c1",
  };
}
function group(
  id: string,
  parentId: string | null,
  x: number,
  y: number,
): GroupNode {
  return {
    id,
    type: "group",
    parentId,
    x,
    y,
    width: 0,
    height: 0,
    rotation: 0,
    children: [],
  };
}

/** 根上：g1(100,100) 里有 rect-1(0,0)、g2(50,80)；g2 里有 rect-2(10,20)。根上还有 rect-3。 */
function sample(): SceneDocument {
  const doc = createDocument();
  addNode(doc, group("g1", null, 100, 100));
  addNode(doc, rect("rect-1", "g1", 0, 0));
  addNode(doc, group("g2", "g1", 50, 80));
  addNode(doc, rect("rect-2", "g2", 10, 20));
  addNode(doc, rect("rect-3", null, 400, 300));
  return doc;
}

test("addNode 同时写 parentId 和父节点的 children", () => {
  const doc = sample();
  assert.deepEqual(doc.rootIds, ["g1", "rect-3"]);
  assert.deepEqual((getNode(doc, "g1") as GroupNode).children, [
    "rect-1",
    "g2",
  ]);
  assert.equal(getNode(doc, "rect-2").parentId, "g2");
  assert.deepEqual(validateDocument(doc), []);
});

test("addNode 可以指定叠放位置", () => {
  const doc = sample();
  addNode(doc, rect("rect-0", null, 0, 0), 0);
  assert.deepEqual(doc.rootIds, ["rect-0", "g1", "rect-3"]);
});

test("addNode 拒绝重复 id、拒绝把元素放进非组节点", () => {
  const doc = sample();
  assert.throws(() => addNode(doc, rect("rect-1", null, 0, 0)), /id 重复/);
  assert.throws(() => addNode(doc, rect("x", "rect-3", 0, 0)), /不是组/);
});

test("worldPositionOf 沿父链一层层加上去", () => {
  const doc = sample();
  assert.deepEqual(worldPositionOf(doc, "rect-3"), { x: 400, y: 300 }); // 在根上，局部 = 真实
  assert.deepEqual(worldPositionOf(doc, "rect-1"), { x: 100, y: 100 }); // 100+0
  assert.deepEqual(worldPositionOf(doc, "rect-2"), { x: 160, y: 200 }); // 100+50+10, 100+80+20
});

test("移动组只改组自己一个数，子元素真实位置跟着变", () => {
  const doc = sample();
  getNode(doc, "g1").x += 30;
  assert.equal(getNode(doc, "rect-2").x, 10); // 子元素局部坐标没动
  assert.deepEqual(worldPositionOf(doc, "rect-2"), { x: 190, y: 200 });
});

test("ancestorsOf 从近到远", () => {
  assert.deepEqual(ancestorsOf(sample(), "rect-2"), ["g2", "g1"]);
});

test("removeNode 删组时连同后代一起删，文档仍然自洽", () => {
  const doc = sample();
  removeNode(doc, "g2");
  assert.equal(doc.nodes["g2"], undefined);
  assert.equal(doc.nodes["rect-2"], undefined);
  assert.deepEqual((getNode(doc, "g1") as GroupNode).children, ["rect-1"]);
  assert.deepEqual(validateDocument(doc), []);
});

test("validateDocument 能发现 parentId 和 children 对不上", () => {
  const doc = sample();
  getNode(doc, "rect-2").parentId = "g1"; // 只改了一边
  assert.equal(validateDocument(doc).length, 1);
});

test("validateDocument 能发现孤儿节点和成环", () => {
  const orphan = sample();
  orphan.nodes["lost"] = rect("lost", null, 0, 0); // 写进了表，没进任何列表
  assert.match(validateDocument(orphan).join(), /孤儿/);

  const loop = sample();
  (getNode(loop, "g2") as GroupNode).children.push("g1"); // g1 → g2 → g1
  assert.match(validateDocument(loop).join(), /不止一次/);
});
test("bringToFront 把节点挪到最上层", () => {
  const doc = createDocument();
  addNode(doc, {
    id: "A",
    parentId: null,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    type: "rect",
    fill: "red",
  });
  addNode(doc, {
    id: "B",
    parentId: null,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    type: "rect",
    fill: "blue",
  });
  bringToFront(doc, "A");
  // TODO 4：置顶 A 以后，rootIds 应该是什么？
  assert.deepEqual(doc.rootIds, ["B", "A"]);
});
