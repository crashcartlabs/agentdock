import type { FastifyInstance } from "fastify";
import { requireUser } from "../lib/auth";
import { assertWorkspaceRole } from "../lib/rbac";

export async function registerAuditRoutes(app: FastifyInstance) {
  app.get("/workspaces/:workspaceId/audit-events", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const query = request.query as { actorType?: string; eventType?: string; entityType?: string; since?: string; until?: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    return app.prisma.auditEvent.findMany({
      where: {
        workspaceId,
        ...(query.actorType ? { actorType: query.actorType as any } : {}),
        ...(query.eventType ? { eventType: { contains: query.eventType } } : {}),
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(query.since || query.until
          ? { createdAt: { ...(query.since ? { gte: new Date(query.since) } : {}), ...(query.until ? { lte: new Date(query.until) } : {}) } }
          : {})
      },
      orderBy: { createdAt: "desc" },
      take: 200
    });
  });
}
