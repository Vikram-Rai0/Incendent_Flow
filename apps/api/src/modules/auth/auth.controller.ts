import { Request, Response } from "express";
import {
  changeAdminPasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerAdminSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth.schemas";
import {
  changeAdminPassword,
  loginUser,
  logoutUser,
  refreshAccessToken,
  registerAdmin,
  registerUser,
  requestPasswordReset,
  resetPassword,
} from "./auth.service";
import { passwordResetMailConfigured } from "./mailer";

export async function registerHandler(req: Request, res: Response) {
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const { email, password, name } = parsed.data;
  const result = await registerUser(email, password, name);

  if (result.outcome === "conflict") {
    return res
      .status(409)
      .json({ error: "An account with this email already exists" });
  }

  // Never send passwordHash back, even hashed
  const { passwordHash, ...safeUser } = result.user;
  return res.status(201).json({ user: safeUser });
}

async function handleLogin(req: Request, res: Response, requiredRole?: "ADMIN") {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const { email, password } = parsed.data;
  const result = await loginUser(email, password, requiredRole);

  if (result.outcome === "invalid") {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  // Refresh token goes in an httpOnly cookie - never accessible to JS, never in the JSON body
  setRefreshCookie(res, result.refreshToken);

  const { passwordHash, ...safeUser } = result.user;
  return res
    .status(200)
    .json({ accessToken: result.accessToken, user: safeUser });
}

export function loginHandler(req: Request, res: Response) {
  return handleLogin(req, res);
}

export function adminLoginHandler(req: Request, res: Response) {
  return handleLogin(req, res, "ADMIN");
}

function setRefreshCookie(res: Response, refreshToken: string) {
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}



export async function refreshHandler(req: Request, res: Response) {
  const refreshToken = req.cookies?.refreshToken;

  if (!refreshToken) {
    return res.status(401).json({ error: "No refresh token" });
  }

  const result = await refreshAccessToken(refreshToken);

  if (result.outcome === "invalid") {
    return res.status(401).json({ error: "Invalid or expired refresh token" });
  }

  const { passwordHash, ...safeUser } = result.user;
  return res.status(200).json({ accessToken: result.accessToken, user: safeUser });
}

export async function logoutHandler(req: Request, res: Response) {
  // Bump tokenVersion — invalidates all existing access tokens
  if (req.user?.id) {
    await logoutUser(req.user.id);
  }

  // Clear the refresh cookie
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
  });

  return res.status(200).json({ message: "Logged out" });
}

const RESET_ACCEPTED = {
  message: "If an account exists for that email, a reset link is on its way.",
};

export async function forgotPasswordHandler(req: Request, res: Response) {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  if (!passwordResetMailConfigured()) {
    return res.status(503).json({ error: "Password reset email is not configured" });
  }

  await requestPasswordReset(parsed.data.email);
  return res.status(200).json(RESET_ACCEPTED);
}

export async function resetPasswordHandler(req: Request, res: Response) {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const result = await resetPassword(parsed.data.token, parsed.data.password);
  if (result.outcome === "invalid") {
    return res.status(400).json({ error: "This reset link is invalid or has expired" });
  }

  return res.status(200).json({ message: "Password updated. Sign in with the new password." });
}

export async function changeAdminPasswordHandler(req: Request, res: Response) {
  const parsed = changeAdminPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const result = await changeAdminPassword(
    req.user!.id,
    parsed.data.currentPassword,
    parsed.data.newPassword,
  );
  if (result.outcome === "not_admin") {
    return res.status(403).json({ error: "Admin access required" });
  }
  if (result.outcome === "invalid_current_password") {
    return res.status(403).json({ error: "Current password is incorrect" });
  }
  if (result.outcome === "conflict") {
    return res.status(409).json({ error: "The account changed at the same time. Refresh and retry." });
  }

  setRefreshCookie(res, result.refreshToken);
  return res.status(200).json({ accessToken: result.accessToken, user: result.user });
}

export async function registerAdminHandler(req: Request, res: Response) {
  const parsed = registerAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const { email, password, name, inviteCode } = parsed.data;
  const result = await registerAdmin(email, password, name, inviteCode);

  if (result.outcome === "unavailable") {
    return res.status(503).json({ error: "Admin registration is not available" });
  }
  if (result.outcome === "invalid_invite") {
    return res.status(403).json({ error: "Invalid invite code" });
  }
  if (result.outcome === "conflict") {
    return res.status(409).json({ error: "An account with this email already exists" });
  }

  const { passwordHash, ...safeUser } = result.user;
  return res.status(201).json({ user: safeUser });
}