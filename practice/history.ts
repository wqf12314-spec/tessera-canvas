interface Entry {
  before: number;
  after: number;
}

export class MiniHistory {
  private undoStack: Entry[] = [];
  private redoStack: Entry[] = [];

  commit(before: number, after: number): void {
    // TODO 1：没变化就直接 return
    if (before === after) {
      return;
    }
    // TODO 2：放进撤销栈
    this.undoStack.push({ before, after });
    // TODO 3：清空重做栈
    this.redoStack = [];
  }

  undo(): number | null {
    // TODO：从撤销栈拿最上面一条（空的就返回 null），放进重做栈，返回它的 before
    if (this.undoStack.length === 0) return null;
    const entry = this.undoStack.pop()!;
    this.redoStack.push(entry);
    return entry.before;
  }

  redo(): number | null {
    // TODO：反过来，从重做栈拿，放进撤销栈，返回它的 after
    if (this.redoStack.length === 0) return null;
    const entry = this.redoStack.pop()!;
    this.undoStack.push(entry);
    return entry.after;
  }
}
