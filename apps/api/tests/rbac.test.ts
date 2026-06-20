import { describe, expect, it } from "vitest";
import { canReviewApproval, hasMinimumRole } from "../src/lib/rbac";

describe("RBAC checks", () => {
  it("allows higher roles to perform lower actions", () => {
    expect(hasMinimumRole("owner", "admin")).toBe(true);
    expect(hasMinimumRole("admin", "operate")).toBe(true);
    expect(hasMinimumRole("operator", "review")).toBe(false);
    expect(hasMinimumRole("viewer", "operate")).toBe(false);
  });

  it("limits approval decisions to reviewers and above", () => {
    expect(canReviewApproval("reviewer")).toBe(true);
    expect(canReviewApproval("admin")).toBe(true);
    expect(canReviewApproval("owner")).toBe(true);
    expect(canReviewApproval("operator")).toBe(false);
  });
});
