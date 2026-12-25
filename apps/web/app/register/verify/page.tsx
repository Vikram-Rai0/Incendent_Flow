"use client";

import { useState } from "react";
import { authApi } from "@/lib/api";
import AuthShell, { errorBoxClass, inputClass, labelClass, primaryButtonClass } from "@/components/auth/authShell";

export default function VerifyEmailPage() {
  const [token] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
  });
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);


  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authApi.verifyEmail(token, password);
      setComplete(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Verify your email" subtitle="Enter your password again to finish signup." activeTab="signup">
      {error && <div role="alert" className={errorBoxClass}>{error}</div>}
      {complete ? (
        <p className="mt-6 text-sm">Your account is verified. <a className="font-medium text-primary" href="/login">Sign in</a>.</p>
      ) : (
        <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
          <div className="space-y-1.5"><label className={labelClass} htmlFor="password">Password</label><input id="password" type="password" minLength={12} className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <button className={primaryButtonClass} disabled={loading || !token}>{loading ? "Verifying..." : "Verify account"}</button>
        </form>
      )}
    </AuthShell>
  );
}
