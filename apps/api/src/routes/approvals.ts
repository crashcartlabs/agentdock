import type { FastifyInstance } from "fastify";
import { ApprovalDecisionBodySchema, assertApprovalTransition } from "@agentdock/shared";
import { createAuditEvent } from "../lib/audit";
import { requireUser } from "../lib/auth";
import { assertWorkspaceRole } from "../lib/rbac";

async function loadApprovalForReview(app: FastifyInstance, userId: string, approvalRequestId: string) {
  const approval = await app.prisma.approvalRequest.findUniqueOrThrow({
    where: { id: approvalRequestId },
    include: { workspace: true, agent: true, task: true, decidedBy: { select: { id: true, email: true, name: true } } }
  });
  await assertWorkspaceRole(app, userId, approval.workspaceId, "review");
  return approval;
}

export async function registerApprovalRoutes(app: FastifyInstance) {
  app.get("/workspaces/:workspaceId/approvals", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const query = request.query as { status?: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    return app.prisma.approvalRequest.findMany({
      where: { workspaceId, ...(query.status ? { status: query.status as any } : {}) },
      include: { agent: true, task: true, decidedBy: { select: { id: true, email: true, name: true } } },
      orderBy: { requestedAt: "desc" }
    });
  });

  app.get("/approvals/:approvalRequestId", async (request) => {
    const user = await requireUser(app, request);
    const { approvalRequestId } = request.params as { approvalRequestId: string };
    const approval = await app.prisma.approvalRequest.findUniqueOrThrow({
      where: { id: approvalRequestId },
      include: { agent: true, task: true, agentSession: true, workspace: true, decidedBy: { select: { id: true, email: true, name: true } } }
    });
    await assertWorkspaceRole(app, user.id, approval.workspaceId, "view");
    const auditEvents = await app.prisma.auditEvent.findMany({
      where: { entityType: "approval_request", entityId: approval.id },
      orderBy: { createdAt: "asc" }
    });
    return { ...approval, auditEvents };
  });

  app.post("/approvals/:approvalRequestId/approve", async (request) => {
    const user = await requireUser(app, request);
    const { approvalRequestId } = request.params as { approvalRequestId: string };
    const body = ApprovalDecisionBodySchema.parse(request.body ?? {});
    const approval = await loadApprovalForReview(app, user.id, approvalRequestId);
    assertApprovalTransition(approval.status, "approved");
    const updated = await app.prisma.approvalRequest.update({
      where: { id: approval.id },
      data: { status: "approved", decidedAt: new Date(), decidedByUserId: user.id, decisionReason: body.reason }
    });
    await createAuditEvent(app, {
      workspaceId: approval.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "approval_decided",
      entityType: "approval_request",
      entityId: approval.id,
      metadataJson: { status: "approved", reason: body.reason },
      request
    });
    return updated;
  });

  app.post("/approvals/:approvalRequestId/reject", async (request) => {
    const user = await requireUser(app, request);
    const { approvalRequestId } = request.params as { approvalRequestId: string };
    const body = ApprovalDecisionBodySchema.parse(request.body ?? {});
    const approval = await loadApprovalForReview(app, user.id, approvalRequestId);
    assertApprovalTransition(approval.status, "rejected");
    const updated = await app.prisma.approvalRequest.update({
      where: { id: approval.id },
      data: { status: "rejected", decidedAt: new Date(), decidedByUserId: user.id, decisionReason: body.reason }
    });
    await createAuditEvent(app, {
      workspaceId: approval.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "approval_decided",
      entityType: "approval_request",
      entityId: approval.id,
      metadataJson: { status: "rejected", reason: body.reason },
      request
    });
    return updated;
  });

  app.post("/approvals/:approvalRequestId/edit", async (request) => {
    const user = await requireUser(app, request);
    const { approvalRequestId } = request.params as { approvalRequestId: string };
    const body = ApprovalDecisionBodySchema.parse(request.body ?? {});
    const approval = await loadApprovalForReview(app, user.id, approvalRequestId);
    assertApprovalTransition(approval.status, "edited");
    const updated = await app.prisma.approvalRequest.update({
      where: { id: approval.id },
      data: {
        status: "edited",
        decidedAt: new Date(),
        decidedByUserId: user.id,
        decisionReason: body.reason,
        proposedActionJson: (body.editedActionJson ?? approval.proposedActionJson) as any
      }
    });
    await createAuditEvent(app, {
      workspaceId: approval.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "approval_decided",
      entityType: "approval_request",
      entityId: approval.id,
      metadataJson: { status: "edited", reason: body.reason, editedActionJson: body.editedActionJson },
      request
    });
    return updated;
  });

  app.post("/approvals/:approvalRequestId/ask-plan", async (request) => {
    const user = await requireUser(app, request);
    const { approvalRequestId } = request.params as { approvalRequestId: string };
    const approval = await loadApprovalForReview(app, user.id, approvalRequestId);
    const body = ApprovalDecisionBodySchema.parse(request.body ?? {});
    if (approval.taskId) {
      await app.prisma.taskMessage.create({
        data: {
          taskId: approval.taskId,
          senderType: "system",
          body: body.reason || "A reviewer requested a safer plan before deciding."
        }
      });
    }
    await createAuditEvent(app, {
      workspaceId: approval.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "approval_plan_requested",
      entityType: "approval_request",
      entityId: approval.id,
      metadataJson: { reason: body.reason },
      request
    });
    return { ok: true };
  });

  app.post("/approvals/:approvalRequestId/escalate", async (request) => {
    const user = await requireUser(app, request);
    const { approvalRequestId } = request.params as { approvalRequestId: string };
    const approval = await loadApprovalForReview(app, user.id, approvalRequestId);
    const body = ApprovalDecisionBodySchema.parse(request.body ?? {});
    await createAuditEvent(app, {
      workspaceId: approval.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "approval_escalated",
      entityType: "approval_request",
      entityId: approval.id,
      metadataJson: { reason: body.reason, note: "Escalation integrations are stubbed for MVP." },
      request
    });
    return { ok: true, message: "Approval escalation recorded. Integration delivery is stubbed for MVP." };
  });
}
