import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { createServer } from "http";
import { Server } from "socket.io";

import { requireAuth, requireAdmin } from "./middleware/auth.middleware";
import {
  adminReauthLimiter,
  adminRegisterLimiter,
  forgotPasswordEmailLimiter,
  forgotPasswordIpLimiter,
  loginLimiter,
  resetPasswordLimiter,
} from "./middleware/rateLimit";
import {
  changeAdminPasswordHandler,
  registerHandler,
  loginHandler,
  adminLoginHandler,
  refreshHandler,
  logoutHandler,
  forgotPasswordHandler,
  resetPasswordHandler,
  registerAdminHandler,
} from "./modules/auth/auth.controller";
import { claimTaskHandler,completeTaskHandler } from "./modules/tasks/tasks.controller";
import { requireIncidentAccess,requireTaskAccess } from "./middleware/access.middleware";
import {
  createIncidentHandler,
  getIncidentHandler,
  transitionIncidentHandler,
  addCommentHandler,
  addDecisionHandler,
  listIncidentsHandler,
  createTaskHandler,
  addResponderHandler,
  updateAdminIncidentHandler,
  setAdminIncidentArchivedHandler,
  deleteAdminIncidentHandler,
} from "./modules/incidents/incidents.controller";
import { registerSocketHandlers } from "./realtime/socket.handlers";
import { initBroadcaster } from "./realtime/broadcaster";
import { getSummaryHandler } from "./modules/incidents/incidents.controller";
import {
  assignUserToIncidentHandler,
  deleteUserHandler,
  listUsersHandler,
  removeUserFromIncidentHandler,
  updateAdminProfileHandler,
  updateUserHandler,
} from "./modules/user/user.controller";


const clientOrigin = process.env.CLIENT_ORIGIN;

console.log("CLIENT_ORIGIN:", clientOrigin);


const app = express();

// HTTP server wraps Express — this is what Socket.IO attaches to
// Same port serves both REST (HTTP) and WebSocket (WS upgrade)
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: clientOrigin,
    credentials: true,
  },
});

// Express CORS must run before your routes
app.use(
  cors({
    origin: clientOrigin,
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

// REST routes
app.get("/health", (_req, res) => res.status(200).json({ status: "OK" }));
app.post("/auth/register", registerHandler);
app.post("/auth/register-admin", adminRegisterLimiter, registerAdminHandler);
app.post("/auth/forgot-password", forgotPasswordIpLimiter, forgotPasswordEmailLimiter, forgotPasswordHandler);
app.post("/auth/reset-password", resetPasswordLimiter, resetPasswordHandler);
app.post("/auth/login", loginLimiter, loginHandler);
app.post("/auth/admin/login", loginLimiter, adminLoginHandler);
app.post("/auth/refresh", refreshHandler);
app.post("/auth/logout", requireAuth, logoutHandler);

app.get("/admin/users", requireAuth, requireAdmin, listUsersHandler);
app.patch("/admin/users/:userId", requireAuth, requireAdmin, adminReauthLimiter, updateUserHandler);
app.delete("/admin/users/:userId", requireAuth, requireAdmin, adminReauthLimiter, deleteUserHandler);
app.post("/admin/users/:userId/incidents", requireAuth, requireAdmin, assignUserToIncidentHandler);
app.delete("/admin/users/:userId/incidents/:incidentId", requireAuth, requireAdmin, removeUserFromIncidentHandler);
app.patch("/admin/settings/profile", requireAuth, requireAdmin, updateAdminProfileHandler);
app.patch("/admin/settings/password", requireAuth, requireAdmin, adminReauthLimiter, changeAdminPasswordHandler);
app.patch("/admin/incidents/:incidentId", requireAuth, requireAdmin, updateAdminIncidentHandler);
app.patch("/admin/incidents/:incidentId/archive", requireAuth, requireAdmin, setAdminIncidentArchivedHandler);
app.delete("/admin/incidents/:incidentId", requireAuth, requireAdmin, adminReauthLimiter, deleteAdminIncidentHandler);

app.get("/incidents", requireAuth, listIncidentsHandler);
app.post("/incidents", requireAuth, createIncidentHandler);
app.get("/incidents/:incidentId", requireAuth, requireIncidentAccess, getIncidentHandler);
app.patch("/incidents/:incidentId/status", requireAuth, requireIncidentAccess, transitionIncidentHandler);
app.post("/incidents/:incidentId/responders", requireAuth, requireIncidentAccess, addResponderHandler);
app.post("/incidents/:incidentId/comments", requireAuth, requireIncidentAccess, addCommentHandler);
app.post("/incidents/:incidentId/decisions", requireAuth, requireIncidentAccess, addDecisionHandler);
app.post("/incidents/:incidentId/tasks", requireAuth, requireIncidentAccess, createTaskHandler);
app.post("/tasks/:taskId/claim", requireAuth, requireTaskAccess, claimTaskHandler);
app.post("/tasks/:taskId/complete", requireAuth, requireTaskAccess, completeTaskHandler);
app.get("/incidents/:incidentId/summary", requireAuth, requireIncidentAccess, getSummaryHandler);

// Realtime layer
// initBroadcaster stores the io instance so service functions can
// broadcast without importing io directly (avoids circular deps)
initBroadcaster(io);
registerSocketHandlers(io);

const PORT = process.env.PORT || 4000;

// httpServer.listen, not app.listen — critical difference
// app.listen creates its own internal HTTP server which Socket.IO
// would NOT be attached to, breaking WebSocket entirely
httpServer.listen(PORT, () => {
  console.log(`API listening on port ${PORT}`);
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error({
    message: err.message,
    stack: err.stack,
    timestamp: new Date().toISOString(),
  });
  res.status(500).json({ error: "Internal server error" });
});