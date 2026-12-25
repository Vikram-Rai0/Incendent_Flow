import { Request, Response } from "express";
import { z } from "zod";
import { createAdminInvitation, verifyAdminPassword } from "../auth/auth.service";
import {
  assignUserToIncident,
  deleteUser,
  getAllUsers,
  removeUserFromIncidentMembership,
  updateUser,
} from "./user.service";

const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().max(254).optional(),
  role: z.enum(["ADMIN", "RESPONDER"]).optional(),
  active: z.boolean().optional(),
  password: z.string().min(1).max(200).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one profile or account status field is required",
}).refine((value) => value.password === undefined || value.active === false, {
  message: "Admin password is only accepted when disabling an account",
  path: ["password"],
});

const assignIncidentSchema = z.object({
  incidentId: z.string().uuid(),
}).strict();

const deleteUserSchema = z.object({
  password: z.string().min(1).max(200),
}).strict();

const adminInvitationSchema = z.object({
  email: z.string().trim().email().max(254),
}).strict();

export async function createAdminInvitationHandler(req: Request, res: Response) {
  const parsed = adminInvitationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const result = await createAdminInvitation(parsed.data.email, req.user!.id);
  if (result.outcome === "email_conflict") {
    return res.status(409).json({ error: "An account with this email already exists" });
  }
  if (result.outcome === "mail_not_configured") {
    return res.status(503).json({ error: "Admin invitation email is not configured" });
  }
  return res.status(201).json({ message: "Administrator invitation sent" });
}

const adminProfileSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
}).strict();

const adminUserListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  role: z.enum(["ADMIN", "RESPONDER"]).optional(),
  status: z.enum(["active", "disabled"]).optional(),
  sort: z.enum(["name", "role", "status"]).default("name"),
  direction: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
}).strict();

function hasUserChange(value: z.infer<typeof updateUserSchema>) {
  return value.name !== undefined ||
    value.email !== undefined ||
    value.role !== undefined ||
    value.active !== undefined;
}

export async function listUsersHandler(req: Request, res: Response) {
  const parsed = adminUserListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid query", details: parsed.error.flatten() });
  }
  const result = await getAllUsers(parsed.data);
  return res.status(200).json(result);
}

export async function updateUserHandler(req: Request, res: Response) {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const { password, ...changes } = parsed.data;
  if (!hasUserChange(changes)) {
    return res.status(400).json({ error: "At least one profile or account status field is required" });
  }
  if (changes.active === false) {
    if (!password) return res.status(400).json({ error: "Admin password confirmation is required" });
    const verification = await verifyAdminPassword(req.user!.id, password);
    if (verification.outcome !== "verified") {
      return res.status(403).json({ error: "Admin password is incorrect" });
    }
  }

  const result = await updateUser(String(req.params.userId), req.user!.id, changes);
  if (result.outcome === "not_found") return res.status(404).json({ error: "User not found" });
  if (result.outcome === "self_protected") {
    return res.status(409).json({ error: "You cannot disable or demote your own account" });
  }
  if (result.outcome === "last_admin") {
    return res.status(409).json({ error: "At least one active admin account must remain" });
  }
  if (result.outcome === "email_conflict") {
    return res.status(409).json({ error: "An account with this email already exists" });
  }
  if (result.outcome === "conflict") {
    return res.status(409).json({ error: "The account changed at the same time. Refresh and try again." });
  }
  return res.status(200).json({ user: result.user });
}

export async function deleteUserHandler(req: Request, res: Response) {
  const parsed = deleteUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const verification = await verifyAdminPassword(req.user!.id, parsed.data.password);
  if (verification.outcome !== "verified") {
    return res.status(403).json({ error: "Admin password is incorrect" });
  }

  const result = await deleteUser(String(req.params.userId), req.user!.id);
  if (result.outcome === "not_found") return res.status(404).json({ error: "User not found" });
  if (result.outcome === "self_protected") {
    return res.status(409).json({ error: "You cannot delete your own account" });
  }
  if (result.outcome === "last_admin") {
    return res.status(409).json({ error: "At least one active admin account must remain" });
  }
  if (result.outcome === "last_responder") {
    return res.status(409).json({
      error: "Assign another responder to each incident before deleting this account",
    });
  }
  if (result.outcome === "conflict") {
    return res.status(409).json({ error: "The account changed at the same time. Refresh and try again." });
  }
  return res.status(200).json({ message: "User deleted" });
}

export async function updateAdminProfileHandler(req: Request, res: Response) {
  const parsed = adminProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const result = await updateUser(req.user!.id, req.user!.id, parsed.data);
  if (result.outcome === "not_found") return res.status(404).json({ error: "User not found" });
  if (result.outcome === "email_conflict") {
    return res.status(409).json({ error: "An account with this email already exists" });
  }
  if (result.outcome === "conflict") {
    return res.status(409).json({ error: "The account changed at the same time. Refresh and retry." });
  }
  if (result.outcome === "self_protected" || result.outcome === "last_admin") {
    return res.status(409).json({ error: "This profile cannot change the account's admin safeguards" });
  }
  return res.status(200).json({
    user: {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
    },
  });
}

export async function assignUserToIncidentHandler(req: Request, res: Response) {
  const parsed = assignIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
  }

  const result = await assignUserToIncident(parsed.data.incidentId, req.user!.id, String(req.params.userId));
  if (result.outcome === "incident_not_found") {
    return res.status(404).json({ error: "Incident not found" });
  }
  if (result.outcome === "archived_incident") {
    return res.status(409).json({ error: "Archived incidents cannot accept new responders" });
  }
  if (result.outcome === "user_not_found") {
    return res.status(404).json({ error: "Active user not found" });
  }
  if (result.outcome === "already_member") {
    return res.status(200).json({ message: "User is already assigned to this incident" });
  }
  return res.status(201).json({ message: "User assigned to incident" });
}

export async function removeUserFromIncidentHandler(req: Request, res: Response) {
  const result = await removeUserFromIncidentMembership(
    String(req.params.incidentId),
    req.user!.id,
    String(req.params.userId),
  );
  if (result.outcome === "incident_not_found") {
    return res.status(404).json({ error: "Incident not found" });
  }
  if (result.outcome === "not_member") {
    return res.status(404).json({ error: "User is not assigned to this incident" });
  }
  if (result.outcome === "last_responder") {
    return res.status(409).json({ error: "An incident must have at least one responder" });
  }
  if (result.outcome === "conflict") {
    return res.status(409).json({ error: "The incident membership changed at the same time. Refresh and retry." });
  }
  return res.status(200).json({ message: "User removed from incident" });
}