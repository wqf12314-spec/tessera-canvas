import type { NodeId, Point, SceneDocument } from "../src/core/types.ts";
import { getNode } from "../src/core/scene.ts";

export interface DragState {
  // TODO：要记哪三样东西？（提示：拖的是谁、手的起点、纸的起点）
  id: NodeId;
  startPointer: Point;
  startNode: Point;
}

export function beginDrag(
  doc: SceneDocument,
  id: NodeId,
  pointer: Point,
): DragState {
  const node = getNode(doc, id);
  return {
    id,
    startPointer: pointer,
    startNode: { x: node.x, y: node.y },
  };
}

export function dragTo(
  doc: SceneDocument,
  state: DragState,
  pointer: Point,
): void {
  const node = getNode(doc, state.id);
  node.x = state.startNode.x + (pointer.x - state.startPointer.x);
  node.y = state.startNode.y + (pointer.y - state.startPointer.y);
}
