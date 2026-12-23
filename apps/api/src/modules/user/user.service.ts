import { Prisma, Role } from "@prisma/client";
import { prisma } from "../../db/prisma";
import {
  broadcastToIncident,
  disconnectUserSockets,
  removeUserFromIncidentRoom,
} from "../../realtime/broadcaster";
import { recordTimelineEvent } from "../incidents/timeline.service";
import {
  addUserToIncident,
  publishReleasedTasks,
  releaseClaimedTasks,
  removeUserFromIncident,
} from "../incidents/incidents.service";

const ADMIN_USER_PAGE_SIZE = 15;

export type AdminUserListQuery = {
  search?: string;
  role?: Role;
  status?: "active" | "disabled";
  sort: "name" | "role" | "status";
  direction: "asc" | "desc";
  page: number;
};

export async function getAllUsers(query: AdminUserListQuery) {
  const where: Prisma.UserWhereInput = {};
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { email: { contains: query.search, mode: "insensitive" } },
    ];
  }
  if (query.role) where.role = query.role;
  if (query.status === "active") where.disabledAt = null;
  else if (query.status === "disabled") where.disabledAt = { not: null };

  const total = await prisma.user.count({ where });
  const page = Math.min(query.page, Math.max(1, Math.ceil(total / ADMIN_USER_PAGE_SIZE)));
  let primaryOrder: Prisma.UserOrderByWithRelationInput;
  switch (query.sort) {
    case "name":
      primaryOrder = { name: query.direction };
      break;
    case "role":
      primaryOrder = { role: query.direction };
      break;
    case "status":
      primaryOrder = {
        disabledAt: {
          sort: query.direction,
          nulls: query.direction === "asc" ? "first" : "last",
        },
      };
      break;
    default:
      throw new Error("Unsupported admin user sort field");
  }

  const users = await prisma.user.findMany({
    where,
    skip: (page - 1) * ADMIN_USER_PAGE_SIZE,
    take: ADMIN_USER_PAGE_SIZE,
    orderBy: [primaryOrder, { id: "asc" }],
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      disabledAt: true,
      createdAt: true,
      incidentResponders: {
        where: { leftAt: null },
        orderBy: { joinedAt: "asc" },
        select: {
          joinedAt: true,
          incident: {
            select: { id: true, title: true, severity: true, status: true },
          },
        },
      },
    },
  });

  return { users, total, page, pageSize: ADMIN_USER_PAGE_SIZE };
}

export async function updateUser(
  userId: string,
  actorId: string,
  input: { name?: string; email?: string; role?: Role; active?: boolean },
) {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id: userId } });
      if (!current) return { outcome: "not_found" as const };

      const roleChanged = input.role !== undefined && input.role !== current.role;
      const activeChanged =
        input.active !== undefined && input.active !== (current.disabledAt === null);
      const losesAdmin =
        current.role === "ADMIN" &&
        !current.disabledAt &&
        ((input.role !== undefined && input.role !== "ADMIN") || input.active === false);

      if (userId === actorId && (roleChanged && input.role !== "ADMIN" || input.active === false)) {
        return { outcome: "self_protected" as const };
      }

      if (losesAdmin) {
        const adminCount = await tx.user.count({ where: { role: "ADMIN", disabledAt: null } });
        if (adminCount <= 1) return { outcome: "last_admin" as const };
      }

      const data: Prisma.UserUpdateInput = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.active !== undefined ? { disabledAt: input.active ? null : new Date() } : {}),
        ...(roleChanged || activeChanged ? { tokenVersion: { increment: 1 } } : {}),
      };
      const user = await tx.user.update({ where: { id: userId }, data });
      const releasedTasks =
        activeChanged && input.active === false
          ? await releaseClaimedTasks(tx, userId)
          : [];
      return {
        outcome: "updated" as const,
        user: { id: user.id, email: user.email, name: user.name, role: user.role, disabledAt: user.disabledAt },
        revokeSessions: roleChanged || activeChanged,
        releasedTasks,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (result.outcome === "updated") {
      await publishReleasedTasks(actorId, result.releasedTasks);
      if (result.revokeSessions) await disconnectUserSockets(userId);
    }
    return result;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { outcome: "email_conflict" as const };
      if (error.code === "P2034") return { outcome: "conflict" as const };
    }
    throw error;
  }
}

export async function deleteUser(userId: string, actorId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, role: true, disabledAt: true },
    });
    if (!target) return { outcome: "not_found" as const };
    if (userId === actorId) return { outcome: "self_protected" as const };

    if (target.role === "ADMIN" && !target.disabledAt) {
      const adminCount = await tx.user.count({ where: { role: "ADMIN", disabledAt: null } });
      if (adminCount <= 1) return { outcome: "last_admin" as const };
    }

    const memberships = await tx.incidentResponder.findMany({
      where: { userId, leftAt: null },
      select: { incidentId: true },
    });
    for (const membership of memberships) {
      const activeCount = await tx.incidentResponder.count({
        where: { incidentId: membership.incidentId, leftAt: null },
      });
      if (activeCount <= 1) return { outcome: "last_responder" as const };
    }

    const releasedTasks = await releaseClaimedTasks(tx, userId);
    await tx.incident.updateMany({ where: { commanderId: userId }, data: { commanderId: null } });
    await tx.incidentResponder.deleteMany({ where: { userId } });
    await tx.user.delete({ where: { id: userId } });
    return { outcome: "deleted" as const, memberships, releasedTasks, userName: target.name };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { outcome: "conflict" as const };
    }
    throw error;
  });

  if (result.outcome === "deleted") {
    await publishReleasedTasks(actorId, result.releasedTasks);
    await disconnectUserSockets(userId);
    await Promise.all(result.memberships.map(async ({ incidentId }) => {
      await removeUserFromIncidentRoom(incidentId, userId);
      broadcastToIncident(incidentId, "responder:removed", { userId });
      await recordTimelineEvent(incidentId, "responder.removed", actorId, {
        userId,
        name: result.userName,
      });
    }));
  }
  return result;
}

export async function assignUserToIncident(incidentId: string, actorId: string, userId: string) {
  const [incident, user] = await Promise.all([
    prisma.incident.findUnique({ where: { id: incidentId }, select: { id: true, archivedAt: true } }),
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, disabledAt: true } }),
  ]);
  if (!incident) return { outcome: "incident_not_found" as const };
  if (incident.archivedAt) return { outcome: "archived_incident" as const };
  if (!user || user.disabledAt) return { outcome: "user_not_found" as const };

  return addUserToIncident(incidentId, actorId, user);
}

export async function removeUserFromIncidentMembership(incidentId: string, actorId: string, userId: string) {
  return removeUserFromIncident(incidentId, actorId, userId);
}