import { z } from "zod";

export const MembershipRoleSchema = z.enum(["owner", "admin", "reviewer", "operator", "viewer"]);
export const WorkspaceRiskProfileSchema = z.enum(["low", "medium", "high"]);
export const AgentTypeSchema = z.enum([
  "claude_code",
  "codex",
  "gemini",
  "openhands",
  "langgraph",
  "openai_agents_sdk",
  "custom"
]);
export const AgentStatusSchema = z.enum(["offline", "online", "busy", "blocked", "error"]);
export const SessionStatusSchema = z.enum([
  "starting",
  "running",
  "waiting_for_human",
  "completed",
  "failed",
  "cancelled"
]);
export const TaskStatusSchema = z.enum([
  "not_started",
  "ongoing",
  "blocked",
  "waiting_for_human",
  "completed",
  "rejected",
  "cancelled"
]);
export const AssigneeTypeSchema = z.enum(["human", "agent"]);
export const MessageSenderTypeSchema = z.enum(["human", "agent", "system"]);
export const ApprovalRiskLevelSchema = z.enum(["low", "medium", "high", "critical"]);
export const ApprovalActionTypeSchema = z.enum([
  "shell_command",
  "file_edit",
  "git_operation",
  "deployment",
  "database_change",
  "network_request",
  "mcp_tool_call",
  "custom"
]);
export const ApprovalStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "edited",
  "expired",
  "cancelled"
]);
export const ArtifactTypeSchema = z.enum([
  "plan",
  "diff",
  "log",
  "screenshot",
  "test_result",
  "document",
  "code_snippet",
  "migration",
  "other"
]);
export const AuditActorTypeSchema = z.enum(["human", "agent", "system"]);
export const IntegrationTypeSchema = z.enum([
  "slack",
  "discord",
  "github",
  "linear",
  "jira",
  "webhook",
  "email"
]);

export const JsonRecordSchema = z.record(z.unknown());

export const RegisterSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(120),
  password: z.string().min(8).max(256),
  organizationName: z.string().min(1).max(120).optional()
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(256)
});

export const CreateOrganizationSchema = z.object({
  name: z.string().min(1).max(120)
});

export const CreateWorkspaceSchema = z.object({
  organizationId: z.string().min(1),
  name: z.string().min(1).max(120),
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().max(2000).optional().nullable(),
  riskProfile: WorkspaceRiskProfileSchema.default("medium")
});

export const UpdateWorkspaceSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  description: z.string().max(2000).optional().nullable(),
  riskProfile: WorkspaceRiskProfileSchema.optional()
});

export const CreateAgentSchema = z.object({
  name: z.string().min(1).max(120),
  type: AgentTypeSchema.default("custom"),
  scopes: z.array(z.string().min(1)).optional()
});

export const CreateAgentTokenSchema = z.object({
  scopes: z.array(z.string().min(1)).optional(),
  expiresAt: z.string().datetime().optional().nullable()
});

export const ArtifactInputSchema = z.object({
  type: ArtifactTypeSchema,
  title: z.string().min(1).max(200),
  contentText: z.string().max(500_000).optional().nullable(),
  metadataJson: JsonRecordSchema.optional().default({})
});

export const CreateTaskSchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().max(20_000).default(""),
  agentSessionId: z.string().optional().nullable(),
  assigneeType: AssigneeTypeSchema.default("agent"),
  assigneeUserId: z.string().optional().nullable(),
  assigneeAgentId: z.string().optional().nullable(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  dueAt: z.string().datetime().optional().nullable(),
  artifacts: z.array(ArtifactInputSchema).optional().default([])
});

export const UpdateTaskStatusSchema = z.object({
  taskId: z.string().min(1).optional(),
  status: TaskStatusSchema
});

export const ReplyToTaskSchema = z.object({
  taskId: z.string().min(1).optional(),
  body: z.string().min(1).max(20_000),
  artifacts: z.array(ArtifactInputSchema).optional().default([])
});

