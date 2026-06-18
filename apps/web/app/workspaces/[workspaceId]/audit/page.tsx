"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useResource } from "../../../../lib/use-resource";
import { Card, Input, Label, PageHeader } from "../../../../components/ui";
import { StatusBadge } from "../../../../components/risk-badge";

export default function AuditPage({ params }: { params: { workspaceId: string } }) {
  const { workspaceId } = params;
  const audit = useResource<any[]>(`/workspaces/${workspaceId}/audit-events`);
  const [filter, setFilter] = useState("");
  const filtered = useMemo(() => (audit.data ?? []).filter((event) => JSON.stringify(event).toLowerCase().includes(filter.toLowerCase())), [audit.data, filter]);

  return (
    <div>
      <PageHeader title="Audit log" description="Append-only timeline for agent requests, human decisions, policy changes, token operations, tasks, and artifacts." action={<Link className="text-sm font-semibold text-blue-700" href={`/workspaces/${workspaceId}`}>Back to workspace</Link>} />
      <Card>
        <Label>Filter by actor, event type, entity, or date<Input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="approval_decided" /></Label>
      </Card>
      <div className="mt-6 grid gap-3">
        {filtered.map((event) => (
          <Card key={event.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-bold">{event.eventType}</p><p className="text-sm text-slate-500">{event.entityType} · {event.entityId}</p></div>
              <div className="flex gap-2"><StatusBadge status={event.actorType} /><span className="text-sm text-slate-500">{new Date(event.createdAt).toLocaleString()}</span></div>
            </div>
            <pre className="mt-3 rounded-xl bg-slate-50 p-3 text-xs">{JSON.stringify(event.metadataJson, null, 2)}</pre>
          </Card>
        ))}
      </div>
    </div>
  );
}
