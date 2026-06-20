import type { FastifyInstance } from "fastify";
import { LoginSchema, RegisterSchema } from "@agentdock/shared";
import { clearSessionCookie, publicUser, requireUser, setSessionCookie } from "../lib/auth";
import { hashPassword, verifyPassword } from "../lib/crypto";
import { createAuditEvent } from "../lib/audit";

export async function registerAuthRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (request, reply) => {
    const body = RegisterSchema.parse(request.body);
    const existing = await app.prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (existing) throw app.httpErrors.conflict("A user with this email already exists");
    const passwordHash = await hashPassword(body.password);

    const result = await app.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: body.email.toLowerCase(), name: body.name, passwordHash }
      });
      const organization = await tx.organization.create({ data: { name: body.organizationName ?? `${body.name}'s Organization` } });
      await tx.membership.create({ data: { userId: user.id, organizationId: organization.id, role: "owner" } });
      return { user, organization };
    });

    await setSessionCookie(app, reply, publicUser(result.user));
    await createAuditEvent(app, {
      organizationId: result.organization.id,
      actorType: "human",
      actorUserId: result.user.id,
      eventType: "auth.registered",
      entityType: "user",
      entityId: result.user.id,
      metadataJson: { email: result.user.email },
      request
    });
    return { user: publicUser(result.user), organization: result.organization };
  });

  app.post("/auth/login", async (request, reply) => {
    const body = LoginSchema.parse(request.body);
    const user = await app.prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!user?.passwordHash || !(await verifyPassword(body.password, user.passwordHash))) {
      throw app.httpErrors.unauthorized("Invalid email or password");
    }
    await setSessionCookie(app, reply, publicUser(user));
    return { user: publicUser(user) };
  });

  app.post("/auth/logout", async (_request, reply) => {
    clearSessionCookie(reply);
    return { ok: true };
  });

  app.get("/me", async (request) => {
    const user = await requireUser(app, request);
    const memberships = await app.prisma.membership.findMany({
      where: { userId: user.id },
      include: { organization: true },
      orderBy: { createdAt: "asc" }
    });
    return { user, memberships };
  });
}
