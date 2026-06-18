import { describe, expect, it } from "vitest";
import { assertApprovalTransition, canTransitionApproval } from "./approval-state";

describe("approval state machine", () => {
  it("allows pending approvals to be approved, rejected, or edited", () => {
    expect(canTransitionApproval("pending", "approved")).toBe(true);
    expect(canTransitionApproval("pending", "rejected")).toBe(true);
    expect(canTransitionApproval("pending", "edited")).toBe(true);
  });

  it("prevents changing terminal decisions", () => {
    expect(canTransitionApproval("approved", "rejected")).toBe(false);
    expect(() => assertApprovalTransition("rejected", "approved")).toThrow(/Invalid approval transition/);
  });
});
