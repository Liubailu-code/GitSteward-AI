
export type StateUpdate<T> = T | ((previous: T) => T);

export type RetainedCell<T> = {
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  subscribe: (listener: () => void) => () => void;
  setState: (update: StateUpdate<T>) => void;
};

export type RetainedStateStore = {
  cell<T>(key: string, initialValue: T): RetainedCell<T>;
  ref<T>(key: string, initialValue: T): { current: T };
};

export function createRetainedStateStore(): RetainedStateStore {
  const cells = new Map<string, unknown>();
  const refs = new Map<string, unknown>();

  function createCell<T>(initialValue: T): RetainedCell<T> {
    let value = initialValue;
    const listeners = new Set<() => void>();
    return {
      getSnapshot: () => value,
      getServerSnapshot: () => initialValue,
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      },
      setState(update: StateUpdate<T>) {
        const next = typeof update === "function" ? (update as (previous: T) => T)(value) : update;
        if (Object.is(value, next)) return;
        value = next;
        listeners.forEach((listener) => listener());
      }
    };
  }

  return {
    cell<T>(key: string, initialValue: T): RetainedCell<T> {
      if (!cells.has(key)) cells.set(key, createCell(initialValue));
      return cells.get(key) as RetainedCell<T>;
    },
    ref<T>(key: string, initialValue: T): { current: T } {
      if (!refs.has(key)) refs.set(key, { current: initialValue });
      return refs.get(key) as { current: T };
    }
  };
}
