import type { FastifyInstance, FastifyRequest } from "fastify";
import { redactSecrets } from "@agentdock/shared";
import type { WorkspaceRealtimeEvent } from "../types";

export type AuditActor =
  | { actorType: "human"; actorUserId: string; actorAgentId?: never }
  | { actorType: "agent"; actorAgentId: string; actorUserId?: never }
  | { actorType: "system"; actorUserId?: never; actorAgentId?: never };

export type AuditInput = AuditActor & {
  organizationId?: string;
  workspaceId?: string | null;
  eventType: string;
  entityType: string;
  entityId: string;
  metadataJson?: Record<string, unknown>;
  request?: FastifyRequest;
};

export async function createAuditEvent(app: FastifyInstance, input: AuditInput) {
  let organizationId = input.organizationId;
  if (!organizationId && input.workspaceId) {
    const workspace = await app.prisma.workspace.findUnique({
      where: { id: input.workspaceId },
      select: { organizationId: true }
    });
    organizationId = workspace?.organizationId;
  }
  if (!organizationId) throw new Error("organizationId or workspaceId is required for audit events");

  const event = await app.prisma.auditEvent.create({
    data: {
      organizationId,
      workspaceId: input.workspaceId ?? null,
      actorType: input.actorType,
      actorUserId: "actorUserId" in input ? input.actorUserId ?? null : null,
      actorAgentId: "actorAgentId" in input ? input.actorAgentId ?? null : null,
      eventType: input.eventType,
      entityType: input.entityType,
      entityId: input.entityId,
      metadataJson: redactSecrets(input.metadataJson ?? {}) as any,
      ipAddress: input.request?.ip,
      userAgent: input.request?.headers["user-agent"]
    }
  });

  if (input.workspaceId) {
    emitWorkspaceEvent(app, input.workspaceId, input.eventType, {
      entityType: input.entityType,
      entityId: input.entityId,
      metadataJson: event.metadataJson
    }, event.id, event.createdAt);
  }
  return event;
}

export function emitWorkspaceEvent(
  app: FastifyInstance,
  workspaceId: string,
  type: string,
  payload: Record<string, unknown>,
  id = `${Date.now()}`,
  createdAt = new Date()
) {
  const event: WorkspaceRealtimeEvent = {
    id,
    type,
    workspaceId,
    createdAt: createdAt.toISOString(),
    payload
  };
  app.events.emit(`workspace:${workspaceId}`, event);
}
