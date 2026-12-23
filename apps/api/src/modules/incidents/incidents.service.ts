// incidents.service.ts
// All incident business logic. Every state change saves to the database,
// then broadcasts to the incident room.

import { IncidentStatus, Prisma, Severity } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { isValidTransition, getAllowedTransitions } from "./incident.statemachine";
import {
  broadcastNotificationToIncident,
  broadcastToIncident,
  removeUserFromIncidentRoom,
} from "../../realtime/broadcaster";
import { recordTimelineEvent } from "./timeline.service";
import { loadActors, toActor, withActor } from "./actors";




export async function createIncident(
  title: string,
  description: string,
  severity: Severity,
  createdBy: string
) {
  const incident = await prisma.incident.create({
    data: {
      title,
      description,
      severity,
      createdBy,
      status: "DETECTED",
      // Nested create: the incident and its first responder are saved in ONE
      // database statement. An incident can never exist with nobody on it.
      responders: { create: { userId: createdBy } },
    },
  });

  await recordTimelineEvent(incident.id, "incident.created", createdBy, { title, severity });

  return incident;
}

async function publishAdminIncidentEvent(
  incidentId: string,
  commanderId: string | null,
  event: {
    id: string;
    createdAt: Date;
    type: string;
    incidentId: string;
    actorId: string | null;
    payload: Prisma.JsonValue;
  },
) {
  const eventWithActor = await withActor(event, commanderId);
  broadcastToIncident(incidentId, "timeline:created", { event: eventWithActor });
  await broadcastNotificationToIncident(incidentId, eventWithActor);
}

export async function updateAdminIncident(
  incidentId: string,
  actorId: string,
  input: { title?: string; description?: string; severity?: Severity },
) {
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.incident.findUnique({ where: { id: incidentId } });
    if (!current) return { outcome: "not_found" as const };
    if (current.createdBy !== actorId) return { outcome: "forbidden" as const };
    if (current.archivedAt) return { outcome: "archived" as const };

    const incident = await tx.incident.update({ where: { id: incidentId }, data: input });
    const event = await tx.timelineEvent.create({
      data: {
        incidentId,
        type: "incident.updated",
        actorId,
        payload: { fields: Object.keys(input) },
      },
    });
    return { outcome: "success" as const, incident, event, commanderId: current.commanderId };
  });

  if (result.outcome === "success") {
    const hydrated = await getIncident(incidentId);
    if (hydrated) {
      await publishAdminIncidentEvent(incidentId, result.commanderId, result.event);
      broadcastToIncident(incidentId, "incident:updated", { incident: hydrated });
      return { ...result, incident: hydrated };
    }
  }
  return result;
}

export async function setAdminIncidentArchived(
  incidentId: string,
  actorId: string,
  archived: boolean,
) {
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.incident.findUnique({ where: { id: incidentId } });
    if (!current) return { outcome: "not_found" as const };
    if ((current.archivedAt !== null) === archived) {
      return { outcome: "success" as const, incident: current, event: null, commanderId: current.commanderId };
    }

    const incident = await tx.incident.update({
      where: { id: incidentId },
      data: { archivedAt: archived ? new Date() : null },
    });
    const event = await tx.timelineEvent.create({
      data: {
        incidentId,
        type: archived ? "incident.archived" : "incident.restored",
        actorId,
      },
    });
    return { outcome: "success" as const, incident, event, commanderId: current.commanderId };
  });

  if (result.outcome === "success") {
    const hydrated = await getIncident(incidentId);
    if (hydrated) {
      if (result.event) {
        await publishAdminIncidentEvent(incidentId, result.commanderId, result.event);
      }
      broadcastToIncident(incidentId, "incident:updated", { incident: hydrated });
      return { ...result, incident: hydrated };
    }
  }
  return result;
}

export async function deleteAdminIncident(incidentId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.incident.findUnique({ where: { id: incidentId }, select: { id: true } });
      if (!current) return { outcome: "not_found" as const };

      const [tasks, responders, comments, decisions, timelineEvents] = await Promise.all([
        tx.task.count({ where: { incidentId } }),
        tx.incidentResponder.count({ where: { incidentId } }),
        tx.comment.count({ where: { incidentId } }),
        tx.decision.count({ where: { incidentId } }),
        tx.timelineEvent.count({ where: { incidentId } }),
      ]);
      if (tasks + responders + comments + decisions + timelineEvents > 0) {
        return { outcome: "has_history" as const };
      }

      await tx.incident.delete({ where: { id: incidentId } });
      return { outcome: "success" as const };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return { outcome: "has_history" as const };
    }
    throw error;
  }
}

