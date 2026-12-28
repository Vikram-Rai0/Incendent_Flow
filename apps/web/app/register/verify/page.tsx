"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { authApi } from "@/lib/api";
import AuthShell, { errorBoxClass, inputClass, labelClass, primaryButtonClass } from "@/components/auth/authShell";

export default function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const { verifyEmail } = useAuth();
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(60);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);


  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await verifyEmail(email, code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (resendSeconds > 0) return;
    setResending(true);
    setError(null);
    try {
      await authApi.resendVerification(email);
      setResendSeconds(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend verification code");
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell title="Verify your email" subtitle="Enter the 6-digit code sent to your email." activeTab="signup">
      {error && <div role="alert" className={errorBoxClass}>{error}</div>}
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <div className="space-y-1.5">
          <label className={labelClass} htmlFor="email">Email</label>
          <input id="email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <label className={labelClass} htmlFor="code">6-digit code</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} className={`${inputClass} text-center text-2xl tracking-[0.4em]`} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} required />
        </div>
        <button className={primaryButtonClass} disabled={loading || code.length !== 6}>{loading ? "Verifying..." : "Verify account"}</button>
      </form>
      <button
        type="button"
        onClick={resendCode}
        disabled={resending || resendSeconds > 0}
        className="mt-4 w-full text-center text-sm font-medium text-primary hover:underline disabled:opacity-60"
      >
        {resending
          ? "Sending..."
          : resendSeconds > 0
            ? `Resend code in ${resendSeconds}s`
            : "Resend code"}
      </button>
    </AuthShell>
  );
}
