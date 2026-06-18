import { EventEmitter } from "node:events";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import sensible from "@fastify/sensible";
import { PrismaClient } from "@prisma/client";
import Fastify, { type FastifyInstance } from "fastify";
import { config, isProduction } from "./config";
import "./types";
import { registerAgentRoutes } from "./routes/agents";
import { registerAgentToolRoutes } from "./routes/agent-tools";
import { registerApprovalRoutes } from "./routes/approvals";
import { registerArtifactRoutes } from "./routes/artifacts";
import { registerAuditRoutes } from "./routes/audit";
import { registerAuthRoutes } from "./routes/auth";
import { registerOrganizationRoutes } from "./routes/organizations";
import { registerPolicyRoutes } from "./routes/policies";
import { registerRealtimeRoutes } from "./routes/realtime";
import { registerSessionRoutes } from "./routes/sessions";
import { registerTaskRoutes } from "./routes/tasks";
import { registerWorkspaceRoutes } from "./routes/workspaces";

export async function buildServer(options: { prisma?: PrismaClient } = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? "info",
      redact: [
        "req.headers.authorization",
        "req.headers.cookie",
        "res.headers.set-cookie",
        "password",
        "token",
        "body.password",
        "body.token"
      ]
    }
  });

  app.decorate("prisma", options.prisma ?? new PrismaClient());
  app.decorate("events", new EventEmitter());

  const origins = config.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean);
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || origins.includes(origin)) return cb(null, true);
      cb(new Error("Origin not allowed"), false);
    },
    credentials: true
  });
  await app.register(cookie);
  await app.register(jwt, { secret: config.JWT_SECRET });
  await app.register(sensible);
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW,
    hook: "preHandler"
  });

  app.get("/health", async () => ({ ok: true, service: "agentdock-api", environment: config.NODE_ENV }));

  await registerAuthRoutes(app);
  await registerOrganizationRoutes(app);
  await registerWorkspaceRoutes(app);
  await registerAgentRoutes(app);
  await registerTaskRoutes(app);
  await registerApprovalRoutes(app);
  await registerArtifactRoutes(app);
  await registerPolicyRoutes(app);
  await registerAuditRoutes(app);
  await registerSessionRoutes(app);
  await registerRealtimeRoutes(app);
  await registerAgentToolRoutes(app);

  app.setErrorHandler((error, _request, reply) => {
    const isZodError = error.name === "ZodError";
    const statusCode = isZodError ? 400 : (error.statusCode ?? 500);
    const message = statusCode >= 500 && isProduction ? "Internal server error" : error.message;
    if (statusCode >= 500) app.log.error(error);
    reply.status(statusCode).send({ error: message, statusCode, issues: isZodError ? (error as any).issues : undefined });
  });

  app.addHook("onClose", async (instance) => {
    await instance.prisma.$disconnect();
  });

  return app;
}
