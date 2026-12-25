"use client";

import { useEffect, useState } from "react";
import { authApi } from "@/lib/api";
import AuthShell, { errorBoxClass, inputClass, labelClass, primaryButtonClass } from "@/components/auth/authShell";

export default function SetupPage() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [setupToken, setSetupToken] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    authApi.setupStatus().then((status) => setAvailable(status.required)).catch(() => setAvailable(false));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authApi.setup(setupToken, email, password, name);
      setComplete(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Setup failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Set up IncidentFlow" subtitle="Create the first administrator account." activeTab="signin">
      {available === false && <div className={errorBoxClass}>Setup is no longer available.</div>}
      {available && (
        <>
          {error && <div role="alert" className={errorBoxClass}>{error}</div>}
          {complete ? (
            <p className="mt-6 text-sm">Administrator created. You can now <a className="font-medium text-primary" href="/login">sign in</a>.</p>
          ) : (
            <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
              <div className="space-y-1.5"><label className={labelClass} htmlFor="token">Setup token</label><input id="token" type="password" className={inputClass} value={setupToken} onChange={(e) => setSetupToken(e.target.value)} required /></div>
              <div className="space-y-1.5"><label className={labelClass} htmlFor="name">Name</label><input id="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required /></div>
              <div className="space-y-1.5"><label className={labelClass} htmlFor="email">Email</label><input id="email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              <div className="space-y-1.5"><label className={labelClass} htmlFor="password">Password</label><input id="password" type="password" minLength={12} className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
              <button className={primaryButtonClass} disabled={loading}>{loading ? "Creating..." : "Create administrator"}</button>
            </form>
          )}
        </>
      )}
    </AuthShell>
  );
}
