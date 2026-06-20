"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useResource } from "../../../lib/use-resource";
import { api, eventUrl } from "../../../lib/api";
import { Badge, Button, Card, EmptyState, Input, Label, LinkButton, PageHeader, Textarea } from "../../../components/ui";
import { RiskBadge, StatusBadge } from "../../../components/risk-badge";

type Props = { params: { workspaceId: string } };

export default function WorkspaceDetailPage({ params }: Props) {
  const workspaceId = params.workspaceId;
  const workspace = useResource<any>(`/workspaces/${workspaceId}`);
  const tasks = useResource<any[]>(`/workspaces/${workspaceId}/tasks`);
  const approvals = useResource<any[]>(`/workspaces/${workspaceId}/approvals?status=pending`);
  const artifacts = useResource<any[]>(`/workspaces/${workspaceId}/artifacts`);
  const sessions = useResource<any[]>(`/workspaces/${workspaceId}/sessions`);
  const audit = useResource<any[]>(`/workspaces/${workspaceId}/audit-events`);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const source = new EventSource(eventUrl(`/workspaces/${workspaceId}/events`), { withCredentials: true });
    source.onmessage = () => void Promise.all([workspace.reload(), tasks.reload(), approvals.reload(), artifacts.reload(), audit.reload(), sessions.reload()]);
    source.addEventListener("task_created", () => void tasks.reload());
    source.addEventListener("approval_requested", () => void approvals.reload());
    source.addEventListener("approval_decided", () => void approvals.reload());
    source.addEventListener("artifact_created", () => void artifacts.reload());
    return () => source.close();
  }, [workspaceId]);

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await api(`/workspaces/${workspaceId}/tasks`, {
        method: "POST",
        body: JSON.stringify({ title: form.get("title"), body: form.get("body"), assigneeType: "agent", priority: form.get("priority") })
      });
      event.currentTarget.reset();
      await tasks.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create task");
    }
  }

  const data = workspace.data;

  return (
    <div>
      <PageHeader
        title={data?.name ?? "Workspace"}
        description={data?.description ?? "Task queue, approvals, agent sessions, artifacts, and audit timeline."}
        action={<div className="flex flex-wrap gap-2"><LinkButton href={`/workspaces/${workspaceId}/agents`}>Agents</LinkButton><LinkButton href={`/workspaces/${workspaceId}/policies`}>Policies</LinkButton><LinkButton href={`/workspaces/${workspaceId}/audit`}>Audit log</LinkButton></div>}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <RiskBadge level={data?.riskProfile} />
        <Badge tone="blue">{approvals.data?.length ?? 0} pending approvals</Badge>
        <Badge tone="slate">{tasks.data?.length ?? 0} tasks</Badge>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="grid gap-6">
          <Card>
            <h2 className="text-xl font-bold">Task board</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {["not_started", "ongoing", "waiting_for_human"].map((status) => (
                <div key={status} className="rounded-xl bg-slate-50 p-3">
                  <h3 className="mb-3 font-semibold capitalize">{status.replaceAll("_", " ")}</h3>
                  <div className="grid gap-3">
                    {(tasks.data ?? []).filter((task) => task.status === status).map((task) => (
                      <Link key={task.id} href={`/tasks/${task.id}`} className="rounded-xl border border-slate-200 bg-white p-3 hover:border-blue-300">
                        <p className="font-semibold">{task.title}</p>
                        <div className="mt-2 flex gap-2"><StatusBadge status={task.status} /><Badge>{task.priority}</Badge></div>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Pending approvals</h2>
            <div className="mt-4 grid gap-3">
              {(approvals.data ?? []).map((approval) => (
                <Link key={approval.id} href={`/approvals/${approval.id}`} className="rounded-xl border border-slate-200 p-4 hover:border-red-300 hover:bg-red-50/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><p className="font-semibold">{approval.title}</p><p className="text-sm text-slate-500">{approval.actionType} · {approval.agent?.name}</p></div>
                    <RiskBadge level={approval.riskLevel} />
                  </div>
                </Link>
              ))}
              {approvals.data?.length === 0 ? <EmptyState title="No pending approvals" body="Agents can request approvals through MCP or REST tool calls." /> : null}
            </div>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Artifacts</h2>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {(artifacts.data ?? []).slice(0, 6).map((artifact) => (
                <div key={artifact.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2"><p className="font-semibold">{artifact.title}</p><Badge>{artifact.type}</Badge></div>
                  {artifact.contentText ? <pre className="mt-2 max-h-32 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-100">{artifact.contentText}</pre> : null}
                </div>
              ))}
            </div>
          </Card>
        </div>

        <aside className="grid gap-6 content-start">
          <Card>
            <h2 className="text-xl font-bold">Create task</h2>
            <form className="mt-4 grid gap-3" onSubmit={createTask}>
              <Label>Title<Input name="title" required placeholder="Investigate failing test" /></Label>
              <Label>Body<Textarea name="body" placeholder="Describe the work and acceptance criteria" /></Label>
              <Label>Priority<select name="priority" className="min-h-10 rounded-lg border border-slate-300 px-3"><option>normal</option><option>high</option><option>urgent</option><option>low</option></select></Label>
              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              <Button>Create task</Button>
            </form>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Agent sessions</h2>
            <div className="mt-4 grid gap-3">
              {(sessions.data ?? []).slice(0, 5).map((session) => (
                <Link href={`/workspaces/${workspaceId}/sessions`} key={session.id} className="rounded-xl bg-slate-50 p-3 hover:bg-slate-100">
                  <p className="font-semibold">{session.title}</p>
                  <div className="mt-2"><StatusBadge status={session.status} /></div>
                </Link>
              ))}
              {sessions.data?.length === 0 ? <EmptyState title="No sessions" body="Agent session records will appear as adapters create them." /> : null}
            </div>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Recent audit timeline</h2>
            <div className="mt-4 grid gap-3">
              {(audit.data ?? []).slice(0, 8).map((event) => (
                <div key={event.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="font-semibold">{event.eventType}</p><p className="text-slate-500">{new Date(event.createdAt).toLocaleString()}</p></div>
              ))}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
