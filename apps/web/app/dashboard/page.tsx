"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "../../components/ui";
import { StatusBadge } from "../../components/risk-badge";

type Workspace = {
  id: string;
  name: string;
  slug: string;
  riskProfile: string;
  organization: { name: string };
  approvals: unknown[];
  agents: { status: string }[];
  tasks: unknown[];
};

type Me = { user: { name: string; email: string }; memberships: Array<{ organization: { id: string; name: string } }> };

export default function DashboardPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const [meData, workspaceData] = await Promise.all([api<Me>("/me"), api<Workspace[]>("/workspaces")]);
      setMe(meData);
      setWorkspaces(workspaceData);
      if (workspaceData[0]) {
        setAuditEvents(await api<any[]>(`/workspaces/${workspaceData[0].id}/audit-events`));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const totals = useMemo(() => {
    return {
      pendingApprovals: workspaces.reduce((sum, workspace) => sum + workspace.approvals.length, 0),
      activeAgents: workspaces.reduce((sum, workspace) => sum + workspace.agents.filter((agent) => agent.status !== "offline").length, 0),
      activeTasks: workspaces.reduce((sum, workspace) => sum + workspace.tasks.length, 0)
    };
  }, [workspaces]);

  if (error) {
    return (
      <Card className="mx-auto max-w-xl">
        <p className="font-semibold text-red-700">{error}</p>
        <LinkButton href="/login" className="mt-4">Sign in</LinkButton>
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title={me ? `Welcome, ${me.user.name}` : "AgentDock Dashboard"}
        description="Supervise coding-agent tasks, approvals, artifacts, and audit events from one local-first control plane."
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card><p className="text-sm text-slate-500">Pending approvals</p><p className="mt-2 text-3xl font-black">{totals.pendingApprovals}</p></Card>
        <Card><p className="text-sm text-slate-500">Active agents</p><p className="mt-2 text-3xl font-black">{totals.activeAgents}</p></Card>
        <Card><p className="text-sm text-slate-500">Active tasks</p><p className="mt-2 text-3xl font-black">{totals.activeTasks}</p></Card>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold">Workspaces</h2>
            <Badge tone="blue">{workspaces.length} total</Badge>
          </div>
          {workspaces.length ? (
            <div className="grid gap-3">
              {workspaces.map((workspace) => (
                <Link key={workspace.id} href={`/workspaces/${workspace.id}`} className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-300 hover:bg-blue-50/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-950">{workspace.name}</p>
                      <p className="text-sm text-slate-500">{workspace.organization.name} · /{workspace.slug}</p>
                    </div>
                    <div className="flex gap-2">
                      <Badge tone="purple">{workspace.riskProfile}</Badge>
                      <StatusBadge status={`${workspace.approvals.length} pending`} />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No workspaces yet" body="Create a workspace through the API or seed the demo data." />
          )}
        </Card>

        <Card>
          <h2 className="text-xl font-bold">Recent audit events</h2>
          <div className="mt-4 grid gap-3">
            {auditEvents.slice(0, 8).map((event) => (
              <div key={event.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                <p className="font-semibold text-slate-800">{event.eventType}</p>
                <p className="text-slate-500">{event.entityType} · {new Date(event.createdAt).toLocaleString()}</p>
              </div>
            ))}
            {!auditEvents.length ? <EmptyState title="No audit events" body="Agent and human decisions will appear here." /> : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
