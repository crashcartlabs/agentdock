"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { api } from "../../../../lib/api";
import { useResource } from "../../../../lib/use-resource";
import { Badge, Button, Card, Input, Label, PageHeader } from "../../../../components/ui";
import { StatusBadge } from "../../../../components/risk-badge";

export default function AgentsPage({ params }: { params: { workspaceId: string } }) {
  const { workspaceId } = params;
  const agents = useResource<any[]>(`/workspaces/${workspaceId}/agents`);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function createAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<any>(`/workspaces/${workspaceId}/agents`, {
        method: "POST",
        body: JSON.stringify({ name: form.get("name"), type: form.get("type") })
      });
      setSecret(result.token);
      event.currentTarget.reset();
      await agents.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create agent");
    }
  }

  async function rotate(agentId: string) {
    const result = await api<any>(`/agents/${agentId}/tokens`, { method: "POST", body: JSON.stringify({}) });
    setSecret(result.secret);
    await agents.reload();
  }

  async function revoke(tokenId: string) {
    await api(`/agent-tokens/${tokenId}/revoke`, { method: "POST" });
    await agents.reload();
  }

  return (
    <div>
      <PageHeader title="Agents" description="Register coding agents and manage one-time-visible bearer tokens. Raw tokens are hashed before storage." action={<Link className="text-sm font-semibold text-blue-700" href={`/workspaces/${workspaceId}`}>Back to workspace</Link>} />
      {secret ? (
        <Card className="mb-6 border-yellow-300 bg-yellow-50">
          <p className="font-semibold text-yellow-900">Copy this token now. It will not be shown again.</p>
          <pre className="mt-3 overflow-auto rounded-lg bg-slate-950 p-3 text-sm text-slate-100">{secret}</pre>
        </Card>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <Card>
          <h2 className="text-xl font-bold">Create agent</h2>
          <form className="mt-4 grid gap-3" onSubmit={createAgent}>
            <Label>Name<Input name="name" required placeholder="Claude Code local" /></Label>
            <Label>Type<select name="type" className="min-h-10 rounded-lg border border-slate-300 px-3"><option value="custom">Custom</option><option value="claude_code">Claude Code</option><option value="codex">Codex</option><option value="gemini">Gemini</option><option value="openhands">OpenHands</option><option value="langgraph">LangGraph</option><option value="openai_agents_sdk">OpenAI Agents SDK</option></select></Label>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            <Button>Create agent and token</Button>
          </form>
        </Card>
        <div className="grid gap-4">
          {(agents.data ?? []).map((agent) => (
            <Card key={agent.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-lg font-bold">{agent.name}</h2><p className="text-sm text-slate-500">{agent.type} · Last seen {agent.lastSeenAt ? new Date(agent.lastSeenAt).toLocaleString() : "never"}</p></div>
                <StatusBadge status={agent.status} />
              </div>
              <div className="mt-4 grid gap-2">
                {agent.tokens.map((token: any) => (
                  <div key={token.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                    <div><p className="font-semibold">Token {token.id.slice(0, 8)}</p><p className="text-slate-500">Scopes: {token.scopes.join(", ")}</p></div>
                    <div className="flex gap-2"><Badge tone={token.revokedAt ? "red" : "green"}>{token.revokedAt ? "revoked" : "active"}</Badge><Button type="button" variant="secondary" onClick={() => rotate(agent.id)}>Rotate</Button><Button type="button" variant="danger" disabled={Boolean(token.revokedAt)} onClick={() => revoke(token.id)}>Revoke</Button></div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
