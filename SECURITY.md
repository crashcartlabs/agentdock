# AgentDock Security

AgentDock is a self-hosted human-in-the-loop control plane for coding agents. It can broker sensitive actions, so deploy it like privileged developer infrastructure.

## Threat model

Primary assets:

- Human user accounts and session cookies.
- Agent bearer tokens.
- Approval decisions and edited action arguments.
- Audit events.
- Artifacts such as diffs, logs, screenshots, and plans.
- Integration configuration secrets.

Primary adversaries:

- A compromised or buggy agent attempting cross-workspace access.
- A stolen agent token.
- A malicious human with insufficient role.
- Network attackers on non-TLS deployments.
- Log or artifact leakage of secrets.

## Implemented controls

- Passwords are hashed with bcrypt.
- Human sessions use signed HTTP-only cookies; production cookies are marked secure.
- Agent credentials are hashed with an HMAC pepper before storage.
- Raw agent tokens are returned once, never stored, and Fastify logger redacts authorization headers/cookies.
- Agent tool calls require `Authorization: Bearer` by default.
- Query-token compatibility is disabled by default (`ALLOW_QUERY_AGENT_TOKEN=false`).
- All API bodies and agent tool calls are validated with Zod.
- RBAC gates workspace, policy, token, task, and approval operations.
- Cross-workspace task/session/approval access is rejected.
- Approval decisions, token operations, policy changes, task transitions, artifacts, and agent requests write audit events.
- Default policies deny secret file access and require approval for dangerous commands/deploys/database/git changes/large diffs.
- Realtime SSE replays durable audit events and is not the system of record.
- Integration encryption helpers use AES-256-GCM.
- CORS allowlist and rate limiting are enabled.

## Hardening checklist for production

- Replace all `.env.example` secrets with strong random values.
- Serve API and web over TLS.
- Set `NODE_ENV=production`.
- Use a managed Postgres or encrypted disk volume with backups.
- Keep `ALLOW_QUERY_AGENT_TOKEN=false` unless a temporary compatibility exception is approved.
- Rotate agent tokens regularly and revoke unused tokens.
- Scope tokens narrowly; avoid `*` unless testing locally.
- Review policy rules before connecting production repositories or deploy credentials.
- Put AgentDock behind SSO/VPN or add OIDC/SAML before broad team rollout.
- Configure log retention and ensure logs do not leave your trust boundary.
- Avoid uploading raw secret-bearing logs as artifacts.
- Restrict CORS origins to your actual web origin.
- Add reverse-proxy request body limits and WAF/rate-limit rules if exposed beyond localhost.
- Back up the database and test restore procedures.
- Consider signed/tamper-evident audit logs before using AgentDock for regulated change control.

## Reporting vulnerabilities

Open a private security advisory or contact the maintainers. Do not include live tokens, secrets, or private repository artifacts in public issues.