export const CreateTaskMessageSchema = z.object({
  body: z.string().min(1).max(20_000),
  artifacts: z.array(ArtifactInputSchema).optional().default([])
});

export const RequestApprovalSchema = z.object({
  taskId: z.string().optional().nullable(),
  agentSessionId: z.string().optional().nullable(),
  title: z.string().min(1).max(200),
  summary: z.string().min(1).max(20_000),
  riskLevel: ApprovalRiskLevelSchema.default("medium"),
  actionType: ApprovalActionTypeSchema,
  proposedActionJson: JsonRecordSchema,
  expiresAt: z.string().datetime().optional().nullable()
});

export const ApprovalDecisionBodySchema = z.object({
  reason: z.string().max(4000).optional().default(""),
  editedActionJson: JsonRecordSchema.optional()
});

export const GetApprovalDecisionSchema = z.object({
  approvalRequestId: z.string().min(1)
});

export const ReportProgressSchema = z.object({
  agentSessionId: z.string().optional().nullable(),
  taskId: z.string().optional().nullable(),
  message: z.string().min(1).max(20_000),
  percent: z.number().min(0).max(100).optional()
});

export const AddArtifactSchema = z.object({
  taskId: z.string().optional().nullable(),
  agentSessionId: z.string().optional().nullable(),
  type: ArtifactTypeSchema,
  title: z.string().min(1).max(200),
  contentText: z.string().max(500_000).optional().nullable(),
  metadataJson: JsonRecordSchema.optional().default({})
});

export const LogEventSchema = z.object({
  eventType: z.string().min(1).max(120),
  metadataJson: JsonRecordSchema.optional().default({})
});

export const PolicyRuleSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  commandRegex: z.string().optional(),
  pathRegex: z.string().optional(),
  actionType: ApprovalActionTypeSchema.optional(),
  filesChangedGt: z.number().int().nonnegative().optional(),
  riskLevelAtLeast: ApprovalRiskLevelSchema.optional(),
  requireReviewerRole: z.boolean().optional(),
  deny: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  riskLevel: ApprovalRiskLevelSchema.optional()
});

export const PolicyRulesSchema = z.object({
  rules: z.array(PolicyRuleSchema).default([])
});

export const CreatePolicySchema = z.object({
  name: z.string().min(1).max(120),
  enabled: z.boolean().default(true),
  rulesJson: PolicyRulesSchema
});

export const PatchPolicySchema = z.object({
  policyId: z.string().min(1),
  name: z.string().min(1).max(120).optional(),
  enabled: z.boolean().optional(),
  rulesJson: PolicyRulesSchema.optional()
});

export const PolicyTestSchema = z.object({
  actionType: ApprovalActionTypeSchema,
  proposedActionJson: JsonRecordSchema,
  riskLevel: ApprovalRiskLevelSchema.default("medium"),
  filePaths: z.array(z.string()).optional(),
  command: z.string().optional(),
  filesChanged: z.number().int().nonnegative().optional()
});

export type MembershipRole = z.infer<typeof MembershipRoleSchema>;
export type WorkspaceRiskProfile = z.infer<typeof WorkspaceRiskProfileSchema>;
export type AgentType = z.infer<typeof AgentTypeSchema>;
export type AgentStatus = z.infer<typeof AgentStatusSchema>;
export type TaskStatus = z.infer<typeof TaskStatusSchema>;
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;
export type ApprovalRiskLevel = z.infer<typeof ApprovalRiskLevelSchema>;
export type ApprovalActionType = z.infer<typeof ApprovalActionTypeSchema>;
export type ArtifactType = z.infer<typeof ArtifactTypeSchema>;
export type PolicyRule = z.infer<typeof PolicyRuleSchema>;
export type PolicyRules = z.infer<typeof PolicyRulesSchema>;
