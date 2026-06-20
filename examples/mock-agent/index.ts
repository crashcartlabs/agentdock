const API_BASE_URL = process.env.AGENTDOCK_API_URL ?? "http://localhost:4000";
const token = process.env.AGENTDOCK_AGENT_TOKEN;

if (!token) {
  console.error("Set AGENTDOCK_AGENT_TOKEN to a token copied from the AgentDock Agents page.");
  process.exit(1);
}

async function tool<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/agent/tools/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(args)
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`${name} failed: ${json.error ?? response.statusText}`);
  return json as T;
}

async function main() {
  console.log("Mock agent connected to AgentDock. Token is intentionally not printed.");
  const context = await tool<any>("getWorkspaceContext");
  console.log(`Workspace: ${context.workspace.name}`);

  const taskResult = await tool<any>("createTask", {
    title: "Mock agent approval demo",
    body: "The mock agent will request a fake dangerous shell command approval, wait for a human, then upload a test log.",
    assigneeType: "agent",
    priority: "high",
    artifacts: [{ type: "plan", title: "Mock plan", contentText: "1. Request approval\n2. Wait\n3. Upload artifact\n4. Complete task", metadataJson: { example: true } }]
  });
  const taskId = taskResult.task.id;
  console.log(`Created task ${taskId}`);

  const approvalResult = await tool<any>("requestApproval", {
    taskId,
    title: "Run fake cleanup command",
    summary: "This is a fake command to demonstrate AgentDock approval flow. Do not run it outside the demo.",
    riskLevel: "high",
    actionType: "shell_command",
    proposedActionJson: { command: "sudo rm -rf /tmp/agentdock-demo", affectedFiles: [] }
  });

  if (approvalResult.status === "denied") {
    console.log("Policy denied the request. Stopping.");
    await tool("updateTaskStatus", { taskId, status: "rejected" });
    return;
  }

  if (approvalResult.status === "approved") {
    console.log("Policy auto-approved the request.");
  } else {
    const approvalRequestId = approvalResult.approvalRequest.id;
    console.log(`Waiting for human decision on ${approvalRequestId}`);
    for (;;) {
      const decisionResult = await tool<any>("getApprovalDecision", { approvalRequestId });
      const decision = decisionResult.decision;
      if (decision.status !== "pending") {
        console.log(`Human decision: ${decision.status}`);
        if (decision.status === "rejected" || decision.status === "cancelled" || decision.status === "expired") {
          await tool("replyToTask", { taskId, body: `Stopping after decision: ${decision.status}. Reason: ${decision.reason ?? "n/a"}` });
          await tool("updateTaskStatus", { taskId, status: "rejected" });
          return;
        }
        break;
      }
      await tool("reportProgress", { taskId, message: "Still waiting for human approval...", percent: 50 });
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  await tool("addArtifact", {
    taskId,
    type: "test_result",
    title: "Mock agent test log",
    contentText: "✓ fake cleanup skipped\n✓ approval path completed\n✓ artifact uploaded",
    metadataJson: { mockAgent: true }
  });
  await tool("replyToTask", { taskId, body: "Approval received. Completed the safe mock workflow and uploaded test results." });
  await tool("updateTaskStatus", { taskId, status: "completed" });
  console.log("Mock agent workflow complete.");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