export async function getIncident(incidentId: string) {
  const incident = await prisma.incident.findUnique({
    where: { id: incidentId },
    include: {
      tasks: true,
      comments: { orderBy: { createdAt: "asc" } },
      decisions: { orderBy: { createdAt: "asc" } },
      timelineEvents: { orderBy: { createdAt: "asc" } },
      responders: {
        where: { leftAt: null },
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  if (!incident) return null;

  // One query loads every person we need to show a name for
const actors = await loadActors([
  ...incident.timelineEvents.map((e) => e.actorId),
  ...incident.comments.map((c) => c.userId),
  ...incident.decisions.map((d) => d.madeBy),
  ...incident.tasks.map((t) => t.claimedBy),   // NEW
]);

  return {
    ...incident,
    timelineEvents: incident.timelineEvents.map((e) => ({
      ...e,
      actor: toActor(actors, e.actorId, incident.commanderId),
    })),
    comments: incident.comments.map((c) => ({
      ...c,
      author: toActor(actors, c.userId, incident.commanderId),
    })),
    decisions: incident.decisions.map((d) => ({
      ...d,
      author: toActor(actors, d.madeBy, incident.commanderId),
    })),
    allowedTransitions: getAllowedTransitions(incident.status),
  };
}

export async function transitionIncident(
  incidentId: string,
  toStatus: IncidentStatus,
  actorId: string,
  note?: string
) {
  const incident = await prisma.incident.findUnique({ where: { id: incidentId } });
  if (!incident) return { outcome: "not_found" as const };

  if (!isValidTransition(incident.status, toStatus)) {
    return {
      outcome: "invalid_transition" as const,
      from: incident.status,
      to: toStatus,
      allowed: getAllowedTransitions(incident.status),
    };
  }

  // Resolving must explain HOW it was resolved. The server enforces this,
  // so the rule holds even if someone bypasses the frontend dialog.
  const resolving = toStatus === "RESOLVED";
  const cleanNote = note?.trim();
  if (resolving && (!cleanNote || cleanNote.length < 10)) {
    return { outcome: "note_required" as const };
  }

  // One transaction: the status change and its timeline entry succeed or fail together.
  const saved = await prisma.$transaction(async (tx) => {
    // Change the status only if it is STILL what we read a moment ago.
    // If someone else changed it in between, count is 0 and we stop.
    const changed = await tx.incident.updateMany({
      where: { id: incidentId, status: incident.status },
      data: {
        status: toStatus,
        resolvedAt: resolving ? new Date() : undefined,
        resolutionNote: resolving ? cleanNote : undefined,
      },
    });
    if (changed.count === 0) return null;

    const event = await tx.timelineEvent.create({
      data: {
        incidentId,
        type: "incident.status_changed",
        actorId,
        payload: {
          from: incident.status,
          to: toStatus,
          ...(resolving ? { note: cleanNote } : {}),
        },
      },
    });
    const updated = await tx.incident.findUniqueOrThrow({ where: { id: incidentId } });
    return { event, updated };
  });

  if (!saved) return { outcome: "conflict" as const };

  const eventWithActor = await withActor(saved.event, incident.commanderId);
  broadcastToIncident(incidentId, "timeline:created", { event: eventWithActor });
  await broadcastNotificationToIncident(incidentId, eventWithActor);
  broadcastToIncident(incidentId, "incident:status_changed", {
    incidentId,
    status: toStatus,
    actorId,
  });

  return { outcome: "success" as const, incident: saved.updated };
}

export async function addResponder(incidentId: string, actorId: string, email: string) {
  const target = await prisma.user.findUnique({ where: { email } });
  if (!target || target.disabledAt) return { outcome: "user_not_found" as const };
  return addUserToIncident(incidentId, actorId, target);
}

export async function addUserToIncident(
  incidentId: string,
  actorId: string,
  target: { id: string; name: string },
) {
  const [incident, currentTarget] = await Promise.all([
    prisma.incident.findUnique({ where: { id: incidentId }, select: { id: true, archivedAt: true } }),
    prisma.user.findUnique({ where: { id: target.id }, select: { id: true, name: true, disabledAt: true } }),
  ]);
  if (!incident) return { outcome: "incident_not_found" as const };
  if (incident.archivedAt) return { outcome: "archived_incident" as const };
  if (!currentTarget || currentTarget.disabledAt) return { outcome: "user_not_found" as const };

  const existing = await prisma.incidentResponder.findUnique({
    where: { incidentId_userId: { incidentId, userId: target.id } },
  });
  if (existing?.leftAt === null) {
    return { outcome: "already_member" as const };
  }

  await prisma.incidentResponder.upsert({
    where: { incidentId_userId: { incidentId, userId: target.id } },
    create: { incidentId, userId: target.id },
    update: { joinedAt: new Date(), leftAt: null },
  });

  await recordTimelineEvent(incidentId, "responder.added", actorId, {
    userId: target.id,
    name: currentTarget.name,
  });
  broadcastToIncident(incidentId, "responder:added", {
    userId: currentTarget.id,
    name: currentTarget.name,
  });

  return { outcome: "added" as const };
}

export async function releaseClaimedTasks(
  tx: Prisma.TransactionClient,
  userId: string,
  incidentId?: string,
) {
  const where = {
    claimedBy: userId,
    status: "CLAIMED" as const,
    ...(incidentId ? { incidentId } : {}),
  };
  const tasks = await tx.task.findMany({ where });
  if (tasks.length === 0) return tasks;

  await tx.task.updateMany({
    where,
    data: {
      status: "UNCLAIMED",
      claimedBy: null,
      claimedAt: null,
      version: { increment: 1 },
    },
  });

  return tasks.map((task) => ({
    ...task,
    status: "UNCLAIMED" as const,
    claimedBy: null,
    claimedAt: null,
    version: task.version + 1,
  }));
}

export async function publishReleasedTasks(
  actorId: string,
  tasks: Awaited<ReturnType<typeof releaseClaimedTasks>>,
) {
  await Promise.all(tasks.map(async (task) => {
    broadcastToIncident(task.incidentId, "task:unclaimed", { task: { ...task, claimer: null } });
    await recordTimelineEvent(task.incidentId, "task.unclaimed", actorId, { title: task.title });
  }));
}

export async function removeUserFromIncident(incidentId: string, actorId: string, userId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const incident = await tx.incident.findUnique({ where: { id: incidentId }, select: { id: true } });
    if (!incident) return { outcome: "incident_not_found" as const };

    const membership = await tx.incidentResponder.findUnique({
      where: { incidentId_userId: { incidentId, userId } },
    });
    if (!membership || membership.leftAt) return { outcome: "not_member" as const };

    const activeCount = await tx.incidentResponder.count({ where: { incidentId, leftAt: null } });
    if (activeCount <= 1) return { outcome: "last_responder" as const };

    const changed = await tx.incidentResponder.updateMany({
      where: { incidentId, userId, leftAt: null },
      data: { leftAt: new Date() },
    });
    if (changed.count === 0) return { outcome: "not_member" as const };
    const tasks = await releaseClaimedTasks(tx, userId, incidentId);
    await tx.incident.updateMany({
      where: { id: incidentId, commanderId: userId },
      data: { commanderId: null },
    });
    return { outcome: "removed" as const, tasks };
  }, { isolationLevel: "Serializable" }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { outcome: "conflict" as const };
    }
    throw error;
  });

  if (result.outcome !== "removed") return result;

  await publishReleasedTasks(actorId, result.tasks);
  const target = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  const event = await recordTimelineEvent(incidentId, "responder.removed", actorId, {
    userId,
    name: target?.name ?? "Deleted user",
  });
  broadcastToIncident(incidentId, "responder:removed", { userId });
  await removeUserFromIncidentRoom(incidentId, userId);

  return { outcome: "removed" as const, event };
}

