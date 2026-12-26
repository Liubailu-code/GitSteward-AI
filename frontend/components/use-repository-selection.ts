"use client";

import { useChatWorkspaceState } from "@/components/chat-workspace-provider";

// Shared by single-repository views within the signed-in session. The ongoing
// chat owns its conversation and stream independently of page navigation.
export function useRepositorySelection() {
  return useChatWorkspaceState("repositorySelection", "");
}
