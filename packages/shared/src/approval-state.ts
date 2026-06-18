import type { ApprovalStatus } from "./schemas";

const terminalStatuses = new Set<ApprovalStatus>(["approved", "rejected", "edited", "expired", "cancelled"]);

export function canTransitionApproval(from: ApprovalStatus, to: ApprovalStatus): boolean {
  if (from === to) return true;
  if (terminalStatuses.has(from)) return false;
  if (from === "pending") return terminalStatuses.has(to);
  return false;
}

export function assertApprovalTransition(from: ApprovalStatus, to: ApprovalStatus): void {
  if (!canTransitionApproval(from, to)) {
    throw new Error(`Invalid approval transition from ${from} to ${to}`);
  }
}
