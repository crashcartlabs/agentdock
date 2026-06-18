import type { FastifyInstance } from "fastify";
import { requireUser } from "../lib/auth";
import { assertWorkspaceRole } from "../lib/rbac";
import type { WorkspaceRealtimeEvent } from "../types";

export async function registerRealtimeRoutes(app: FastifyInstance) {
  app.get("/workspaces/:workspaceId/events", async (request, reply) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const query = request.query as { since?: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");

    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });

    const send = (event: WorkspaceRealtimeEvent) => {
      reply.raw.write(`id: ${event.id}\n`);
      reply.raw.write(`event: ${event.type}\n`);
      reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    const lastId = request.headers["last-event-id"]?.toString() || query.since;
    let sinceDate: Date | undefined;
    if (lastId) {
      const existing = await app.prisma.auditEvent.findUnique({ where: { id: lastId } });
      sinceDate = existing?.createdAt ?? (Number.isNaN(Date.parse(lastId)) ? undefined : new Date(lastId));
    }
    const missed = await app.prisma.auditEvent.findMany({
      where: { workspaceId, ...(sinceDate ? { createdAt: { gt: sinceDate } } : {}) },
      orderBy: { createdAt: "asc" },
      take: 100
    });
    for (const event of missed) {
      send({
        id: event.id,
        type: event.eventType,
        workspaceId,
        createdAt: event.createdAt.toISOString(),
        payload: { entityType: event.entityType, entityId: event.entityId, metadataJson: event.metadataJson }
      });
    }

    const listener = (event: WorkspaceRealtimeEvent) => send(event);
    app.events.on(`workspace:${workspaceId}`, listener);
    const heartbeat = setInterval(() => reply.raw.write(": heartbeat\n\n"), 25_000);
    request.raw.on("close", () => {
      clearInterval(heartbeat);
      app.events.off(`workspace:${workspaceId}`, listener);
    });
  });
}
