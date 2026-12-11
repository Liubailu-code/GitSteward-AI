"use client";

import { createContext, useContext, useRef, useSyncExternalStore } from "react";
import { createRetainedStateStore } from "@/lib/retained-state";

const ChatWorkspaceContext = createContext<ReturnType<typeof createRetainedStateStore> | null>(null);

export function ChatWorkspaceProvider({ children }: { children: React.ReactNode }) {
  const store = useRef<ReturnType<typeof createRetainedStateStore> | null>(null);
  if (!store.current) store.current = createRetainedStateStore();
  return <ChatWorkspaceContext.Provider value={store.current}>{children}</ChatWorkspaceContext.Provider>;
}

function useChatWorkspace() {
  const store = useContext(ChatWorkspaceContext);
  if (!store) throw new Error("ChatWorkspaceProvider is required");
  return store;
}


export function useChatWorkspaceState<T>(key: string, initialValue: T) {
  const cell = useChatWorkspace().cell(key, initialValue);
  const value = useSyncExternalStore(cell.subscribe, cell.getSnapshot, cell.getServerSnapshot);
  return [value, cell.setState, cell.getSnapshot] as const;
}

export function useChatWorkspaceRef<T>(key: string, initialValue: T) {
  return useChatWorkspace().ref(key, initialValue);
}
