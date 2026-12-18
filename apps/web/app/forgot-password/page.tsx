"use client";

import { useState } from "react";
import Link from "next/link";
import AuthShell, { errorBoxClass, inputClass, labelClass, noteBoxClass, primaryButtonClass } from "@/components/auth/authShell";
import { authApi } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await authApi.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send a reset link");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We will email a one-time link if an account exists for this address."
      activeTab="none"
    >
      {error && (
        <div role="alert" className={errorBoxClass}>
          {error}
        </div>
      )}

      {sent ? (
        <div className={noteBoxClass}>
          If an account exists for that email, a reset link is on its way. The link works once and expires in 30 minutes.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className={labelClass}>
              Work email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              autoComplete="email"
              required
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={loading} className={primaryButtonClass}>
            {loading ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
