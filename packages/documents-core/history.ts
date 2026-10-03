/**
 * Undo / redo stacks, one per document. An entry is either a delta returned
 * by the type's transactional store (`DocumentHistory`) or, as a fallback, a
 * full snapshot. Entries are opaque JSON values here.
 */

export interface History<S = unknown> {
  undo: S[];
  redo: S[];
}

/** One step of a document's history. `title` is the title to return to. */
export type HistoryEntry =
  | { kind: "delta"; delta: unknown; title: string }
  | { kind: "snapshot"; snapshot: unknown };

export const HISTORY_LIMIT = 50;

export const emptyHistory: History<never> = { undo: [], redo: [] };

export function sameSnapshot(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function capped<S>(stack: S[]): S[] {
  return stack.length > HISTORY_LIMIT ? stack.slice(stack.length - HISTORY_LIMIT) : stack;
}

export function pushSnapshot<S>(history: History<S>, snapshot: S): History<S> {
  return { undo: capped([...history.undo, snapshot]), redo: [] };
}

export interface HistoryStep<S> {
  history: History<S>;
  snapshot: S;
}

export function stepBack<S>(history: History<S>, current: S): HistoryStep<S> | null {
  const snapshot = history.undo[history.undo.length - 1];
  if (snapshot === undefined) return null;
  return {
    snapshot,
    history: { undo: history.undo.slice(0, -1), redo: [...history.redo, current] },
  };
}

export function stepForward<S>(history: History<S>, current: S): HistoryStep<S> | null {
  const snapshot = history.redo[history.redo.length - 1];
  if (snapshot === undefined) return null;
  return {
    snapshot,
    history: { undo: [...history.undo, current], redo: history.redo.slice(0, -1) },
  };
}

export class HistoryStore<S = unknown> {
  private histories = new Map<string, History<S>>();

  get(id: string): History<S> {
    return this.histories.get(id) ?? (emptyHistory as History<S>);
  }

  depths(id: string): { undo: number; redo: number } {
    const history = this.get(id);
    return { undo: history.undo.length, redo: history.redo.length };
  }

  /** Remember a restore point, unless it matches the current content. */
  push(id: string, snapshot: S, current?: S): boolean {
    if (current !== undefined && sameSnapshot(snapshot, current)) return false;
    this.histories.set(id, pushSnapshot(this.get(id), snapshot));
    return true;
  }

  /** Top of a stack, without removing it. */
  peek(id: string, stack: "undo" | "redo"): S | undefined {
    const entries = this.get(id)[stack];
    return entries[entries.length - 1];
  }

  /**
   * Move the top of `from` away and push `inverse` on the other stack (a
   * committed undo or redo).
   */
  shift(id: string, from: "undo" | "redo", inverse: S): void {
    const history = this.get(id);
    const to = from === "undo" ? "redo" : "undo";
    this.histories.set(id, {
      [from]: history[from].slice(0, -1),
      [to]: capped([...history[to], inverse]),
    } as unknown as History<S>);
  }

  back(id: string, current: S): S | null {
    const step = stepBack(this.get(id), current);
    if (!step) return null;
    this.histories.set(id, step.history);
    return step.snapshot;
  }

  forward(id: string, current: S): S | null {
    const step = stepForward(this.get(id), current);
    if (!step) return null;
    this.histories.set(id, step.history);
    return step.snapshot;
  }

  remove(id: string): void {
    this.histories.delete(id);
  }

  removeAll(id: string): void {
    this.remove(id);
  }

  clear(): void {
    this.histories.clear();
  }
}
