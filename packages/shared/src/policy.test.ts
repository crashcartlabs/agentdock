import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY_RULES, evaluatePolicy } from "./policy";
import { RequestApprovalSchema } from "./schemas";

const base = {
  workspaceRiskProfile: "medium" as const,
  agent: { id: "agent_1", name: "Demo", type: "custom" }
};

describe("policy evaluator", () => {
  it("denies secret file access by default", () => {
    const decision = evaluatePolicy({
      ...base,
      actionType: "file_edit",
      filePaths: ["services/api/.env.production"],
      proposedActionJson: { filePaths: ["services/api/.env.production"] }
    });
    expect(decision.decision).toBe("deny");
    expect(decision.matchedRules.some((rule) => rule.id === "deny-secret-file-access")).toBe(true);
  });

  it("requires approval for dangerous shell commands", () => {
    const decision = evaluatePolicy({
      ...base,
      actionType: "shell_command",
      proposedActionJson: { command: "sudo rm -rf /tmp/demo" }
    });
    expect(decision.decision).toBe("require_approval");
    expect(decision.riskLevel).toBe("high");
  });

  it("requires reviewer role for large diffs", () => {
    const decision = evaluatePolicy({
      ...base,
      actionType: "file_edit",
      diffStats: { filesChanged: 21 },
      proposedActionJson: { filesChanged: 21 }
    }, [{ rules: DEFAULT_POLICY_RULES }]);
    expect(decision.decision).toBe("require_approval");
    expect(decision.requireReviewerRole).toBe(true);
  });
});

describe("zod validation", () => {
  it("validates approval requests and rejects invalid risk levels", () => {
    expect(
      RequestApprovalSchema.safeParse({
        title: "Deploy",
        summary: "Ship to production",
        riskLevel: "critical",
        actionType: "deployment",
        proposedActionJson: { command: "deploy production" }
      }).success
    ).toBe(true);

    expect(
      RequestApprovalSchema.safeParse({
        title: "Deploy",
        summary: "Ship",
        riskLevel: "catastrophic",
        actionType: "deployment",
        proposedActionJson: {}
      }).success
    ).toBe(false);
  });
});
