import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgentDock",
  description: "Human-in-the-loop control plane for AI coding agents"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur">
          <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3" aria-label="Primary">
            <Link href="/dashboard" className="text-lg font-black tracking-tight text-slate-950">
              AgentDock
            </Link>
            <div className="flex items-center gap-2 text-sm">
              <Link className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100" href="/dashboard">
                Dashboard
              </Link>
              <Link className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100" href="/login">
                Login
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
