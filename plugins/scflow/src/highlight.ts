/** What a graph highlights without selecting it: the element of a clicked note, or the carriers of a clicked tag. */
export interface Highlight {
  docId: string;
  ids: string[];
  /** What asked for it, such as `note:<id>` or `tag:<tag>`, so that only one is shown as active. */
  source: string;
}

let current: Highlight | null = null;
const listeners = new Set<() => void>();

export const highlight = {
  get: () => current,
  set: (next: Highlight | null) => {
    if (JSON.stringify(next) === JSON.stringify(current)) return;
    current = next;
    listeners.forEach((listener) => listener());
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
