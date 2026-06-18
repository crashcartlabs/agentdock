import type { FastifyInstance } from "fastify";
import { CreateOrganizationSchema } from "@agentdock/shared";
import { createAuditEvent } from "../lib/audit";
import { requireUser } from "../lib/auth";
import { assertOrganizationRole } from "../lib/rbac";

export async function registerOrganizationRoutes(app: FastifyInstance) {
  app.get("/organizations", async (request) => {
    const user = await requireUser(app, request);
    return app.prisma.organization.findMany({
      where: { memberships: { some: { userId: user.id } } },
      include: { memberships: { where: { userId: user.id } }, workspaces: true },
      orderBy: { createdAt: "asc" }
    });
  });

  app.post("/organizations", async (request) => {
    const user = await requireUser(app, request);
    const body = CreateOrganizationSchema.parse(request.body);
    const organization = await app.prisma.organization.create({
      data: {
        name: body.name,
        memberships: { create: { userId: user.id, role: "owner" } }
      }
    });
    await createAuditEvent(app, {
      organizationId: organization.id,
      actorType: "human",
      actorUserId: user.id,
      eventType: "organization.created",
      entityType: "organization",
      entityId: organization.id,
      metadataJson: { name: organization.name },
      request
    });
    return organization;
  });

  app.get("/organizations/:organizationId", async (request) => {
    const user = await requireUser(app, request);
    const { organizationId } = request.params as { organizationId: string };
    await assertOrganizationRole(app, user.id, organizationId, "view");
    return app.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      include: { memberships: { include: { user: { select: { id: true, email: true, name: true } } } }, workspaces: true }
    });
  });
}
