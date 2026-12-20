import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { Prisma } from "@prisma/client";
import bcrypt from "bcrypt";
import { prisma } from "../../db/prisma";
import { signAccessToken, signRefreshToken } from "./tokens";
import { verifyRefreshToken } from "./tokens";
import { sendPasswordResetEmail } from "./mailer";
import { disconnectUserSockets } from "../../realtime/broadcaster";

const SALT_ROUNDS = 12;
const RESET_TTL_MS = 30 * 60 * 1000;

function safeEqual(left: string, right: string) {
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

function hashResetToken(rawToken: string) {
  return createHash("sha256").update(rawToken).digest("hex");
}

async function createAccount(
  email: string,
  password: string,
  name: string,
  role: "ADMIN" | "RESPONDER",
) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { outcome: "conflict" as const };
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const user = await prisma.user.create({
      data: { email, passwordHash, name, role },
    });
    return { outcome: "created" as const, user };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { outcome: "conflict" as const };
    }
    throw err;
  }
}

export function registerUser(email: string, password: string, name: string) {
  return createAccount(email, password, name, "RESPONDER");
}

export async function registerAdmin(email: string, password: string, name: string, inviteCode: string) {
  const expected = process.env.ADMIN_INVITE_CODE ?? "";
  if (!expected) {
    return { outcome: "unavailable" as const };
  }
  if (!safeEqual(inviteCode, expected)) {
    return { outcome: "invalid_invite" as const };
  }
  return createAccount(email, password, name, "ADMIN");
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return { outcome: "accepted" as const };
  }

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TTL_MS);

  await prisma.passwordResetToken.deleteMany({
    where: { userId: user.id, usedAt: null },
  });

  const created = await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash, expiresAt },
  });

  const sent = await sendPasswordResetEmail(user.email, rawToken);
  if (!sent) {
    await prisma.passwordResetToken.delete({ where: { id: created.id } });
    return { outcome: "send_failed" as const };
  }

  return { outcome: "accepted" as const };
}

export async function resetPassword(rawToken: string, password: string) {
  const tokenHash = hashResetToken(rawToken);
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new Error("RESET_TOKEN_INVALID");
      }

      const token = await tx.passwordResetToken.findUnique({ where: { tokenHash } });
      if (!token) {
        throw new Error("RESET_TOKEN_INVALID");
      }

      await tx.user.update({
        where: { id: token.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });

      await tx.passwordResetToken.updateMany({
        where: { userId: token.userId, usedAt: null },
        data: { usedAt: new Date() },
      });
    });
    return { outcome: "updated" as const };
  } catch (err) {
    if (err instanceof Error && err.message === "RESET_TOKEN_INVALID") {
      return { outcome: "invalid" as const };
    }
    throw err;
  }
}


export async function loginUser(email: string, password: string, requiredRole?: "ADMIN") {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    return { outcome: "invalid" as const };
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches || user.disabledAt || (requiredRole && user.role !== requiredRole)) {
    return { outcome: "invalid" as const };
  }

  const accessToken = signAccessToken({
    userId: user.id,
    role: user.role,
    tokenVersion: user.tokenVersion,
  });
  const refreshToken = signRefreshToken({
    userId: user.id,
    tokenVersion: user.tokenVersion,
  });

  return { outcome: "success" as const, accessToken, refreshToken, user };
}



// Receive refresh token
//         ↓
// Verify JWT
//         ↓
// Is token valid?
//    ↓             ↓
//   No            Yes
//    ↓             ↓
// invalid       Get user ID
//                   ↓
//              Find user
//                   ↓
//           Does user exist?
//             ↓          ↓
//            No         Yes
//             ↓          ↓
//          invalid   Compare tokenVersion
//                        ↓
//                 Does it match?
//                   ↓         ↓
//                  No        Yes
//                   ↓         ↓
//                invalid   Create new
//                          access token
//                             ↓
//                          success

export async function refreshAccessToken(refreshToken: string) {
  try {
    const payload = verifyRefreshToken(refreshToken);

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });

    if (!user || user.disabledAt || user.tokenVersion !== payload.tokenVersion) {
      return { outcome: "invalid" as const };
    }

    const accessToken = signAccessToken({
      userId: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    return { outcome: "success" as const, accessToken, user };
  } catch {
    return { outcome: "invalid" as const };
  }
}


export async function logoutUser(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
  });
}

export async function verifyAdminPassword(adminId: string, password: string) {
  const admin = await prisma.user.findUnique({
    where: { id: adminId },
    select: { passwordHash: true, role: true, disabledAt: true },
  });
  if (!admin || admin.role !== "ADMIN" || admin.disabledAt) {
    return { outcome: "not_admin" as const };
  }

  const matches = await bcrypt.compare(password, admin.passwordHash);
  return matches
    ? { outcome: "verified" as const }
    : { outcome: "invalid_password" as const };
}

export async function changeAdminPassword(
  adminId: string,
  currentPassword: string,
  newPassword: string,
) {
  const admin = await prisma.user.findUnique({ where: { id: adminId } });
  if (!admin || admin.role !== "ADMIN" || admin.disabledAt) {
    return { outcome: "not_admin" as const };
  }

  if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) {
    return { outcome: "invalid_current_password" as const };
  }

  const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  const changed = await prisma.user.updateMany({
    where: {
      id: adminId,
      role: "ADMIN",
      disabledAt: null,
      tokenVersion: admin.tokenVersion,
    },
    data: {
      passwordHash,
      tokenVersion: { increment: 1 },
    },
  });
  if (changed.count !== 1) return { outcome: "conflict" as const };

  const updatedAdmin = await prisma.user.findUnique({ where: { id: adminId } });
  if (!updatedAdmin || updatedAdmin.role !== "ADMIN" || updatedAdmin.disabledAt) {
    return { outcome: "conflict" as const };
  }

  const accessToken = signAccessToken({
    userId: updatedAdmin.id,
    role: updatedAdmin.role,
    tokenVersion: updatedAdmin.tokenVersion,
  });
  const refreshToken = signRefreshToken({
    userId: updatedAdmin.id,
    tokenVersion: updatedAdmin.tokenVersion,
  });
  await disconnectUserSockets(adminId);

  return {
    outcome: "updated" as const,
    accessToken,
    refreshToken,
    user: {
      id: updatedAdmin.id,
      email: updatedAdmin.email,
      name: updatedAdmin.name,
      role: updatedAdmin.role,
    },
  };
}