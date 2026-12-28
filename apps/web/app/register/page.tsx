// New account registration page

"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { authApi } from "@/lib/api";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useDelayedLoading } from "@/hooks/useDelayedLoading";
import AuthShell, {
  errorBoxClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "@/components/auth/authShell";

export default function RegisterPage() {
  const { register, verifyEmail } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false); // visual toggle only
  const [submitted, setSubmitted] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [code, setCode] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const showSpinner = useDelayedLoading(loading, 3000);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      await register(email, password, name);
      setSubmitted(true);
      setResent(false);
      setResendSeconds(60);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message === "Failed to fetch"
            ? "Unable to connect. Check your network and try again."
            : err.message
          : "Registration failed",
      );
    } finally {
      setLoading(false);
    }
  }

  async function resendVerification() {
    if (resending || resendSeconds > 0) return;
    setResending(true);
    setError(null);
    setResent(false);
    try {
      await authApi.resendVerification(email);
      setResent(true);
      setResendSeconds(60);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message === "Failed to fetch"
            ? "Unable to connect. Check your network and try again."
            : err.message
          : "Could not resend verification email",
      );
    } finally {
      setResending(false);
    }
  }

  async function handleVerify(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      await verifyEmail(email, code);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message === "Failed to fetch"
            ? "Unable to connect. Check your network and try again."
            : err.message
          : "Verification failed",
      );
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Create your workspace account"
      subtitle="Get started in under a minute."
      activeTab="signup"
    >
      {error && (
        <div role="alert" className={errorBoxClass}>
          {error}
        </div>
      )}

      {submitted && (
        <div className="mt-6 rounded-md border border-primary/30 bg-primary/5 p-4 text-sm">
          <p>Enter the 6-digit code sent to <strong>{email}</strong>. It expires in 10 minutes.</p>
          {resent && <p className="mt-2 text-primary">A new verification code has been sent.</p>}
          <form onSubmit={handleVerify} className="mt-4 space-y-3">
            <input
              aria-label="6-digit verification code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              required
              className={`${inputClass} text-center text-2xl tracking-[0.4em]`}
            />
            <button type="submit" disabled={loading || code.length !== 6} aria-busy={showSpinner} className={primaryButtonClass}>
              {loading ? "Verifying..." : "Verify email"}
            </button>
          </form>
          <button
            type="button"
            onClick={resendVerification}
            disabled={resending || resendSeconds > 0}
            aria-busy={resending}
            className="mt-3 font-medium text-primary hover:underline disabled:opacity-60"
          >
            {resending
              ? "Sending..."
              : resendSeconds > 0
                ? `Resend code in ${resendSeconds}s`
                : "Resend code"}
          </button>
        </div>
      )}

      {!submitted && <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <div className="space-y-1.5">
          <label htmlFor="name" className={labelClass}>
            Full name
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Johnson"
            autoComplete="name"
            required
            className={inputClass}
          />
        </div>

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

        <div className="space-y-1.5">
          <label htmlFor="password" className={labelClass}>
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 12 characters"
              autoComplete="new-password"
              required
              minLength={12}
              className={`${inputClass} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          aria-busy={showSpinner}
          className={`${primaryButtonClass} mt-0.5`}
        >
          {loading ? "Creating account..." : "Create account"}
        </button>
      </form>}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
