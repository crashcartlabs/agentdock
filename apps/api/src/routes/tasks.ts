import type { FastifyInstance } from "fastify";
import { CreateTaskMessageSchema, CreateTaskSchema, UpdateTaskStatusSchema } from "@agentdock/shared";
import { createAuditEvent } from "../lib/audit";
import { requireUser } from "../lib/auth";
import { assertWorkspaceRole } from "../lib/rbac";

export async function registerTaskRoutes(app: FastifyInstance) {
  app.get("/workspaces/:workspaceId/tasks", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    await assertWorkspaceRole(app, user.id, workspaceId, "view");
    const query = request.query as { status?: string };
    return app.prisma.task.findMany({
      where: { workspaceId, ...(query.status ? { status: query.status as any } : {}) },
      include: { assigneeAgent: true, assigneeUser: { select: { id: true, email: true, name: true } }, approvals: true, artifacts: true },
      orderBy: [{ updatedAt: "desc" }]
    });
  });

  app.post("/workspaces/:workspaceId/tasks", async (request) => {
    const user = await requireUser(app, request);
    const { workspaceId } = request.params as { workspaceId: string };
    const body = CreateTaskSchema.parse(request.body);
    await assertWorkspaceRole(app, user.id, workspaceId, "operate");
    const task = await app.prisma.task.create({
      data: {
        workspaceId,
        agentSessionId: body.agentSessionId,
        title: body.title,
        body: body.body,
        status: "not_started",
        assigneeType: body.assigneeType,
        assigneeUserId: body.assigneeUserId,
        assigneeAgentId: body.assigneeAgentId,
        priority: body.priority,
        dueAt: body.dueAt ? new Date(body.dueAt) : null,
        artifacts: {
          create: body.artifacts.map((artifact) => ({
            workspace: { connect: { id: workspaceId } },
            type: artifact.type,
            title: artifact.title,
            contentText: artifact.contentText,
            metadataJson: artifact.metadataJson as any
          }))
        }
      },
      include: { artifacts: true }
    });
    await createAuditEvent(app, {
      workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "task_created",
      entityType: "task",
      entityId: task.id,
      metadataJson: { title: task.title, priority: task.priority },
      request
    });
    return task;
  });

  app.get("/tasks/:taskId", async (request) => {
    const user = await requireUser(app, request);
    const { taskId } = request.params as { taskId: string };
    const task = await app.prisma.task.findUniqueOrThrow({
      where: { id: taskId },
      include: {
        workspace: true,
        assigneeAgent: true,
        assigneeUser: { select: { id: true, email: true, name: true } },
        messages: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, email: true, name: true } }, agent: true } },
        artifacts: { orderBy: { createdAt: "desc" } },
        approvals: { orderBy: { requestedAt: "desc" } }
      }
    });
    await assertWorkspaceRole(app, user.id, task.workspaceId, "view");
    return task;
  });

  app.post("/tasks/:taskId/messages", async (request) => {
    const user = await requireUser(app, request);
    const { taskId } = request.params as { taskId: string };
    const body = CreateTaskMessageSchema.parse(request.body);
    const task = await app.prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    await assertWorkspaceRole(app, user.id, task.workspaceId, "operate");
    const message = await app.prisma.taskMessage.create({
      data: {
        taskId,
        senderType: "human",
        userId: user.id,
        body: body.body
      }
    });
    if (body.artifacts.length) {
      await app.prisma.artifact.createMany({
        data: body.artifacts.map((artifact) => ({
          workspaceId: task.workspaceId,
          taskId,
          type: artifact.type,
          title: artifact.title,
          contentText: artifact.contentText,
          metadataJson: artifact.metadataJson as any
        }))
      });
    }
    await createAuditEvent(app, {
      workspaceId: task.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "message_created",
      entityType: "task_message",
      entityId: message.id,
      metadataJson: { taskId },
      request
    });
    return message;
  });

  app.patch("/tasks/:taskId/status", async (request) => {
    const user = await requireUser(app, request);
    const { taskId } = request.params as { taskId: string };
    const body = UpdateTaskStatusSchema.parse({ ...(request.body as object), taskId });
    const current = await app.prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    await assertWorkspaceRole(app, user.id, current.workspaceId, "operate");
    const task = await app.prisma.task.update({ where: { id: taskId }, data: { status: body.status } });
    await createAuditEvent(app, {
      workspaceId: task.workspaceId,
      actorType: "human",
      actorUserId: user.id,
      eventType: "task_updated",
      entityType: "task",
      entityId: task.id,
      metadataJson: { previousStatus: current.status, status: task.status },
      request
    });
    return task;
  });
}
