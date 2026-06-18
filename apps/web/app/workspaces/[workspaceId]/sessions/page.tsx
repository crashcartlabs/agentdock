"use client";

import Link from "next/link";
import { useResource } from "../../../../lib/use-resource";
import { Badge, Card, EmptyState, PageHeader } from "../../../../components/ui";
import { StatusBadge } from "../../../../components/risk-badge";

export default function SessionsPage({ params }: { params: { workspaceId: string } }) {
  const { workspaceId } = params;
  const sessions = useResource<any[]>(`/workspaces/${workspaceId}/sessions`);
  const audit = useResource<any[]>(`/workspaces/${workspaceId}/audit-events`);

  return (
    <div>
      <PageHeader title="Agent sessions" description="Timeline of coding-agent sessions, tasks, artifacts, approvals, and status." action={<Link className="text-sm font-semibold text-blue-700" href={`/workspaces/${workspaceId}`}>Back to workspace</Link>} />
      <div className="grid gap-4">
        {(sessions.data ?? []).map((session) => (
          <Card key={session.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h2 className="text-xl font-bold">{session.title}</h2><p className="text-sm text-slate-500">{session.agent?.name} · started {new Date(session.startedAt).toLocaleString()}</p></div>
              <StatusBadge status={session.status} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2"><Badge>{session.tasks?.length ?? 0} tasks</Badge><Badge>{session.approvals?.length ?? 0} approvals</Badge><Badge>{session.artifacts?.length ?? 0} artifacts</Badge></div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {(session.artifacts ?? []).map((artifact: any) => <div key={artifact.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="font-semibold">{artifact.title}</p><p className="text-slate-500">{artifact.type}</p></div>)}
            </div>
          </Card>
        ))}
        {sessions.data?.length === 0 ? <EmptyState title="No agent sessions yet" body="Adapters can create sessions in a future version; task and approval flows work today." /> : null}
      </div>
      <Card className="mt-6">
        <h2 className="text-xl font-bold">Session and workspace timeline</h2>
        <div className="mt-4 grid gap-3">
          {(audit.data ?? []).slice(0, 12).map((event) => <div key={event.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="font-semibold">{event.eventType}</p><p className="text-slate-500">{event.entityType} · {new Date(event.createdAt).toLocaleString()}</p></div>)}
        </div>
      </Card>
    </div>
  );
}