export async function addComment(incidentId: string, userId: string, body: string) {
  const incident = await prisma.incident.findUnique({ where: { id: incidentId } });
  if (!incident) return { outcome: "not_found" as const };

  const comment = await prisma.comment.create({
    data: { incidentId, userId, body },
  });

  await recordTimelineEvent(incidentId, "comment.created", userId);

  const actors = await loadActors([userId]);
  broadcastToIncident(incidentId, "comment:created", {
    comment: { ...comment, author: toActor(actors, userId, incident.commanderId) },
  });

  return { outcome: "success" as const, comment };
}

export async function addDecision(
  incidentId: string,
  userId: string,
  decisionText: string,
  reason: string
) {
  const incident = await prisma.incident.findUnique({ where: { id: incidentId } });
  if (!incident) return { outcome: "not_found" as const };

  const decision = await prisma.decision.create({
    data: { incidentId, madeBy: userId, decisionText, reason },
  });

  await recordTimelineEvent(incidentId, "decision.created", userId, { decisionText });

  const actors = await loadActors([userId]);
  broadcastToIncident(incidentId, "decision:created", {
    decision: { ...decision, author: toActor(actors, userId, incident.commanderId) },
  });

  return { outcome: "success" as const, decision };
}

export async function listIncidents(userId: string, role: string) {
  return prisma.incident.findMany({
    // Admins see everything; everyone else sees only incidents they belong to
    where: role === "ADMIN"
      ? {}
      : { archivedAt: null, responders: { some: { userId, leftAt: null } } },
    orderBy: { createdAt: "desc" },
    include: {
      timelineEvents: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      responders: {
        where: { leftAt: null },
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      tasks: true,
    },
  });
}

export async function createTask(incidentId: string, title: string, actorId: string) {
  const incident = await prisma.incident.findUnique({ where: { id: incidentId } });
  if (!incident) return { outcome: "not_found" as const };

  const task = await prisma.task.create({
    data: { incidentId, title },
  });

  // The creator is now recorded, so the timeline shows who added the task
  await recordTimelineEvent(incidentId, "task.created", actorId, { title });

broadcastToIncident(incidentId, "task:created", { task: { ...task, claimer: null } });

  return { outcome: "success" as const, task };
}