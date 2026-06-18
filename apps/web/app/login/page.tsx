"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "../../lib/api";
import { Button, Card, Input, Label, PageHeader } from "../../components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") })
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Sign in" description="Use demo@agentdock.local / password123! after seeding." />
      <Card>
        <form className="grid gap-4" onSubmit={submit}>
          <Label>
            Email
            <Input name="email" type="email" autoComplete="email" required defaultValue="demo@agentdock.local" />
          </Label>
          <Label>
            Password
            <Input name="password" type="password" autoComplete="current-password" required defaultValue="password123!" />
          </Label>
          {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
          <Button disabled={loading}>{loading ? "Signing in…" : "Sign in"}</Button>
          <p className="text-sm text-slate-600">
            New here? <Link className="font-semibold text-blue-700" href="/register">Create an account</Link>
          </p>
        </form>
      </Card>
    </div>
  );
}
