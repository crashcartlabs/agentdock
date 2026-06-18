import type { EventEmitter } from "node:events";
import type { PrismaClient } from "@prisma/client";
import type { FastifyRequest } from "fastify";

export type AuthUser = { id: string; email: string; name: string };
export type AgentAuth = {
  tokenId: string;
  scopes: string[];
  agent: { id: string; workspaceId: string; name: string; type: string };
  organizationId: string;
};

export type WorkspaceRealtimeEvent = {
  id: string;
  type: string;
  workspaceId: string;
  createdAt: string;
  payload: Record<string, unknown>;
};

declare module "fastify" {
  interface FastifyInstance {
    prisma: PrismaClient;
    events: EventEmitter;
  }
  interface FastifyRequest {
    authUser?: AuthUser;
    agentAuth?: AgentAuth;
  }
}

export type RequestWithAuth = FastifyRequest & { user: AuthUser };
