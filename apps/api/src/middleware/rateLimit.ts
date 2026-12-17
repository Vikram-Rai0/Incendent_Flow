import { createHash } from "crypto";
import rateLimit from "express-rate-limit";

const message = { error: "Too many attempts. Try again later." };

function limiter(windowMs: number, limit: number, key?: (email: string) => string) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message,
    ...(key
      ? {
          keyGenerator: (req) => {
            const email = typeof req.body?.email === "string" ? req.body.email : "";
            return key(email);
          },
          validate: { keyGeneratorIpFallback: false },
        }
      : {}),
  });
}

export const forgotPasswordIpLimiter = limiter(15 * 60 * 1000, 5);

export const forgotPasswordEmailLimiter = limiter(60 * 60 * 1000, 3, (email) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex"),
);

export const resetPasswordLimiter = limiter(15 * 60 * 1000, 10);

export const loginLimiter = limiter(15 * 60 * 1000, 10);

export const adminRegisterLimiter = limiter(15 * 60 * 1000, 5);
