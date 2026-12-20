"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../../hooks/useAuth";
import { adminSettingsApi } from "../../../lib/api";

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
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

  useEffect(() => {
    if (!user || user.role !== "ADMIN") {
      router.replace("/dashboard");
    }
  }, [router, user]);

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

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
      <header>
        <p className="text-sm font-medium text-primary">Administration</p>
        <h1 className="mt-1 text-2xl font-semibold text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Update your admin profile and password.</p>
      </header>

      <section className="panel space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Profile</h2>
          <p className="mt-1 text-sm text-muted-foreground">These details are shown to other incident responders.</p>
        </div>
        <form className="space-y-4" onSubmit={saveProfile}>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Name</span>
            <input
              className="input w-full"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              maxLength={100}
              required
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Email</span>
            <input
              className="input w-full"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              maxLength={254}
              required
            />
          </label>
          {profileError && <p role="alert" className="text-sm text-destructive">{profileError}</p>}
          {profileSuccess && <p role="status" className="text-sm text-ok">{profileSuccess}</p>}
          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={profileBusy}>
              {profileBusy ? "Saving..." : "Save profile"}
            </button>
          </div>
        </form>
      </section>

      <section className="panel space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Change password</h2>
          <p className="mt-1 text-sm text-muted-foreground">Your current password is required. Other sessions are revoked after the change.</p>
        </div>
        <form className="space-y-4" onSubmit={changePassword}>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Current password</span>
            <input
              className="input w-full"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>New password</span>
            <input
              className="input w-full"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={200}
              required
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Confirm new password</span>
            <input
              className="input w-full"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={200}
              required
            />
          </label>
          {passwordError && <p role="alert" className="text-sm text-destructive">{passwordError}</p>}
          {passwordSuccess && <p role="status" className="text-sm text-ok">{passwordSuccess}</p>}
          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={passwordBusy}>
              {passwordBusy ? "Changing..." : "Change password"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
