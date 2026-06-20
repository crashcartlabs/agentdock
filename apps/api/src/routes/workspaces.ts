import type { FastifyInstance } from "fastify";
import { CreateWorkspaceSchema, DEFAULT_POLICY_RULES, UpdateWorkspaceSchema } from "@agentdock/shared";
import { createAuditEvent } from "../lib/audit";
import { requireUser } from "../lib/auth";
import { assertOrganizationRole, assertWorkspaceRole } from "../lib/rbac";

export async function registerWorkspaceRoutes(app: FastifyInstance) {
  app.get("/workspaces", async (request) => {
    const user = await requireUser(app, request);
    return app.prisma.workspace.findMany({
      where: { organization: { memberships: { some: { userId: user.id } } } },
      include: {
        organization: true,
        agents: true,
        approvals: { where: { status: "pending" } },
        tasks: { where: { status: { in: ["not_started", "ongoing", "blocked", "waiting_for_human"] } } }
      },
      orderBy: { updatedAt: "desc" }
    });
  });

  app.post("/workspaces", async (request) => {
    const user = await requireUser(app, request);
    const body = CreateWorkspaceSchema.parse(request.body);
    await assertOrganizationRole(app, user.id, body.organizationId, "admin");
    const workspace = await app.prisma.workspace.create({
      data: {
        organizationId: body.organizationId,
        name: body.name,
        slug: body.slug,
        description: body.description,
        riskProfile: body.riskProfile,
        policies: { create: { name: "Default safety policy", enabled: true, rulesJson: { rules: DEFAULT_POLICY_RULES } } }
      },
      include: { policies: true }
    });
    await createAuditEvent(app, {
      organizationId: body.organizationId,
      workspaceId: workspace.id,
      actorType: "human",
      actorUserId: user.id,
      eventType: "workspace.created",
      entityType: "workspace",
      entityId: workspace.id,
      metadataJson: { name: workspace.name, slug: workspace.slug },
      request
    });
    return workspace;
  });

  app.get("/workspaces/:workspaceId", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    return app.prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      include: {
        organization: true,
        agents: true,
        policies: true,
        approvals: { where: { status: "pending" } },
        tasks: { orderBy: { updatedAt: "desc" }, take: 20 },
        artifacts: { orderBy: { createdAt: "desc" }, take: 10 }
      }
    });
  });

  app.patch("/workspaces/:workspaceId", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const body = UpdateWorkspaceSchema.parse(request.body);
    await assertWorkspaceRole(app, user.id, workspaceId, "admin");
    const workspace = await app.prisma.workspace.update({ where: { id: workspaceId }, data: body });
    await createAuditEvent(app, {
      workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "workspace.updated",
      entityType: "workspace",
      entityId: workspace.id,
      metadataJson: body,
      request
    });
    return workspace;
  });
}
