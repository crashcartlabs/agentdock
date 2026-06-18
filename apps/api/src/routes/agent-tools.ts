import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  AddArtifactSchema,
  CreateTaskSchema,
  GetApprovalDecisionSchema,
  LogEventSchema,
  ReplyToTaskSchema,
  ReportProgressSchema,
  RequestApprovalSchema,
  UpdateTaskStatusSchema
} from "@agentdock/shared";
import { createAuditEvent } from "../lib/audit";
import { assertAgentScope, requireAgent } from "../lib/auth";
import { evaluateWorkspacePolicy } from "../lib/policy";
import type { AgentAuth } from "../types";

async function assertTaskInAgentWorkspace(app: FastifyInstance, auth: AgentAuth, taskId: string) {
  const task = await app.prisma.task.findUniqueOrThrow({ where: { id: taskId } });
  if (task.workspaceId !== auth.agent.workspaceId) throw app.httpErrors.forbidden("Task belongs to another workspace");
  return task;
}

async function assertSessionInAgentWorkspace(app: FastifyInstance, auth: AgentAuth, sessionId?: string | null) {
  if (!sessionId) return null;
  const session = await app.prisma.agentSession.findUniqueOrThrow({ where: { id: sessionId } });
  if (session.workspaceId !== auth.agent.workspaceId) throw app.httpErrors.forbidden("Session belongs to another workspace");
  return session;
}

async function createArtifacts(
  app: FastifyInstance,
  workspaceId: string,
  artifacts: Array<{ type: any; title: string; contentText?: string | null; metadataJson?: Record<string, unknown> }>,
  taskId?: string | null,
  agentSessionId?: string | null
) {
  if (!artifacts.length) return [];
  return app.prisma.$transaction(
    artifacts.map((artifact) =>
      app.prisma.artifact.create({
        data: {
          workspaceId,
          taskId,
          agentSessionId,
          type: artifact.type,
          title: artifact.title,
          contentText: artifact.contentText,
          metadataJson: (artifact.metadataJson ?? {}) as any
        }
      })
    )
  );
}

async function auditToolCall(app: FastifyInstance, request: FastifyRequest, auth: AgentAuth, toolName: string, metadataJson: Record<string, unknown> = {}) {
  return createAuditEvent(app, {
    organizationId: auth.organizationId,
    workspaceId: auth.agent.workspaceId,
    actorType: "agent",
    actorAgentId: auth.agent.id,
    eventType: `agent_tool.${toolName}`,
    entityType: "agent",
    entityId: auth.agent.id,
    metadataJson,
    request
  });
}

