import type { FastifyInstance } from "fastify";
import { CreatePolicySchema, PatchPolicySchema, PolicyTestSchema, evaluatePolicy } from "@agentdock/shared";
import { createAuditEvent } from "../lib/audit";
import { requireUser } from "../lib/auth";
import { assertWorkspaceRole } from "../lib/rbac";

export async function registerPolicyRoutes(app: FastifyInstance) {
  app.get("/workspaces/:workspaceId/policies", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    return app.prisma.policy.findMany({ where: { workspaceId }, orderBy: { createdAt: "asc" } });
  });

  app.post("/workspaces/:workspaceId/policies", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const body = CreatePolicySchema.parse(request.body);
    await assertWorkspaceRole(app, user.id, workspaceId, "admin");
    const policy = await app.prisma.policy.create({ data: { workspaceId, ...body } });
    await createAuditEvent(app, {
      workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "policy.created",
      entityType: "policy",
      entityId: policy.id,
      metadataJson: { name: policy.name, enabled: policy.enabled },
      request
    });
    return policy;
  });

  app.patch("/workspaces/:workspaceId/policies", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const body = PatchPolicySchema.parse(request.body);
    await assertWorkspaceRole(app, user.id, workspaceId, "admin");
    const existing = await app.prisma.policy.findFirstOrThrow({ where: { id: body.policyId, workspaceId } });
    const policy = await app.prisma.policy.update({
      where: { id: body.policyId },
      data: { name: body.name, enabled: body.enabled, rulesJson: body.rulesJson }
    });
    await createAuditEvent(app, {
      workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "policy.updated",
      entityType: "policy",
      entityId: policy.id,
      metadataJson: { previousName: existing.name, name: policy.name, enabled: policy.enabled },
      request
    });
    return policy;
  });

  app.post("/workspaces/:workspaceId/policies/test", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const body = PolicyTestSchema.parse(request.body);
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    const workspace = await app.prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      include: { policies: { where: { enabled: true } } }
    });
    const policies = workspace.policies.map((policy) => policy.rulesJson as any);
    return evaluatePolicy(
      {
        workspaceRiskProfile: workspace.riskProfile,
        actionType: body.actionType,
        proposedActionJson: body.proposedActionJson,
        riskLevel: body.riskLevel,
        filePaths: body.filePaths,
        command: body.command,
        diffStats: { filesChanged: body.filesChanged }
      },
      policies
    );
  });
}
