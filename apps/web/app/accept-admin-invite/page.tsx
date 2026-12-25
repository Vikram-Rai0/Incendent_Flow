"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AuthShell, { errorBoxClass, inputClass, labelClass, primaryButtonClass } from "@/components/auth/authShell";
import { authApi } from "@/lib/api";

export default function AcceptAdminInvitePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) setError("This administrator invitation is missing a token.");
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      await authApi.acceptAdminInvite(token, name, password);
      router.push("/login");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not accept the invitation.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Create administrator account" subtitle="Use this secure invitation once." activeTab="none">
      {error && <div role="alert" className={errorBoxClass}>{error}</div>}
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <div className="space-y-1.5">
          <label htmlFor="name" className={labelClass}>Full name</label>
          <input id="name" value={name} onChange={(event) => setName(event.target.value)} required className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="password" className={labelClass}>Password</label>
          <input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} className={inputClass} />
        </div>
        <button type="submit" disabled={loading || !token} className={primaryButtonClass}>
          {loading ? "Creating account..." : "Create admin account"}
        </button>
      </form>
    </AuthShell>
  );
}
