/**
 * Fallback used ONLY when packages/plugin-api/dist is absent (e.g. a fresh
 * checkout). tsconfig resolves the real generated types first.
 */
export interface SliceHandle<T> {
  get(): T;
  set(next: Partial<T> | ((prev: T) => Partial<T>)): void;
  [key: string]: any;
}

export interface PluginContext {
  registerHandler<P = any>(
    event: string,
    handler: (e: { payload: P; [key: string]: any }) => any,
  ): any;
  emit(event: string, payload?: any): any;
  slice<T>(...args: any[]): SliceHandle<T>;
  [key: string]: any;
}

export interface PluginDefinition {
  [key: string]: any;
}
