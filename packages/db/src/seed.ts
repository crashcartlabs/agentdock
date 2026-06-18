import { createHmac, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { DEFAULT_POLICY_RULES } from "@agentdock/shared";

const prisma = new PrismaClient();

function tokenHash(token: string): string {
  const pepper = process.env.AGENT_TOKEN_PEPPER ?? "change-me-agent-token-pepper";
  return createHmac("sha256", pepper).update(token).digest("hex");
}

async function main() {
  const passwordHash = await bcrypt.hash("password123!", 12);
  const user = await prisma.user.upsert({
    where: { email: "demo@agentdock.local" },
    update: { name: "Demo Reviewer", passwordHash },
    create: {
      email: "demo@agentdock.local",
      name: "Demo Reviewer",
      passwordHash
    }
  });

  const organization = await prisma.organization.upsert({
    where: { id: "demo-org" },
    update: { name: "Demo Organization" },
    create: { id: "demo-org", name: "Demo Organization" }
  });

  await prisma.membership.upsert({
    where: { userId_organizationId: { userId: user.id, organizationId: organization.id } },
    update: { role: "owner" },
    create: { userId: user.id, organizationId: organization.id, role: "owner" }
  });

  const workspace = await prisma.workspace.upsert({
    where: { organizationId_slug: { organizationId: organization.id, slug: "demo-workspace" } },
    update: {
      name: "Demo Workspace",
      description: "Seeded workspace with a pending approval and completed task.",
      riskProfile: "medium"
    },
    create: {
      organizationId: organization.id,
      name: "Demo Workspace",
      slug: "demo-workspace",
      description: "Seeded workspace with a pending approval and completed task.",
      riskProfile: "medium"
    }
  });

  await prisma.policy.deleteMany({ where: { workspaceId: workspace.id, name: "Default safety policy" } });
  await prisma.policy.create({
    data: {
      workspaceId: workspace.id,
      name: "Default safety policy",
      enabled: true,
      rulesJson: { rules: DEFAULT_POLICY_RULES }
    }
  });

  const agent = await prisma.agent.upsert({
    where: { id: "demo-agent" },
    update: { workspaceId: workspace.id, name: "Demo Mock Agent", type: "custom", status: "online", lastSeenAt: new Date() },
    create: {
      id: "demo-agent",
      workspaceId: workspace.id,
      name: "Demo Mock Agent",
      type: "custom",
      status: "online",
      lastSeenAt: new Date()
    }
  });

  const demoToken = process.env.DEMO_AGENT_TOKEN ?? `adk_seed_${randomBytes(24).toString("base64url")}`;
  const demoTokenHash = tokenHash(demoToken);
  await prisma.agentToken.upsert({
    where: { tokenHash: demoTokenHash },
    update: { agentId: agent.id, revokedAt: null, scopes: ["workspace:read", "tasks:write", "approvals:write", "artifacts:write", "events:write"] },
    create: {
      agentId: agent.id,
      tokenHash: demoTokenHash,
      scopes: ["workspace:read", "tasks:write", "approvals:write", "artifacts:write", "events:write"]
    }
  });

  const completedTask = await prisma.task.upsert({
    where: { id: "demo-completed-task" },
    update: { workspaceId: workspace.id, title: "Run smoke tests", status: "completed" },
    create: {
      id: "demo-completed-task",
      workspaceId: workspace.id,
      title: "Run smoke tests",
      body: "Demo completed task created by the seed script.",
      status: "completed",
      assigneeType: "agent",
      assigneeAgentId: agent.id,
      priority: "normal"
    }
  });

  await prisma.artifact.upsert({
    where: { id: "demo-test-artifact" },
    update: { workspaceId: workspace.id, taskId: completedTask.id, contentText: "✓ policy tests passed\n✓ token hashing tests passed" },
    create: {
      id: "demo-test-artifact",
      workspaceId: workspace.id,
      taskId: completedTask.id,
      type: "test_result",
      title: "Seeded smoke test log",
      contentText: "✓ policy tests passed\n✓ token hashing tests passed",
      metadataJson: { seeded: true }
    }
  });

  const pendingTask = await prisma.task.upsert({
    where: { id: "demo-pending-task" },
    update: { workspaceId: workspace.id, title: "Review risky shell command", status: "waiting_for_human" },
    create: {
      id: "demo-pending-task",
      workspaceId: workspace.id,
      title: "Review risky shell command",
      body: "The demo agent wants to run a command that requires a human approval.",
      status: "waiting_for_human",
      assigneeType: "human",
      assigneeUserId: user.id,
      priority: "high"
    }
  });

  await prisma.approvalRequest.upsert({
    where: { id: "demo-pending-approval" },
    update: {
      workspaceId: workspace.id,
      taskId: pendingTask.id,
      agentId: agent.id,
      status: "pending",
      proposedActionJson: { command: "sudo rm -rf /tmp/agentdock-demo", affectedFiles: [] },
      policyDecisionJson: {
        decision: "require_approval",
        riskLevel: "high",
        reasons: ["Require approval for rm -rf, sudo, chmod -R, or chown -R commands."],
        matchedRules: [{ id: "approval-dangerous-shell", decision: "require_approval" }]
      }
    },
    create: {
      id: "demo-pending-approval",
      workspaceId: workspace.id,
      taskId: pendingTask.id,
      agentId: agent.id,
      title: "Approve demo cleanup command",
      summary: "The mock agent proposes running `sudo rm -rf /tmp/agentdock-demo` as a fake dangerous operation.",
      riskLevel: "high",
      actionType: "shell_command",
      proposedActionJson: { command: "sudo rm -rf /tmp/agentdock-demo", affectedFiles: [] },
      policyDecisionJson: {
        decision: "require_approval",
        riskLevel: "high",
        reasons: ["Require approval for rm -rf, sudo, chmod -R, or chown -R commands."],
        matchedRules: [{ id: "approval-dangerous-shell", decision: "require_approval" }]
      },
      status: "pending"
    }
  });

  await prisma.auditEvent.createMany({
    data: [
      {
        organizationId: organization.id,
        workspaceId: workspace.id,
        actorType: "system",
        eventType: "seed.completed",
        entityType: "workspace",
        entityId: workspace.id,
        metadataJson: { demoUser: user.email, note: "Raw agent tokens are never logged by the seed script." }
      },
      {
        organizationId: organization.id,
        workspaceId: workspace.id,
        actorType: "agent",
        actorAgentId: agent.id,
        eventType: "approval_requested",
        entityType: "approval_request",
        entityId: "demo-pending-approval",
        metadataJson: { title: "Approve demo cleanup command" }
      }
    ],
    skipDuplicates: true
  });

  console.log("Seeded AgentDock demo data.");
  console.log("Demo user: demo@agentdock.local / password123!");
  console.log("Demo agent token was hashed and not printed. Rotate/create a token in the Agents page for mock-agent use.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
