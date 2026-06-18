import type { ApprovalActionType, ApprovalRiskLevel, PolicyRule, PolicyRules, WorkspaceRiskProfile } from "./schemas";

const riskOrder: Record<ApprovalRiskLevel, number> = { low: 1, medium: 2, high: 3, critical: 4 };

export type PolicyDecision = "allow" | "require_approval" | "deny";

export type PolicyInput = {
  actionType: ApprovalActionType;
  proposedActionJson?: Record<string, unknown>;
  workspaceRiskProfile: WorkspaceRiskProfile;
  agent?: { id: string; name: string; type: string };
  filePaths?: string[];
  command?: string;
  diffStats?: { filesChanged?: number; additions?: number; deletions?: number };
  riskLevel?: ApprovalRiskLevel;
};

export type PolicyEvaluation = {
  decision: PolicyDecision;
  riskLevel: ApprovalRiskLevel;
  reasons: string[];
  matchedRules: Array<Pick<PolicyRule, "id" | "description"> & { decision: PolicyDecision }>;
  requireReviewerRole: boolean;
};

export const DEFAULT_POLICY_RULES: PolicyRule[] = [
  {
    id: "deny-secret-file-access",
    description: "Deny access to .env files, private keys, and secrets directories.",
    pathRegex: "(^|/)(\\.env(\\..*)?|secrets/|id_rsa$|.*private.*key.*)$",
    deny: true,
    riskLevel: "critical"
  },
  {
    id: "approval-dangerous-shell",
    description: "Require approval for rm -rf, sudo, chmod -R, or chown -R commands.",
    actionType: "shell_command",
    commandRegex: "\\b(rm\\s+-rf|sudo|chmod\\s+-R|chown\\s+-R)\\b",
    requireApproval: true,
    riskLevel: "high"
  },
  {
    id: "approval-terraform-apply-destroy",
    description: "Require approval for terraform apply or destroy.",
    commandRegex: "\\bterraform\\s+(apply|destroy)\\b",
    requireApproval: true,
    riskLevel: "critical"
  },
  {
    id: "approval-kubectl-prod-mutations",
    description: "Require approval for kubectl delete/apply in production namespaces.",
    commandRegex: "\\bkubectl\\s+(delete|apply)\\b.*(prod|production)",
    requireApproval: true,
    riskLevel: "critical"
  },
  {
    id: "approval-unsafe-database-change",
    description: "Require approval for DROP/TRUNCATE or DELETE statements without a WHERE clause.",
    actionType: "database_change",
    commandRegex: "\\b(DROP|TRUNCATE)\\b|\\bDELETE\\s+FROM\\b(?![\\s\\S]*\\bWHERE\\b)",
    requireApproval: true,
    riskLevel: "critical"
  },
  {
    id: "approval-production-deploy",
    description: "Require approval for production deployment keywords.",
    actionType: "deployment",
    commandRegex: "\\b(prod|production|release|deploy)\\b",
    requireApproval: true,
    riskLevel: "high"
  },
  {
    id: "approval-github-merge-release-tag",
    description: "Require approval for GitHub merge, release, or tag operations.",
    actionType: "git_operation",
    commandRegex: "\\b(merge|release|tag|gh\\s+pr\\s+merge|gh\\s+release)\\b",
    requireApproval: true,
    riskLevel: "high"
  },
  {
    id: "approval-large-diff",
    description: "Require review for diffs changing more than 20 files.",
    filesChangedGt: 20,
    requireApproval: true,
    requireReviewerRole: true,
    riskLevel: "medium"
  }
];

export function riskAtLeast(actual: ApprovalRiskLevel, minimum: ApprovalRiskLevel): boolean {
  return riskOrder[actual] >= riskOrder[minimum];
}

export function maxRisk(a: ApprovalRiskLevel, b: ApprovalRiskLevel): ApprovalRiskLevel {
  return riskOrder[a] >= riskOrder[b] ? a : b;
}

export function extractPolicyFacts(input: PolicyInput): Required<Pick<PolicyInput, "filePaths">> & {
  command: string;
  filesChanged: number;
} {
  const proposed = input.proposedActionJson ?? {};
  const commandCandidates = [
    input.command,
    proposed.command,
    proposed.shellCommand,
    proposed.sql,
    proposed.query,
    proposed.toolCall,
    proposed.action
  ].filter((value): value is string => typeof value === "string");

  const pathsFromJson = [proposed.filePaths, proposed.paths, proposed.files, proposed.affectedFiles]
    .flatMap((value) => (Array.isArray(value) ? value : []))
    .filter((value): value is string => typeof value === "string");

  const filesChangedValue =
    typeof input.diffStats?.filesChanged === "number"
      ? input.diffStats.filesChanged
      : typeof proposed.filesChanged === "number"
        ? proposed.filesChanged
        : typeof (proposed.diffStats as { filesChanged?: unknown } | undefined)?.filesChanged === "number"
          ? ((proposed.diffStats as { filesChanged: number }).filesChanged)
          : 0;

  return {
    filePaths: [...(input.filePaths ?? []), ...pathsFromJson],
    command: commandCandidates.join("\n"),
    filesChanged: filesChangedValue
  };
}

function regexMatches(pattern: string | undefined, value: string): boolean {
  if (!pattern) return true;
  try {
    return new RegExp(pattern, "i").test(value);
  } catch {
    return false;
  }
}

function ruleMatches(rule: PolicyRule, input: PolicyInput): boolean {
  const facts = extractPolicyFacts(input);
  const risk = input.riskLevel ?? "medium";

  if (rule.actionType && rule.actionType !== input.actionType) return false;
  if (rule.commandRegex && !regexMatches(rule.commandRegex, facts.command)) return false;
  if (rule.pathRegex && !facts.filePaths.some((path) => regexMatches(rule.pathRegex, path))) return false;
  if (typeof rule.filesChangedGt === "number" && !(facts.filesChanged > rule.filesChangedGt)) return false;
  if (rule.riskLevelAtLeast && !riskAtLeast(risk, rule.riskLevelAtLeast)) return false;
  return true;
}

export function evaluatePolicy(input: PolicyInput, policies: PolicyRules[] = [{ rules: DEFAULT_POLICY_RULES }]): PolicyEvaluation {
  const rules = policies.flatMap((policy) => policy.rules);
  const startingRisk: ApprovalRiskLevel =
    input.riskLevel ?? (input.workspaceRiskProfile === "high" ? "medium" : "low");
  let decision: PolicyDecision = "allow";
  let riskLevel = startingRisk;
  let requireReviewerRole = false;
  const reasons: string[] = [];
  const matchedRules: PolicyEvaluation["matchedRules"] = [];

  for (const rule of rules) {
    if (!ruleMatches(rule, input)) continue;
    const ruleDecision: PolicyDecision = rule.deny
      ? "deny"
      : rule.requireApproval || rule.requireReviewerRole
        ? "require_approval"
        : "allow";
    riskLevel = maxRisk(riskLevel, rule.riskLevel ?? startingRisk);
    if (rule.requireReviewerRole) requireReviewerRole = true;
    reasons.push(rule.description);
    matchedRules.push({ id: rule.id, description: rule.description, decision: ruleDecision });
    if (ruleDecision === "deny") decision = "deny";
    if (ruleDecision === "require_approval" && decision !== "deny") decision = "require_approval";
  }

  return { decision, riskLevel, reasons, matchedRules, requireReviewerRole };
}
