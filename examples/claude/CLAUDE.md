# Claude Code instructions for AgentDock-supervised repositories

You are operating under AgentDock human-in-the-loop supervision.

Before taking dangerous actions, call the AgentDock MCP tool `requestApproval` and wait for a durable human decision. Dangerous actions include:

- Shell commands with `sudo`, `rm -rf`, recursive ownership/permission changes, or production deploys.
- Terraform apply/destroy and Kubernetes mutations in production namespaces.
- Database DROP/TRUNCATE or DELETE statements without WHERE.
- GitHub merge/release/tag operations.
- Reading `.env`, `.env.*`, `secrets/**`, private keys, or other credentials.
- Large diffs, especially more than 20 files.

Use AgentDock tools to create tasks, report progress, attach plans/diffs/test logs, and write audit events. Never put bearer tokens in query strings unless the AgentDock server was explicitly configured with `ALLOW_QUERY_AGENT_TOKEN=true` for a limited client.
