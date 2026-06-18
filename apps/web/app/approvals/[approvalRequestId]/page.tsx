"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { api } from "../../../lib/api";
import { useResource } from "../../../lib/use-resource";
import { Badge, Button, Card, Label, PageHeader, Textarea } from "../../../components/ui";
import { RiskBadge, StatusBadge } from "../../../components/risk-badge";

export default function ApprovalDetailPage({ params }: { params: { approvalRequestId: string } }) {
  const { approvalRequestId } = params;
  const approval = useResource<any>(`/approvals/${approvalRequestId}`);
  const [reason, setReason] = useState("");
  const [editJson, setEditJson] = useState("");
  const [error, setError] = useState<string | null>(null);

  const proposed = approval.data?.proposedActionJson;
  const fullDetails = useMemo(() => JSON.stringify(proposed ?? {}, null, 2), [proposed]);

  async function decide(path: string, body: Record<string, unknown>) {
    setError(null);
    try {
      await api(`/approvals/${approvalRequestId}/${path}`, { method: "POST", body: JSON.stringify(body) });
      await approval.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Decision failed");
    }
  }

  async function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await decide("edit", { reason, editedActionJson: JSON.parse(editJson || fullDetails) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Edited JSON is invalid");
    }
  }

  const data = approval.data;

  return (
    <div>
      <PageHeader title={data?.title ?? "Approval"} description={data?.summary} action={data?.workspaceId ? <Link className="text-sm font-semibold text-blue-700" href={`/workspaces/${data.workspaceId}`}>Back to workspace</Link> : null} />
      {data ? <div className="mb-6 flex flex-wrap gap-2"><RiskBadge level={data.riskLevel} /><StatusBadge status={data.status} /><Badge>{data.actionType}</Badge><Badge>{data.agent?.name}</Badge></div> : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className="grid gap-6">
          <Card className="border-red-200">
            <h2 className="text-xl font-bold">Dangerous action details</h2>
            <p className="mt-2 text-sm text-slate-600">AgentDock never hides proposed command, tool call, file paths, or diff stats. Review everything before approving.</p>
            <pre className="mt-4 max-h-[520px] overflow-auto rounded-xl bg-slate-950 p-4 text-sm text-slate-100">{fullDetails}</pre>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Matched policy rules</h2>
            <div className="mt-4 grid gap-3">
              {(data?.policyDecisionJson?.matchedRules ?? []).map((rule: any) => (
                <div key={rule.id} className="rounded-xl bg-slate-50 p-3"><div className="flex items-center justify-between gap-2"><p className="font-semibold">{rule.id}</p><StatusBadge status={rule.decision} /></div><p className="mt-1 text-sm text-slate-600">{rule.description}</p></div>
              ))}
            </div>
            <pre className="mt-4 rounded-xl bg-slate-50 p-3 text-xs">{JSON.stringify(data?.policyDecisionJson ?? {}, null, 2)}</pre>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Decision history</h2>
            <div className="mt-4 grid gap-3">
              {(data?.auditEvents ?? []).map((event: any) => (
                <div key={event.id} className="rounded-xl border border-slate-200 p-3 text-sm"><p className="font-semibold">{event.eventType}</p><p className="text-slate-500">{new Date(event.createdAt).toLocaleString()}</p><pre className="mt-2 text-xs">{JSON.stringify(event.metadataJson, null, 2)}</pre></div>
              ))}
            </div>
          </Card>
        </div>

        <aside className="grid gap-6 content-start">
          <Card>
            <h2 className="text-xl font-bold">Human decision</h2>
            <Label>Reason / instructions<Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why are you approving, rejecting, or editing this action?" /></Label>
            {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Button type="button" disabled={data?.status !== "pending"} onClick={() => decide("approve", { reason })}>Approve</Button>
              <Button type="button" variant="danger" disabled={data?.status !== "pending"} onClick={() => decide("reject", { reason })}>Reject</Button>
              <Button type="button" variant="secondary" disabled={data?.status !== "pending"} onClick={() => decide("ask-plan", { reason: reason || "Please provide a safer plan before I decide." })}>Ask for Plan</Button>
              <Button type="button" variant="secondary" disabled={data?.status !== "pending"} onClick={() => decide("escalate", { reason })}>Escalate</Button>
            </div>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Edit action args</h2>
            <form className="mt-4 grid gap-3" onSubmit={edit}>
              <Label>Edited JSON<Textarea rows={12} value={editJson || fullDetails} onChange={(event) => setEditJson(event.target.value)} /></Label>
              <Button variant="secondary" disabled={data?.status !== "pending"}>Submit edited approval</Button>
            </form>
          </Card>
        </aside>
      </div>
    </div>
  );
}
