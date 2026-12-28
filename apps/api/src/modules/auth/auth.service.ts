import { createHash, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { resolveMx } from "dns/promises";
import { Prisma } from "@prisma/client";
import bcrypt from "bcrypt";
import { prisma } from "../../db/prisma";
import { signAccessToken, signRefreshToken } from "./tokens";
import { verifyRefreshToken } from "./tokens";
import { sendAdminInvitationEmail, sendPasswordResetEmail, sendVerificationEmail } from "./mailer";
import { disconnectUserSockets } from "../../realtime/broadcaster";

const SALT_ROUNDS = 12;
const RESET_TTL_MS = 30 * 60 * 1000;
const ADMIN_INVITE_TTL_MS = 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;

function hashResetToken(rawToken: string) {
  return createHash("sha256").update(rawToken).digest("hex");
}

function hashOtp(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

function generateOtp() {
  return String(randomInt(100000, 1000000));
}

function constantTokenMatch(provided: string, expected: string) {
  const providedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(providedHash, expectedHash);
}

async function hasMxRecord(email: string) {
  const domain = email.split("@")[1];
  if (!domain) return false;
  try {
    return (await resolveMx(domain)).length > 0;
  } catch {
    return false;
  }
}

export async function createAdminInvitation(email: string, invitedBy: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } });
  if (existing) return { outcome: "email_conflict" as const };

  await prisma.adminInvitation.deleteMany({
    where: { email: normalizedEmail, usedAt: null },
  });

  const rawToken = randomBytes(32).toString("base64url");
  const invitation = await prisma.adminInvitation.create({
    data: {
      email: normalizedEmail,
      tokenHash: hashResetToken(rawToken),
      expiresAt: new Date(Date.now() + ADMIN_INVITE_TTL_MS),
      invitedBy,
    },
  });

  const sent = await sendAdminInvitationEmail(normalizedEmail, rawToken);
  if (!sent) {
    await prisma.adminInvitation.delete({ where: { id: invitation.id } });
    return { outcome: "mail_not_configured" as const };
  }
  return { outcome: "created" as const };
}