export async function registerAgentToolRoutes(app: FastifyInstance) {
  async function handleTool(toolName: string, request: FastifyRequest) {
    const auth = await requireAgent(app, request);
    const workspaceId = auth.agent.workspaceId;
    const body = (request.body ?? {}) as Record<string, unknown>;

    switch (toolName) {
      case "getWorkspaceContext": {
        assertAgentScope(app, auth, "workspace:read");
        const workspace = await app.prisma.workspace.findUniqueOrThrow({
          where: { id: workspaceId },
          include: {
            policies: { where: { enabled: true } },
            tasks: { where: { status: { in: ["not_started", "ongoing", "blocked", "waiting_for_human"] } }, take: 20 },
            approvals: { where: { status: "pending" }, take: 20 }
          }
        });
        await auditToolCall(app, request, auth, toolName);
        return { ok: true, workspace, agent: auth.agent };
      }

      case "createTask": {
        assertAgentScope(app, auth, "tasks:write");
        const parsed = CreateTaskSchema.parse(body);
        if (parsed.agentSessionId) await assertSessionInAgentWorkspace(app, auth, parsed.agentSessionId);
        const task = await app.prisma.task.create({
          data: {
            workspaceId,
            agentSessionId: parsed.agentSessionId,
            title: parsed.title,
            body: parsed.body,
            status: "not_started",
            assigneeType: parsed.assigneeType,
            assigneeUserId: parsed.assigneeUserId,
            assigneeAgentId: parsed.assigneeAgentId ?? auth.agent.id,
            priority: parsed.priority,
            dueAt: parsed.dueAt ? new Date(parsed.dueAt) : null,
            artifacts: {
              create: parsed.artifacts.map((artifact) => ({
                workspace: { connect: { id: workspaceId } },
                type: artifact.type,
                title: artifact.title,
                contentText: artifact.contentText,
                metadataJson: artifact.metadataJson as any
              }))
            }
          },
          include: { artifacts: true }
        });
        await createAuditEvent(app, {
          organizationId: auth.organizationId,
          workspaceId,
          actorType: "agent",
          actorAgentId: auth.agent.id,
          eventType: "task_created",
          entityType: "task",
          entityId: task.id,
          metadataJson: { title: task.title, priority: task.priority },
          request
        });
        return { ok: true, task };
      }

      case "updateTaskStatus": {
        assertAgentScope(app, auth, "tasks:write");
        const parsed = UpdateTaskStatusSchema.parse(body);
        const current = await assertTaskInAgentWorkspace(app, auth, parsed.taskId!);
        const task = await app.prisma.task.update({ where: { id: current.id }, data: { status: parsed.status } });
        await createAuditEvent(app, {
          organizationId: auth.organizationId,
          workspaceId,
          actorType: "agent",
          actorAgentId: auth.agent.id,
          eventType: "task_updated",
          entityType: "task",
          entityId: task.id,
          metadataJson: { previousStatus: current.status, status: task.status },
          request
        });
        return { ok: true, task };
      }

      case "replyToTask": {
        assertAgentScope(app, auth, "tasks:write");
        const parsed = ReplyToTaskSchema.parse(body);
        const task = await assertTaskInAgentWorkspace(app, auth, parsed.taskId!);
        const message = await app.prisma.taskMessage.create({
          data: { taskId: task.id, senderType: "agent", agentId: auth.agent.id, body: parsed.body }
        });
        const artifacts = await createArtifacts(app, workspaceId, parsed.artifacts, task.id);
        await createAuditEvent(app, {
          organizationId: auth.organizationId,
          workspaceId,
          actorType: "agent",
          actorAgentId: auth.agent.id,
          eventType: "message_created",
          entityType: "task_message",
          entityId: message.id,
          metadataJson: { taskId: task.id, artifactCount: artifacts.length },
          request
        });
        return { ok: true, message, artifacts };
      }

      case "requestApproval": {
        assertAgentScope(app, auth, "approvals:write");
        const parsed = RequestApprovalSchema.parse(body);
        if (parsed.taskId) await assertTaskInAgentWorkspace(app, auth, parsed.taskId);
        if (parsed.agentSessionId) await assertSessionInAgentWorkspace(app, auth, parsed.agentSessionId);
        const policyDecision = await evaluateWorkspacePolicy(app, workspaceId, {
          actionType: parsed.actionType,
          proposedActionJson: parsed.proposedActionJson,
          riskLevel: parsed.riskLevel,
          agent: auth.agent
        });

        if (policyDecision.decision === "deny") {
          await createAuditEvent(app, {
            organizationId: auth.organizationId,
            workspaceId,
            actorType: "agent",
            actorAgentId: auth.agent.id,
            eventType: "approval_denied",
            entityType: "agent_request",
            entityId: auth.agent.id,
            metadataJson: { title: parsed.title, policyDecision },
            request
          });
          return { ok: false, status: "denied", policyDecision };
        }

        if (policyDecision.decision === "allow") {
          await createAuditEvent(app, {
            organizationId: auth.organizationId,
            workspaceId,
            actorType: "agent",
            actorAgentId: auth.agent.id,
            eventType: "approval_auto_allowed",
            entityType: "agent_request",
            entityId: auth.agent.id,
            metadataJson: { title: parsed.title, policyDecision },
            request
          });
          return { ok: true, status: "approved", policyDecision };
        }

        const approval = await app.prisma.approvalRequest.create({
          data: {
            workspaceId,
            taskId: parsed.taskId,
            agentSessionId: parsed.agentSessionId,
            agentId: auth.agent.id,
            title: parsed.title,
            summary: parsed.summary,
            riskLevel: policyDecision.riskLevel,
            actionType: parsed.actionType,
            proposedActionJson: parsed.proposedActionJson as any,
            policyDecisionJson: policyDecision as any,
            status: "pending",
            expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : null
          }
        });
        if (parsed.taskId) {
          await app.prisma.task.update({ where: { id: parsed.taskId }, data: { status: "waiting_for_human" } });
        }
        if (parsed.agentSessionId) {
          await app.prisma.agentSession.update({ where: { id: parsed.agentSessionId }, data: { status: "waiting_for_human" } });
        }
        await createAuditEvent(app, {
          organizationId: auth.organizationId,
          workspaceId,
          actorType: "agent",
          actorAgentId: auth.agent.id,
          eventType: "approval_requested",
          entityType: "approval_request",
          entityId: approval.id,
          metadataJson: { title: approval.title, riskLevel: approval.riskLevel, policyDecision },
          request
        });
        return { ok: true, status: "pending", approvalRequest: approval, policyDecision };
      }

      case "getApprovalDecision": {
        assertAgentScope(app, auth, "approvals:write");
        const parsed = GetApprovalDecisionSchema.parse(body);
        const approval = await app.prisma.approvalRequest.findUniqueOrThrow({
          where: { id: parsed.approvalRequestId },
          include: { decidedBy: { select: { id: true, email: true, name: true } } }
        });
        if (approval.workspaceId !== workspaceId) throw app.httpErrors.forbidden("Approval belongs to another workspace");
        await auditToolCall(app, request, auth, toolName, { approvalRequestId: approval.id, status: approval.status });
        return {
          ok: true,
          decision: {
            id: approval.id,
            status: approval.status,
            decidedAt: approval.decidedAt,
            decidedBy: approval.decidedBy,
            reason: approval.decisionReason,
            proposedActionJson: approval.proposedActionJson,
            policyDecisionJson: approval.policyDecisionJson
          }
        };
      }

      case "reportProgress": {
        assertAgentScope(app, auth, "events:write");
        const parsed = ReportProgressSchema.parse(body);
        if (parsed.taskId) await assertTaskInAgentWorkspace(app, auth, parsed.taskId);
        if (parsed.agentSessionId) await assertSessionInAgentWorkspace(app, auth, parsed.agentSessionId);
        let message = null;
        if (parsed.taskId) {
          message = await app.prisma.taskMessage.create({
            data: { taskId: parsed.taskId, senderType: "agent", agentId: auth.agent.id, body: parsed.message }
          });
        }
        await createAuditEvent(app, {
          organizationId: auth.organizationId,
          workspaceId,
          actorType: "agent",
          actorAgentId: auth.agent.id,
          eventType: "agent_progress",
          entityType: parsed.taskId ? "task" : parsed.agentSessionId ? "agent_session" : "agent",
          entityId: parsed.taskId ?? parsed.agentSessionId ?? auth.agent.id,
          metadataJson: { message: parsed.message, percent: parsed.percent },
          request
        });
        return { ok: true, message };
      }

      case "addArtifact": {
        assertAgentScope(app, auth, "artifacts:write");
        const parsed = AddArtifactSchema.parse(body);
        if (parsed.taskId) await assertTaskInAgentWorkspace(app, auth, parsed.taskId);
        if (parsed.agentSessionId) await assertSessionInAgentWorkspace(app, auth, parsed.agentSessionId);
        const artifact = await app.prisma.artifact.create({
          data: {
            workspaceId,
            taskId: parsed.taskId,
            agentSessionId: parsed.agentSessionId,
            type: parsed.type,
            title: parsed.title,
            contentText: parsed.contentText,
            metadataJson: parsed.metadataJson as any
          }
        });
        await createAuditEvent(app, {
          organizationId: auth.organizationId,
          workspaceId,
          actorType: "agent",
          actorAgentId: auth.agent.id,
          eventType: "artifact_created",
          entityType: "artifact",
          entityId: artifact.id,
          metadataJson: { title: artifact.title, type: artifact.type, taskId: parsed.taskId },
          request
        });
        return { ok: true, artifact };
      }

      case "getNextTask": {
        assertAgentScope(app, auth, "tasks:write");
        const task = await app.prisma.task.findFirst({
          where: {
            workspaceId,
            status: { in: ["not_started", "ongoing", "blocked"] },
            OR: [{ assigneeAgentId: auth.agent.id }, { assigneeAgentId: null, assigneeType: "agent" }]
          },
          orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
          include: { messages: true, artifacts: true, approvals: true }
        });
        await auditToolCall(app, request, auth, toolName, { taskId: task?.id });
        return { ok: true, task };
      }

      case "logEvent": {
        assertAgentScope(app, auth, "events:write");
        const parsed = LogEventSchema.parse(body);
        const event = await createAuditEvent(app, {
          organizationId: auth.organizationId,
          workspaceId,
          actorType: "agent",
          actorAgentId: auth.agent.id,
          eventType: parsed.eventType,
          entityType: "agent",
          entityId: auth.agent.id,
          metadataJson: parsed.metadataJson,
          request
        });
        return { ok: true, auditEvent: event };
      }

      default:
        throw app.httpErrors.notFound(`Unknown agent tool: ${toolName}`);
    }
  }

  app.post("/agent/tools/:toolName", async (request) => {
    const { toolName } = request.params as { toolName: string };
    return handleTool(toolName, request);
  });

  app.post("/mcp/tools/:toolName", async (request) => {
    const { toolName } = request.params as { toolName: string };
    return handleTool(toolName, request);
  });
}
