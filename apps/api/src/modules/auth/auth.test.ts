import assert from "node:assert/strict";
import test from "node:test";
import { setupSchema, registerSchema, verifyEmailSchema, resendVerificationSchema } from "./auth.schemas";
import { setupFirstAdmin } from "./auth.service";
import { prisma } from "../../db/prisma";

test("setup schema rejects public role fields and weak passwords", () => {
  assert.equal(setupSchema.safeParse({
    setupToken: "secret",
    name: "Admin",
    email: "admin@example.com",
    password: "A secure password",
  }).success, true);
  assert.equal(setupSchema.safeParse({
    setupToken: "secret",
    name: "Admin",
    email: "admin@example.com",
    password: "too-short",
  }).success, false);
  assert.equal(setupSchema.safeParse({
    setupToken: "secret",
    name: "Admin",
    email: "admin@example.com",
    password: "A secure password",
    role: "ADMIN",
  }).success, false);
});

test("concurrent setup requests create only one first admin", { concurrency: false }, async () => {
  const originalTransaction = prisma.$transaction;
  const originalToken = process.env.SETUP_TOKEN;
  process.env.SETUP_TOKEN = "correct-token";
  let adminCreated = false;

  (prisma as any).$transaction = async (callback: (tx: any) => Promise<any>) =>
    callback({
      $executeRaw: async () => 0,
      user: {
        findFirst: async () => adminCreated ? { id: "admin-1" } : null,
        findUnique: async () => null,
        create: async ({ data }: any) => {
          adminCreated = true;
          return { id: "admin-1", ...data };
        },
      },
    });

  try {
    const [a, b] = await Promise.all([
      setupFirstAdmin("correct-token", "a@example.com", "A secure password", "Admin A"),
      setupFirstAdmin("correct-token", "b@example.com", "A secure password", "Admin B"),
    ]);
    const createdCount = [a, b].filter((result) => result.outcome === "created").length;
    assert.equal(createdCount, 1);
  } finally {
    (prisma as any).$transaction = originalTransaction;
    if (originalToken === undefined) delete process.env.SETUP_TOKEN;
    else process.env.SETUP_TOKEN = originalToken;
  }
});

test("registration and verification schemas enforce password bytes and strict fields", () => {
  assert.equal(registerSchema.safeParse({
    email: "Test@Example.com",
    password: "A secure password",
    name: "Tester",
  }).success, true);
  assert.equal(verifyEmailSchema.safeParse({ email: "Test@Example.com", code: "123456" }).success, true);
  assert.equal(verifyEmailSchema.safeParse({ email: "test@example.com", code: "12345" }).success, false);
  assert.equal(verifyEmailSchema.safeParse({ email: "test@example.com", code: "123456", role: "ADMIN" }).success, false);
  assert.equal(resendVerificationSchema.safeParse({ email: "Test@Example.com" }).success, true);
});

