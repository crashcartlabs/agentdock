"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "../../lib/api";
import { Button, Card, Input, Label, PageHeader } from "../../components/ui";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await api("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: form.get("email"),
          name: form.get("name"),
          password: form.get("password"),
          organizationName: form.get("organizationName")
        })
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Create your AgentDock account" description="This MVP uses local email/password auth and secure HTTP-only session cookies." />
      <Card>
        <form className="grid gap-4" onSubmit={submit}>
          <Label>Name<Input name="name" required autoComplete="name" /></Label>
          <Label>Email<Input name="email" type="email" required autoComplete="email" /></Label>
          <Label>Organization<Input name="organizationName" required /></Label>
          <Label>Password<Input name="password" type="password" minLength={8} required autoComplete="new-password" /></Label>
          {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
          <Button disabled={loading}>{loading ? "Creating…" : "Create account"}</Button>
          <p className="text-sm text-slate-600">
            Already have an account? <Link className="font-semibold text-blue-700" href="/login">Sign in</Link>
          </p>
        </form>
      </Card>
    </div>
  );
}
