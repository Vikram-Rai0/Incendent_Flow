import { createHash } from "crypto";
import type { Request } from "express";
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
export const loginEmailLimiter = limiter(60 * 60 * 1000, 5, (email) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex"),
);

export const registerIpLimiter = limiter(15 * 60 * 1000, 10);
export const registerEmailLimiter = limiter(60 * 60 * 1000, 3, (email) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex"),
);
export const verifyIpLimiter = limiter(15 * 60 * 1000, 10);
export const verifyEmailLimiter = limiter(60 * 60 * 1000, 5, (email) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex"),
);
export const resendVerificationIpLimiter = limiter(15 * 60 * 1000, 5);
export const resendVerificationEmailLimiter = limiter(60 * 60 * 1000, 3, (email) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex"),
);
export const setupIpLimiter = limiter(15 * 60 * 1000, 5);

const adminReauthLimitOptions = {
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many verification attempts. Try again later." },
  skipSuccessfulRequests: true,
  skip: (req: Request) =>
    req.method === "PATCH" &&
    req.path.startsWith("/admin/users/") &&
    req.body?.active !== false,
};

export const adminReauthLimiter = rateLimit(adminReauthLimitOptions);
