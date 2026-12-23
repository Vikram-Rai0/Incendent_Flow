import { Server } from "socket.io";
import type { TimelineEvent } from "@prisma/client";
import { prisma } from "../db/prisma";

let _io: Server;

export function initBroadcaster(io: Server) {
  _io = io;
}

export function notificationRoom(userId: string) {
  return `notifications:${userId}`;
}

export function broadcastToIncident(incidentId: string, event: string, data: unknown) {
  if (!_io) return;
  _io.to(`incident:${incidentId}`).emit(event, data);
}

export async function removeUserFromIncidentRoom(incidentId: string, userId: string) {
  if (!_io) return;
  const room = `incident:${incidentId}`;
  const sockets = await _io.in(room).fetchSockets();
  for (const socket of sockets) {
    if (socket.data.userId === userId) {
      socket.emit("incident:access_revoked", { incidentId });
      await socket.leave(room);
    }
  }
  _io.to(room).emit("presence:left", { userId });
}

export async function disconnectUserSockets(userId: string) {
  if (!_io) return;
  const sockets = await _io.in(notificationRoom(userId)).fetchSockets();
  for (const socket of sockets) socket.disconnect(true);
}

export async function broadcastNotificationToIncident(
  incidentId: string,
  event: Pick<TimelineEvent, "id" | "actorId" | "type" | "createdAt">
) {
  if (!_io) return;

  try {
    const [incident, admins] = await Promise.all([
      prisma.incident.findUnique({
        where: { id: incidentId },
        select: {
          title: true,
          responders: {
            where: { leftAt: null, user: { disabledAt: null } },
            select: { userId: true },
          },
        },
      }),
      prisma.user.findMany({
        where: { role: "ADMIN", disabledAt: null },
        select: { id: true },
      }),
    ]);

    if (!incident) return;

    const recipients = new Set([
      ...incident.responders.map((responder) => responder.userId),
      ...admins.map((admin) => admin.id),
    ]);
    if (event.actorId) recipients.delete(event.actorId);

    const notification = {
      id: event.id,
      incidentId,
      incidentTitle: incident.title,
      type: event.type,
      createdAt: event.createdAt.toISOString(),
    };

    for (const userId of recipients) {
      _io.to(notificationRoom(userId)).emit("notification:created", notification);
    }
  } catch (error) {
    console.error("Failed to broadcast incident notification", { incidentId, error });
  }
}