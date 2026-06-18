import type { FastifyInstance } from "fastify";
import { AddArtifactSchema } from "@agentdock/shared";
import { createAuditEvent } from "../lib/audit";
import { requireUser } from "../lib/auth";
import { assertWorkspaceRole } from "../lib/rbac";

export async function registerArtifactRoutes(app: FastifyInstance) {
  app.get("/workspaces/:workspaceId/artifacts", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    return app.prisma.artifact.findMany({
      where: { workspaceId },
      include: { task: true, agentSession: true },
      orderBy: { createdAt: "desc" }
    });
  });

  app.post("/workspaces/:workspaceId/artifacts", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const body = AddArtifactSchema.parse(request.body);
    await assertWorkspaceRole(app, user.id, workspaceId, "operate");
    const artifact = await app.prisma.artifact.create({
      data: {
        workspaceId,
        taskId: body.taskId,
        agentSessionId: body.agentSessionId,
        type: body.type,
        title: body.title,
        contentText: body.contentText,
        metadataJson: body.metadataJson as any
      }
    });
    await createAuditEvent(app, {
      workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "artifact_created",
      entityType: "artifact",
      entityId: artifact.id,
      metadataJson: { title: artifact.title, type: artifact.type },
      request
    });
    return artifact;
  });
}