export async function acceptAdminInvitation(token: string, name: string, password: string) {
  const tokenHash = hashResetToken(token);
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const user = await prisma.$transaction(async (tx) => {
      const invitation = await tx.adminInvitation.findUnique({ where: { tokenHash } });
      if (
        !invitation ||
        invitation.usedAt ||
        invitation.expiresAt <= new Date()
      ) {
        throw new Error("ADMIN_INVITE_INVALID");
      }

      const existing = await tx.user.findUnique({ where: { email: invitation.email } });
      if (existing) throw new Error("ADMIN_INVITE_EMAIL_CONFLICT");

      const created = await tx.user.create({
        data: {
          email: invitation.email,
          name,
          passwordHash,
          role: "ADMIN",
          isVerified: true,
          emailVerifiedAt: new Date(),
        },
      });
      await tx.adminInvitation.update({
        where: { id: invitation.id },
        data: { usedAt: new Date() },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const { passwordHash: _passwordHash, ...safeUser } = user;
    return { outcome: "created" as const, user: safeUser };
  } catch (error) {
    if (error instanceof Error && error.message === "ADMIN_INVITE_INVALID") {
      return { outcome: "invalid" as const };
    }
    if (error instanceof Error && error.message === "ADMIN_INVITE_EMAIL_CONFLICT") {
      return { outcome: "email_conflict" as const };
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { outcome: "email_conflict" as const };
    }
    throw error;
  }
}

export async function getSetupStatus() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  return { required: !admin };
}

export async function setupFirstAdmin(setupToken: string, email: string, password: string, name: string) {
  const configured = process.env.SETUP_TOKEN;
  if (!configured || !constantTokenMatch(setupToken, configured)) {
    return { outcome: "invalid" as const };
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  try {
    const user = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(610253241, 1)`;
      const admin = await tx.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
      if (admin) throw new Error("SETUP_COMPLETE");
      const existing = await tx.user.findUnique({ where: { email } });
      if (existing) throw new Error("SETUP_EMAIL_CONFLICT");
      return tx.user.create({
        data: {
          email,
          passwordHash,
          name,
          role: "ADMIN",
          isVerified: true,
          emailVerifiedAt: new Date(),
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const { passwordHash: _passwordHash, ...safeUser } = user;
    return { outcome: "created" as const, user: safeUser };
  } catch (error) {
    if (error instanceof Error && error.message === "SETUP_COMPLETE") return { outcome: "complete" as const };
    if (error instanceof Error && error.message === "SETUP_EMAIL_CONFLICT") return { outcome: "email_conflict" as const };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { outcome: "email_conflict" as const };
    }
    throw error;
  }
}

export async function registerUser(email: string, password: string, name: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    if (existing.isVerified) return { outcome: "email_conflict" as const };
    const resendResult = await resendVerification(normalizedEmail);
    if (resendResult.outcome === "send_failed") {
      return { outcome: "send_failed" as const };
    }
    return { outcome: "accepted" as const };
  }
  if (!(await hasMxRecord(email))) return { outcome: "invalid_domain" as const };

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const code = generateOtp();

  try {
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name,
        passwordHash,
        role: "RESPONDER",
        isVerified: false,
      },
    });
    await prisma.verificationCode.deleteMany({ where: { userId: user.id } });
    await prisma.verificationCode.create({
      data: {
        userId: user.id,
        codeHash: hashOtp(code),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { outcome: "email_conflict" as const };
    }
    throw error;
  }

  const sent = await sendVerificationEmail(normalizedEmail, code);
  if (!sent) {
    return { outcome: "send_failed" as const };
  }
  return { outcome: "accepted" as const };
}

export async function verifyEmail(email: string, code: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const codeHash = hashOtp(code);

  try {
    const user = await prisma.$transaction(async (tx) => {
      const found = await tx.user.findUnique({
        where: { email: normalizedEmail },
        include: { verificationCodes: { orderBy: { createdAt: "desc" }, take: 1 } },
      });
      if (!found || found.isVerified) throw new Error("VERIFY_INVALID");

      const record = found.verificationCodes[0];
      if (!record || record.expiresAt <= new Date() || record.attempts >= 3) {
        if (record) await tx.verificationCode.delete({ where: { id: record.id } });
        throw new Error("VERIFY_INVALID");
      }

      if (record.codeHash !== codeHash) {
        const attempts = record.attempts + 1;
        if (attempts >= 3) {
          await tx.verificationCode.delete({ where: { id: record.id } });
        } else {
          await tx.verificationCode.update({
            where: { id: record.id },
            data: { attempts },
          });
        }
        throw new Error("VERIFY_INVALID");
      }

      await tx.verificationCode.delete({ where: { id: record.id } });
      return tx.user.update({
        where: { id: found.id },
        data: { isVerified: true, emailVerifiedAt: new Date() },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const { passwordHash: _passwordHash, ...safeUser } = user;
    const accessToken = signAccessToken({
      userId: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    });
    const sessionId = randomBytes(16).toString("hex");
    const refreshToken = signRefreshToken({
      userId: user.id,
      tokenVersion: user.tokenVersion,
      sessionId,
    });
    await prisma.refreshSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        tokenHash: hashResetToken(refreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    return { outcome: "verified" as const, user: safeUser, accessToken, refreshToken };
  } catch (error) {
    if (error instanceof Error && error.message === "VERIFY_INVALID") return { outcome: "invalid" as const };
    throw error;
  }
}

export async function resendVerification(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { verificationCodes: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!user || user.isVerified) return { outcome: "accepted" as const };

  const latest = user.verificationCodes[0];
  if (latest && latest.createdAt.getTime() + OTP_COOLDOWN_MS > Date.now()) {
    return {
      outcome: "cooldown" as const,
      retryAfterSeconds: Math.ceil((latest.createdAt.getTime() + OTP_COOLDOWN_MS - Date.now()) / 1000),
    };
  }

  const code = generateOtp();
  await prisma.verificationCode.deleteMany({ where: { userId: user.id } });
  await prisma.verificationCode.create({
    data: {
      userId: user.id,
      codeHash: hashOtp(code),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    },
  });
  const sent = await sendVerificationEmail(normalizedEmail, code);
  if (!sent) return { outcome: "send_failed" as const };
  return { outcome: "accepted" as const };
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
    const userId = await prisma.$transaction(async (tx) => {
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
      await tx.refreshSession.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.passwordResetToken.updateMany({
        where: { userId: token.userId, usedAt: null },
        data: { usedAt: new Date() },
      });
      return token.userId;
    });
    await disconnectUserSockets(userId);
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
  if (!passwordMatches || user.disabledAt) {
    return { outcome: "invalid" as const };
  }
  if (!user.isVerified || !user.emailVerifiedAt) {
    await resendVerification(user.email);
    return { outcome: "email_not_verified" as const };
  }
  if (requiredRole && user.role !== requiredRole) {
    return { outcome: "invalid" as const };
  }

  const accessToken = signAccessToken({
    userId: user.id,
    role: user.role,
    tokenVersion: user.tokenVersion,
  });
  const sessionId = randomBytes(16).toString("hex");
  const refreshToken = signRefreshToken({
    userId: user.id,
    tokenVersion: user.tokenVersion,
    sessionId,
  });
  await prisma.refreshSession.create({
    data: {
      id: sessionId,
      userId: user.id,
      tokenHash: hashResetToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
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
  let payloadUserId: string | undefined;
  try {
    const payload = verifyRefreshToken(refreshToken);
    payloadUserId = payload.userId;
    const tokenHash = hashResetToken(refreshToken);

    return await prisma.$transaction(async (tx) => {
      const session = await tx.refreshSession.findUnique({ where: { tokenHash } });
      if (!session || session.revokedAt || session.expiresAt <= new Date() || session.id !== payload.sessionId) {
        if (session) {
          await tx.refreshSession.updateMany({
            where: { userId: payload.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          await tx.user.update({
            where: { id: payload.userId },
            data: { tokenVersion: { increment: 1 } },
          });
        }
        throw new Error("REFRESH_INVALID");
      }

      const user = await tx.user.findUnique({ where: { id: payload.userId } });
      if (!user || user.disabledAt || (!user.isVerified && !user.emailVerifiedAt) || user.tokenVersion !== payload.tokenVersion) {
        throw new Error("REFRESH_INVALID");
      }

      const newSessionId = randomBytes(16).toString("hex");
      const newRefreshToken = signRefreshToken({
        userId: user.id,
        tokenVersion: user.tokenVersion,
        sessionId: newSessionId,
      });
      await tx.refreshSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date(), replacedBy: newSessionId },
      });
      await tx.refreshSession.create({
        data: {
          id: newSessionId,
          userId: user.id,
          tokenHash: hashResetToken(newRefreshToken),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      const accessToken = signAccessToken({
        userId: user.id,
        role: user.role,
        tokenVersion: user.tokenVersion,
      });
      return { outcome: "success" as const, accessToken, refreshToken: newRefreshToken, user };
    });
  } catch {
    if (payloadUserId) await disconnectUserSockets(payloadUserId);
    return { outcome: "invalid" as const };
  }
}


export async function logoutUser(userId: string) {
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    }),
    prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  await disconnectUserSockets(userId);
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

  const sessionId = randomBytes(16).toString("hex");
  const accessToken = signAccessToken({
    userId: updatedAdmin.id,
    role: updatedAdmin.role,
    tokenVersion: updatedAdmin.tokenVersion,
  });
  const refreshToken = signRefreshToken({
    userId: updatedAdmin.id,
    tokenVersion: updatedAdmin.tokenVersion,
    sessionId,
  });
  await prisma.refreshSession.updateMany({
    where: { userId: adminId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await prisma.refreshSession.create({
    data: {
      id: sessionId,
      userId: adminId,
      tokenHash: hashResetToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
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