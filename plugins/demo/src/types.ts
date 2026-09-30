/** The plugin's persisted state (one slice, namespaced to the plugin id). */
export interface DemoItem {
  id: string;
  label: string;
  priority: "low" | "normal" | "high";
  done: boolean;
}

export interface DemoState {
  items: DemoItem[];
  selectedId: string | null;
}

export const initialDemoState: DemoState = { items: [], selectedId: null };
