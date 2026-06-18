"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { api } from "../../../lib/api";
import { useResource } from "../../../lib/use-resource";
import { Badge, Button, Card, Label, PageHeader, Textarea } from "../../../components/ui";
import { RiskBadge, StatusBadge } from "../../../components/risk-badge";

export default function TaskDetailPage({ params }: { params: { taskId: string } }) {
  const { taskId } = params;
  const task = useResource<any>(`/tasks/${taskId}`);
  const [error, setError] = useState<string | null>(null);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api(`/tasks/${taskId}/messages`, { method: "POST", body: JSON.stringify({ body: form.get("body") }) });
      event.currentTarget.reset();
      await task.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send message");
    }
  }

  async function updateStatus(status: string) {
    await api(`/tasks/${taskId}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    await task.reload();
  }

  const data = task.data;

  return (
    <div>
      <PageHeader title={data?.title ?? "Task"} description={data?.body} action={data?.workspaceId ? <Link className="text-sm font-semibold text-blue-700" href={`/workspaces/${data.workspaceId}`}>Back to workspace</Link> : null} />
      {data ? <div className="mb-6 flex flex-wrap gap-2"><StatusBadge status={data.status} /><Badge>{data.priority}</Badge><Badge>{data.assigneeType}</Badge></div> : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="grid gap-6">
          <Card>
            <h2 className="text-xl font-bold">Message thread</h2>
            <div className="mt-4 grid gap-3">
              {(data?.messages ?? []).map((message: any) => (
                <div key={message.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-500"><span>{message.senderType} {message.user?.name ?? message.agent?.name ?? ""}</span><span>{new Date(message.createdAt).toLocaleString()}</span></div>
                  <p className="whitespace-pre-wrap text-sm">{message.body}</p>
                </div>
              ))}
            </div>
            <form className="mt-4 grid gap-3" onSubmit={sendMessage}>
              <Label>Reply<Textarea name="body" required placeholder="Ask a follow-up, leave review notes, or unblock the agent." /></Label>
              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              <Button>Send reply</Button>
            </form>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Artifacts</h2>
            <div className="mt-4 grid gap-3">
              {(data?.artifacts ?? []).map((artifact: any) => (
                <div key={artifact.id} className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between"><p className="font-semibold">{artifact.title}</p><Badge>{artifact.type}</Badge></div>
                  {artifact.contentText ? <pre className="mt-2 rounded-xl bg-slate-950 p-3 text-xs text-slate-100">{artifact.contentText}</pre> : null}
                </div>
              ))}
            </div>
          </Card>
        </div>

        <aside className="grid gap-6 content-start">
          <Card>
            <h2 className="text-xl font-bold">Status controls</h2>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {['not_started','ongoing','blocked','waiting_for_human','completed','rejected','cancelled'].map((status) => <Button key={status} type="button" variant="secondary" onClick={() => updateStatus(status)}>{status.replaceAll('_',' ')}</Button>)}
            </div>
          </Card>
          <Card>
            <h2 className="text-xl font-bold">Related approvals</h2>
            <div className="mt-4 grid gap-3">
              {(data?.approvals ?? []).map((approval: any) => (
                <Link key={approval.id} href={`/approvals/${approval.id}`} className="rounded-xl border border-slate-200 p-3 hover:border-red-300">
                  <p className="font-semibold">{approval.title}</p>
                  <div className="mt-2 flex gap-2"><RiskBadge level={approval.riskLevel} /><StatusBadge status={approval.status} /></div>
                </Link>
              ))}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
