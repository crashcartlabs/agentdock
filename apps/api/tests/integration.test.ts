import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

const runDb = process.env.RUN_DB_TESTS === "true";
const describeDb = runDb ? describe : describe.skip;

describeDb("AgentDock API integration", () => {
  const prisma = new PrismaClient();
  let app: Awaited<ReturnType<typeof buildServer>>;
  let cookie = "";
  let workspaceId = "";
  let agentToken = "";
  let tokenId = "";

  beforeAll(async () => {
    app = await buildServer({ prisma });
    await prisma.auditEvent.deleteMany();
    await prisma.agentToken.deleteMany();
    await prisma.approvalRequest.deleteMany();
    await prisma.taskMessage.deleteMany();
    await prisma.artifact.deleteMany();
    await prisma.task.deleteMany();
    await prisma.agent.deleteMany();
    await prisma.policy.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.organization.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates workspace -> agent -> task -> approval -> approve -> decision", async () => {
    const register = await app.inject({ method: "POST", url: "/auth/register", payload: { email: "int@example.com", name: "Integration", password: "password123!", organizationName: "Integration Org" } });
    expect(register.statusCode).toBe(200);
    cookie = register.headers["set-cookie"]?.toString().split(";")[0] ?? "";
    const me = await app.inject({ method: "GET", url: "/me", headers: { cookie } });
    const organizationId = me.json().memberships[0].organization.id;

    const workspace = await app.inject({ method: "POST", url: "/workspaces", headers: { cookie }, payload: { organizationId, name: "Integration Workspace", slug: "integration", riskProfile: "medium" } });
    expect(workspace.statusCode).toBe(200);
    workspaceId = workspace.json().id;

    const agent = await app.inject({ method: "POST", url: `/workspaces/${workspaceId}/agents`, headers: { cookie }, payload: { name: "Integration Agent", type: "custom" } });
    expect(agent.statusCode).toBe(200);
    agentToken = agent.json().token;
    tokenId = agent.json().agent.tokens[0].id;

    const task = await app.inject({ method: "POST", url: "/agent/tools/createTask", headers: { authorization: `Bearer ${agentToken}` }, payload: { title: "Do work", body: "hello", priority: "high" } });
    expect(task.statusCode).toBe(200);
    const taskId = task.json().task.id;

    const approval = await app.inject({ method: "POST", url: "/agent/tools/requestApproval", headers: { authorization: `Bearer ${agentToken}` }, payload: { taskId, title: "Danger", summary: "Need sudo", riskLevel: "high", actionType: "shell_command", proposedActionJson: { command: "sudo rm -rf /tmp/demo" } } });
    expect(approval.statusCode).toBe(200);
    expect(approval.json().status).toBe("pending");
    const approvalRequestId = approval.json().approvalRequest.id;

    const approve = await app.inject({ method: "POST", url: `/approvals/${approvalRequestId}/approve`, headers: { cookie }, payload: { reason: "Looks safe in demo" } });
    expect(approve.statusCode).toBe(200);

    const decision = await app.inject({ method: "POST", url: "/agent/tools/getApprovalDecision", headers: { authorization: `Bearer ${agentToken}` }, payload: { approvalRequestId } });
    expect(decision.statusCode).toBe(200);
    expect(decision.json().decision.status).toBe("approved");
  });

  it("supports rejection and denied policy rules", async () => {
    const denied = await app.inject({ method: "POST", url: "/agent/tools/requestApproval", headers: { authorization: `Bearer ${agentToken}` }, payload: { title: "Read env", summary: "Should be denied", riskLevel: "critical", actionType: "file_edit", proposedActionJson: { filePaths: [".env"] } } });
    expect(denied.statusCode).toBe(200);
    expect(denied.json().status).toBe("denied");

    const pending = await app.inject({ method: "POST", url: "/agent/tools/requestApproval", headers: { authorization: `Bearer ${agentToken}` }, payload: { title: "Terraform", summary: "Needs rejection", riskLevel: "critical", actionType: "shell_command", proposedActionJson: { command: "terraform destroy" } } });
    const approvalRequestId = pending.json().approvalRequest.id;
    const reject = await app.inject({ method: "POST", url: `/approvals/${approvalRequestId}/reject`, headers: { cookie }, payload: { reason: "No" } });
    expect(reject.statusCode).toBe(200);
    const decision = await app.inject({ method: "POST", url: "/agent/tools/getApprovalDecision", headers: { authorization: `Bearer ${agentToken}` }, payload: { approvalRequestId } });
    expect(decision.json().decision.status).toBe("rejected");
  });

  it("blocks revoked agent tokens", async () => {
    const revoke = await app.inject({ method: "POST", url: `/agent-tokens/${tokenId}/revoke`, headers: { cookie } });
    expect(revoke.statusCode).toBe(200);
    const denied = await app.inject({ method: "POST", url: "/agent/tools/getWorkspaceContext", headers: { authorization: `Bearer ${agentToken}` }, payload: {} });
    expect(denied.statusCode).toBe(401);
  });
});
