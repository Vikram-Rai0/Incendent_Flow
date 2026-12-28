// hooks/useAuth.ts
// This hook gives any component access to auth actions
// login, logout, register, and refreshSession

"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";
import { authApi } from "@/lib/api";
import { disconnectSocket } from "@/lib/socket";

export function useAuth() {
  const router = useRouter();

  // Read state from the store
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const setAuth = useAuthStore((state) => state.setAuth);
  const clearAuth = useAuthStore((state) => state.clearAuth);

  // Log the user in
  // Calls the API, saves the result to the store, redirects to incidents
  async function login(email: string, password: string) {
    const result = await authApi.login(email, password);
    setAuth(result.user, result.accessToken);
    router.push("/dashboard");
  }

  // Register creates a pending signup; verification completes account creation
  async function register(email: string, password: string, name: string) {
    return authApi.register(email, password, name);
  }

  async function verifyEmail(email: string, code: string) {
    const result = await authApi.verifyEmail(email, code);
    setAuth(result.user, result.accessToken);
    router.push("/dashboard");
  }

  // Log the user out
  // Calls the API (which clears the cookie), clears the store, redirects to login
  async function logout() {
    try {
      await authApi.logout();
    } catch {
      // Even if the API call fails, still clear local state
    }
    disconnectSocket();
    clearAuth();
    router.push("/login");
  }

  // Called on page load to silently restore the session
  // Uses the httpOnly refresh cookie — user never sees a login screen
  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const result = await authApi.refresh();
      setAuth(result.user, result.accessToken);
      return true; // session restored
    } catch {
      clearAuth();
      return false; // no valid session, user needs to login
    }
  }, [clearAuth, setAuth]);

  return {
    user,
    accessToken,
    isAuthenticated,
    setAuth,
    login,
    register,
    verifyEmail,
    logout,
    refreshSession,
  };
}