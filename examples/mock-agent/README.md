# AgentDock mock agent

This script demonstrates the happy path for an external coding agent:

1. Reads an AgentDock bearer token from `AGENTDOCK_AGENT_TOKEN`.
2. Creates a task.
3. Requests approval for a fake dangerous shell command.
4. Polls `getApprovalDecision` until a human approves/rejects/edits.
5. Uploads a test log artifact.
6. Marks the task completed.

```bash
pnpm --filter @agentdock/db db:seed
pnpm --filter @agentdock/api dev
# In the web UI, create or rotate an agent token and copy it once.
AGENTDOCK_AGENT_TOKEN=adk_... pnpm --filter agentdock-mock-agent dev
```

AgentDock stores only token hashes. The mock agent never prints the token.
