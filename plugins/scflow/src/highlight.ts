/** The element a graph highlights without selecting it, such as the one of a note clicked in the Notes panel. */
export interface Highlight { docId: string; id: string }

let current: Highlight | null = null;
const listeners = new Set<() => void>();

export const highlight = {
  get: () => current,
  set: (next: Highlight | null) => {
    if (next?.id === current?.id && next?.docId === current?.docId) return;
    current = next;
    listeners.forEach((listener) => listener());
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
