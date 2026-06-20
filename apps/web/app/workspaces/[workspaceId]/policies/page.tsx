"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { parse, stringify } from "yaml";
import { DEFAULT_POLICY_RULES } from "@agentdock/shared";
import { api } from "../../../../lib/api";
import { useResource } from "../../../../lib/use-resource";
import { Badge, Button, Card, Input, Label, PageHeader, Textarea } from "../../../../components/ui";
import { RiskBadge } from "../../../../components/risk-badge";

export default function PoliciesPage({ params }: { params: { workspaceId: string } }) {
  const { workspaceId } = params;
  const policies = useResource<any[]>(`/workspaces/${workspaceId}/policies`);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => (policies.data ?? [])[0] && (policies.data ?? []).find((policy) => policy.id === (selectedId ?? policies.data?.[0]?.id)), [policies.data, selectedId]);
  const [text, setText] = useState("");
  const [testResult, setTestResult] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  function loadPolicy(policy: any) {
    setSelectedId(policy.id);
    setText(stringify(policy.rulesJson));
  }

  async function savePolicy() {
    if (!selected) return;
    setError(null);
    try {
      const rulesJson = parse(text);
      await api(`/workspaces/${workspaceId}/policies`, {
        method: "PATCH",
        body: JSON.stringify({ policyId: selected.id, rulesJson })
      });
      await policies.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save policy");
    }
  }

  async function testPolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<any>(`/workspaces/${workspaceId}/policies/test`, {
        method: "POST",
        body: JSON.stringify({
          actionType: form.get("actionType"),
          riskLevel: form.get("riskLevel"),
          command: form.get("command"),
          filePaths: String(form.get("filePaths") ?? "").split("\n").map((path) => path.trim()).filter(Boolean),
          proposedActionJson: { command: form.get("command"), filePaths: String(form.get("filePaths") ?? "").split("\n").filter(Boolean) },
          filesChanged: Number(form.get("filesChanged") || 0)
        })
      });
      setTestResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Policy test failed");
    }
  }

  return (
    <div>
      <PageHeader title="Policies" description="Edit workspace policy rules as JSON or YAML and test agent actions before rollout." action={<Link className="text-sm font-semibold text-blue-700" href={`/workspaces/${workspaceId}`}>Back to workspace</Link>} />
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <Card>
          <h2 className="text-xl font-bold">Policy sets</h2>
          <div className="mt-4 grid gap-2">
            {(policies.data ?? []).map((policy) => (
              <button key={policy.id} className="rounded-xl border border-slate-200 p-3 text-left hover:border-blue-300" onClick={() => loadPolicy(policy)}>
                <div className="flex items-center justify-between gap-2"><span className="font-semibold">{policy.name}</span><Badge tone={policy.enabled ? "green" : "slate"}>{policy.enabled ? "enabled" : "disabled"}</Badge></div>
                <p className="mt-1 text-sm text-slate-500">{policy.rulesJson?.rules?.length ?? 0} rules</p>
              </button>
            ))}
          </div>
          <h3 className="mt-6 font-bold">Default rules</h3>
          <ul className="mt-2 list-disc pl-5 text-sm text-slate-600">
            {DEFAULT_POLICY_RULES.map((rule) => <li key={rule.id}>{rule.description}</li>)}
          </ul>
        </Card>

        <div className="grid gap-6">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">Rule editor</h2>{selected ? <Badge>{selected.name}</Badge> : null}</div>
            <Textarea value={text || (selected ? stringify(selected.rulesJson) : "")} onChange={(event) => setText(event.target.value)} rows={18} aria-label="Policy JSON or YAML editor" />
            {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
            <Button className="mt-3" type="button" onClick={savePolicy} disabled={!selected}>Save policy</Button>
          </Card>

          <Card>
            <h2 className="text-xl font-bold">Test evaluator</h2>
            <form className="mt-4 grid gap-3" onSubmit={testPolicy}>
              <div className="grid gap-3 md:grid-cols-2">
                <Label>Action type<select name="actionType" className="min-h-10 rounded-lg border border-slate-300 px-3"><option>shell_command</option><option>file_edit</option><option>git_operation</option><option>deployment</option><option>database_change</option><option>mcp_tool_call</option></select></Label>
                <Label>Initial risk<select name="riskLevel" className="min-h-10 rounded-lg border border-slate-300 px-3"><option>low</option><option>medium</option><option>high</option><option>critical</option></select></Label>
              </div>
              <Label>Command/tool call<Input name="command" defaultValue="sudo rm -rf /tmp/demo" /></Label>
              <Label>Affected file paths<Textarea name="filePaths" placeholder="src/index.ts\n.env" /></Label>
              <Label>Files changed<Input name="filesChanged" type="number" min={0} defaultValue={0} /></Label>
              <Button>Evaluate</Button>
            </form>
            {testResult ? (
              <div className="mt-4 rounded-xl bg-slate-50 p-4">
                <div className="flex gap-2"><Badge tone={testResult.decision === "deny" ? "red" : testResult.decision === "require_approval" ? "yellow" : "green"}>{testResult.decision}</Badge><RiskBadge level={testResult.riskLevel} /></div>
                <pre className="mt-3 text-sm">{JSON.stringify(testResult, null, 2)}</pre>
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}
