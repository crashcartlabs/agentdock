import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { config, isProduction } from "../config";
import { generateAgentToken, hashAgentToken } from "./crypto";
import type { AgentAuth, AuthUser } from "../types";

const SESSION_COOKIE = "agentdock_session";

export const DEFAULT_AGENT_SCOPES = [
  "workspace:read",
  "tasks:write",
  "approvals:write",
  "artifacts:write",
  "events:write"
];

export function publicUser(user: { id: string; email: string; name: string }): AuthUser {
  return { id: user.id, email: user.email, name: user.name };
}

export async function setSessionCookie(app: FastifyInstance, reply: FastifyReply, user: AuthUser) {
  const token = app.jwt.sign({ sub: user.id, email: user.email, name: user.name }, { expiresIn: "7d" });
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    domain: config.COOKIE_DOMAIN || undefined,
    maxAge: 60 * 60 * 24 * 7
  });
}

export function clearSessionCookie(reply: FastifyReply) {
  reply.clearCookie(SESSION_COOKIE, { path: "/", domain: config.COOKIE_DOMAIN || undefined });
}

export async function requireUser(app: FastifyInstance, request: FastifyRequest): Promise<AuthUser> {
  if (request.authUser) return request.authUser;
  const bearer = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const cookieToken = request.cookies?.[SESSION_COOKIE];
  const token = bearer ?? cookieToken;
  if (!token) throw app.httpErrors.unauthorized("Authentication required");

  try {
    const payload = app.jwt.verify<{ sub: string; email?: string; name?: string }>(token);
    const user = await app.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw app.httpErrors.unauthorized("Invalid session");
    request.authUser = publicUser(user);
    return request.authUser;
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode) throw error;
    throw app.httpErrors.unauthorized("Invalid session");
  }
}

export function issueAgentToken(): { token: string; tokenHash: string } {
  const token = generateAgentToken();
  return { token, tokenHash: hashAgentToken(token) };
}

function extractAgentBearer(request: FastifyRequest): string | undefined {
  const headerToken = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (headerToken) return headerToken;
  if (!config.ALLOW_QUERY_AGENT_TOKEN) return undefined;
  const query = request.query as Record<string, unknown> | undefined;
  const queryToken = query?.agent_token ?? query?.token;
  return typeof queryToken === "string" ? queryToken : undefined;
}

export async function requireAgent(app: FastifyInstance, request: FastifyRequest): Promise<AgentAuth> {
  if (request.agentAuth) return request.agentAuth;
  const token = extractAgentBearer(request);
  if (!token) throw app.httpErrors.unauthorized("Agent bearer token required");
  const tokenHash = hashAgentToken(token);
  const row = await app.prisma.agentToken.findUnique({
    where: { tokenHash },
    include: { agent: { include: { workspace: true } } }
  });
  if (!row || row.revokedAt || (row.expiresAt && row.expiresAt.getTime() < Date.now())) {
    throw app.httpErrors.unauthorized("Invalid or revoked agent token");
  }

  await app.prisma.agent.update({
    where: { id: row.agentId },
    data: { lastSeenAt: new Date(), status: "online" }
  });

  request.agentAuth = {
    tokenId: row.id,
    scopes: row.scopes,
    agent: {
      id: row.agent.id,
      workspaceId: row.agent.workspaceId,
      name: row.agent.name,
      type: row.agent.type
    },
    organizationId: row.agent.workspace.organizationId
  };
  return request.agentAuth;
}

export function assertAgentScope(app: FastifyInstance, auth: AgentAuth, scope: string): void {
  if (auth.scopes.includes("*") || auth.scopes.includes(scope)) return;
  throw app.httpErrors.forbidden(`Agent token is missing required scope: ${scope}`);
}
