"use client";

import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "../../../hooks/useAuth";
import { adminSettingsApi } from "../../../lib/api";

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return Math.min(score, 4);
}

export default function AdminSettingsPage() {
  const { user, accessToken, setAuth } = useAuth();
  const router = useRouter();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") {
      router.replace("/dashboard");
    }
  }, [router, user]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);

  if (!user || user.role !== "ADMIN") return null;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileBusy(true);
    setProfileError("");
    setProfileSuccess("");
    try {
      if (!accessToken) throw new Error("Your session has expired. Sign in again.");
      const result = await adminSettingsApi.updateProfile(name, email);
      setAuth(result.user, accessToken);
      setProfileSuccess("Profile updated.");
    } catch (error) {
      setProfileError(messageFromError(error));
    } finally {
      setProfileBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setPasswordBusy(true);
    try {
      const result = await adminSettingsApi.changePassword(currentPassword, newPassword);
      setAuth(result.user, result.accessToken);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Password changed. Other active sessions have been signed out.");
    } catch (error) {
      setPasswordError(messageFromError(error));
    } finally {
      setPasswordBusy(false);
    }
  }

  const profileChanged = name !== (user.name ?? "") || email !== (user.email ?? "");
  const strength = passwordStrength(newPassword);
  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong"][strength];
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">Administration</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Account settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage your administrator profile and sign-in security.</p>
        </div>
        <span className="badge badge-dot" style={{ "--badge": "var(--ok)" } as CSSProperties}>Active admin</span>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-5">
          <section className="panel overflow-hidden">
            <div className="panel-head">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-md bg-primary/10 text-primary">
                  <UserRound className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 className="panel-title text-base">Profile</h2>
                  <p className="text-xs text-muted-foreground">Identity details shown across IncidentFlow</p>
                </div>
              </div>
            </div>
            <form className="panel-body space-y-5" onSubmit={saveProfile}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-foreground">Full name</span>
                  <span className="relative block">
                    <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <input
                      className="field pl-9"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      autoComplete="name"
                      maxLength={100}
                      required
                    />
                  </span>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-foreground">Email address</span>
                  <span className="relative block">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <input
                      className="field pl-9"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                  </span>
                </label>
              </div>

              {profileError && (
                <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{profileError}</p>
              )}
              {profileSuccess && (
                <p role="status" className="flex items-center gap-2 rounded-md border border-ok/30 bg-ok/10 px-3 py-2 text-sm text-ok">
                  <Check className="h-4 w-4" aria-hidden /> {profileSuccess}
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-2 border-t border-hairline pt-4">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!profileChanged || profileBusy}
                  onClick={() => {
                    setName(user.name);
                    setEmail(user.email);
                    setProfileError("");
                    setProfileSuccess("");
                  }}
                >
                  Reset
                </button>
                <button type="submit" className="btn btn-primary" aria-busy={profileBusy} disabled={profileBusy || !profileChanged}>
                  {profileBusy ? "Saving…" : "Save profile"}
                </button>
              </div>
            </form>
          </section>

          <section className="panel overflow-hidden">
            <div className="panel-head">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-md bg-primary/10 text-primary">
                  <LockKeyhole className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 className="panel-title text-base">Password</h2>
                  <p className="text-xs text-muted-foreground">Update your sign-in credentials</p>
                </div>
              </div>
            </div>
            <form className="panel-body space-y-5" onSubmit={changePassword}>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Current password</span>
                <span className="relative block">
                  <input
                    className="field pr-11"
                    type={showCurrentPassword ? "text" : "password"}
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button type="button" className="btn btn-ghost btn-icon absolute right-0.5 top-0.5 h-10 min-h-10" onClick={() => setShowCurrentPassword((shown) => !shown)} aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}>
                    {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-foreground">New password</span>
                  <span className="relative block">
                    <input
                      className="field pr-11"
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={200}
                      required
                    />
                    <button type="button" className="btn btn-ghost btn-icon absolute right-0.5 top-0.5 h-10 min-h-10" onClick={() => setShowNewPassword((shown) => !shown)} aria-label={showNewPassword ? "Hide new password" : "Show new password"}>
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-foreground">Confirm password</span>
                  <span className="relative block">
                    <input
                      className="field pr-11"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={200}
                      aria-invalid={confirmPassword.length > 0 && !passwordsMatch}
                      required
                    />
                    <button type="button" className="btn btn-ghost btn-icon absolute right-0.5 top-0.5 h-10 min-h-10" onClick={() => setShowConfirmPassword((shown) => !shown)} aria-label={showConfirmPassword ? "Hide confirmed password" : "Show confirmed password"}>
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                  {confirmPassword && (
                    <span className={`block text-xs ${passwordsMatch ? "text-ok" : "text-destructive"}`}>
                      {passwordsMatch ? "Passwords match" : "Passwords do not match"}
                    </span>
                  )}
                </label>
              </div>

              {newPassword && (
                <div aria-label={`Password strength: ${strengthLabel}`}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Password strength</span>
                    <span className="font-medium text-foreground">{strengthLabel}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((level) => (
                      <span key={level} className={`h-1.5 rounded-full ${level <= strength ? (strength >= 3 ? "bg-ok" : "bg-sev3") : "bg-border"}`} />
                    ))}
                  </div>
                </div>
              )}

              {passwordError && (
                <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{passwordError}</p>
              )}
              {passwordSuccess && (
                <p role="status" className="flex items-center gap-2 rounded-md border border-ok/30 bg-ok/10 px-3 py-2 text-sm text-ok">
                  <Check className="h-4 w-4" aria-hidden /> {passwordSuccess}
                </p>
              )}

              <div className="flex justify-end border-t border-hairline pt-4">
                <button type="submit" className="btn btn-primary" aria-busy={passwordBusy} disabled={passwordBusy}>
                  {passwordBusy ? "Changing…" : "Change password"}
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-6">
          <section className="panel overflow-hidden">
            <div className="h-20 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent" />
            <div className="-mt-8 px-5 pb-5">
              <span className="grid h-16 w-16 place-items-center rounded-full border-4 border-surface bg-primary text-xl font-semibold text-primary-foreground">
                {(user.name || user.email).slice(0, 1).toUpperCase()}
              </span>
              <h2 className="mt-3 truncate text-base font-semibold text-foreground">{user.name}</h2>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{user.email}</p>
            </div>
          </section>

          <section className="panel p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-ok" aria-hidden />
              <h2 className="text-sm font-semibold text-foreground">Session security</h2>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Changing your password signs out other active sessions and protects against credential reuse.
            </p>
          </section>
        </aside>
      </div>
    </main>
  );
}
