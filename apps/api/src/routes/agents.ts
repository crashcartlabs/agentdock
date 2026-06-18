import type { FastifyInstance } from "fastify";
import { CreateAgentSchema, CreateAgentTokenSchema } from "@agentdock/shared";
import { createAuditEvent } from "../lib/audit";
import { DEFAULT_AGENT_SCOPES, issueAgentToken, requireUser } from "../lib/auth";
import { assertWorkspaceRole } from "../lib/rbac";

const safeTokenSelect = {
  id: true,
  agentId: true,
  scopes: true,
  expiresAt: true,
  revokedAt: true,
  createdAt: true
};

export async function registerAgentRoutes(app: FastifyInstance) {
  app.get("/workspaces/:workspaceId/agents", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    return app.prisma.agent.findMany({
      where: { workspaceId },
      include: { tokens: { select: safeTokenSelect, orderBy: { createdAt: "desc" } } },
      orderBy: { createdAt: "desc" }
    });
  });

  app.post("/workspaces/:workspaceId/agents", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const body = CreateAgentSchema.parse(request.body);
    await assertWorkspaceRole(app, user.id, workspaceId, "admin");
    const { token, tokenHash } = issueAgentToken();
    const agent = await app.prisma.agent.create({
      data: {
        workspaceId,
        name: body.name,
        type: body.type,
        status: "offline",
        tokens: {
          create: {
            tokenHash,
            scopes: body.scopes?.length ? body.scopes : DEFAULT_AGENT_SCOPES
          }
        }
      },
      include: { tokens: { select: safeTokenSelect } }
    });
    await createAuditEvent(app, {
      workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "agent.created",
      entityType: "agent",
      entityId: agent.id,
      metadataJson: { name: agent.name, type: agent.type, tokenCreated: true },
      request
    });
    return { agent, token };
  });

  app.post("/agents/:agentId/tokens", async (request) => {
    const user = await requireUser(app, request);
    const { agentId } = request.params as { agentId: string };
    const body = CreateAgentTokenSchema.parse(request.body ?? {});
    const agent = await app.prisma.agent.findUniqueOrThrow({ where: { id: agentId }, include: { workspace: true } });
    await assertWorkspaceRole(app, user.id, agent.workspaceId, "admin");
    const { token, tokenHash } = issueAgentToken();
    const agentToken = await app.prisma.agentToken.create({
      data: {
        agentId,
        tokenHash,
        scopes: body.scopes?.length ? body.scopes : DEFAULT_AGENT_SCOPES,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null
      },
      select: safeTokenSelect
    });
    await createAuditEvent(app, {
      organizationId: agent.workspace.organizationId,
      workspaceId: agent.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "agent_token.created",
      entityType: "agent_token",
      entityId: agentToken.id,
      metadataJson: { agentId: agent.id, scopes: agentToken.scopes, expiresAt: agentToken.expiresAt },
      request
    });
    return { token: agentToken, secret: token };
  });

  app.post("/agent-tokens/:tokenId/revoke", async (request) => {
    const user = await requireUser(app, request);
    const { tokenId } = request.params as { tokenId: string };
    const token = await app.prisma.agentToken.findUniqueOrThrow({
      where: { id: tokenId },
      include: { agent: { include: { workspace: true } } }
    });
    await assertWorkspaceRole(app, user.id, token.agent.workspaceId, "admin");
    const updated = await app.prisma.agentToken.update({
      where: { id: tokenId },
      data: { revokedAt: new Date() },
      select: safeTokenSelect
    });
    await createAuditEvent(app, {
      organizationId: token.agent.workspace.organizationId,
      workspaceId: token.agent.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "agent_token.revoked",
      entityType: "agent_token",
      entityId: tokenId,
      metadataJson: { agentId: token.agentId },
      request
    });
    return updated;
  });
}
