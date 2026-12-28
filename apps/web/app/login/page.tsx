// The login page — first thing a user sees if not authenticated

"use client"; // This page needs interactivity (form, state) so it must be a Client Component

import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { useDelayedLoading } from "@/hooks/useDelayedLoading";
import AuthShell, {
  errorBoxClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "@/components/auth/authShell";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();

  // Form field values
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // UI states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false); // visual toggle only
  const showSpinner = useDelayedLoading(loading, 3000);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); // prevent browser's default form submission
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      await login(email, password);
      // login() handles the redirect to /incidents on success
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        const body = err.body as { code?: string } | undefined;
        if (body?.code === "EMAIL_NOT_VERIFIED") {
          router.push(`/register/verify?email=${encodeURIComponent(email)}`);
          return;
        }
      }
      // Show the error message from the API (e.g. "Invalid email or password")
      setError(
        err instanceof Error
          ? err.message === "Failed to fetch"
            ? "Unable to connect. Check your network and try again."
            : err.message
          : "Login failed",
      );
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Sign in to your workspace"
      subtitle="Welcome back. Enter your details below."
      activeTab="signin"
    >
      {/* Error message */}
      {error && (
        <div role="alert" className={errorBoxClass}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        {/* Email field */}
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

        {/* Password field */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className={labelClass}>
              Password
            </label>
            <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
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

        {/* Submit button */}
        <button
          type="submit"
          disabled={loading}
          aria-busy={showSpinner}
          className={`${primaryButtonClass} mt-0.5`}
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>

      {/* Link to register */}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to IncidentFlow?{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
