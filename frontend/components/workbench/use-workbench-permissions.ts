"use client";

import { useCurrentUser } from "@/components/layout/auth-controls";

export function useWorkbenchPermissions() {
  const role = useCurrentUser()?.role;
  const canSync = role === "owner" || role === "maintainer";
  return {
    canManage: role === "owner",
    canSync,
    canApprove: role === "owner" || role === "maintainer",
    canRun: canSync || role === "developer"
  };
}
