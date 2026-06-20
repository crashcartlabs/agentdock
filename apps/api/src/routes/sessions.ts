import type { FastifyInstance } from "fastify";
import { requireUser } from "../lib/auth";
import { assertWorkspaceRole } from "../lib/rbac";

export async function registerSessionRoutes(app: FastifyInstance) {
  app.get("/workspaces/:workspaceId/sessions", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    return app.prisma.agentSession.findMany({
      where: { workspaceId },
      include: { agent: true, tasks: true, approvals: true, artifacts: true },
      orderBy: { updatedAt: "desc" }
    });
  });
}
