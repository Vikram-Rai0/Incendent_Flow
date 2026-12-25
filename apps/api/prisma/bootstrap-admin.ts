import "dotenv/config";
import readline from "node:readline";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const SALT_ROUNDS = 12;

function question(prompt: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function hiddenQuestion(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(prompt);
    const chunks: Buffer[] = [];
    process.stdin.setEncoding("utf8");
    process.stdin.setRawMode?.(true);
    process.stdin.resume();

    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\u0003") {
          process.stdin.setRawMode?.(false);
          process.exit(130);
        }
        if (char === "\r" || char === "\n") {
          process.stdin.removeListener("data", onData);
          process.stdin.setRawMode?.(false);
          process.stdin.pause();
          process.stdout.write("\n");
          resolve(Buffer.concat(chunks).toString("utf8"));
          return;
        }
        if (char === "\u007f" || char === "\b") {
          chunks.pop();
        } else {
          chunks.push(Buffer.from(char));
        }
      }
    };

    process.stdin.on("data", onData);
  });
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });

  try {
    const existingAdmin = await prisma.user.findFirst({
      where: { role: "ADMIN", disabledAt: null },
      select: { id: true },
    });
    if (existingAdmin) {
      throw new Error("Bootstrap refused: an active admin already exists");
    }

    const name = process.env.BOOTSTRAP_ADMIN_NAME || await question("Admin name: ");
    const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || await question("Admin email: ")).trim().toLowerCase();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || await hiddenQuestion("Admin password: ");

    if (name.trim().length < 1 || name.trim().length > 100) throw new Error("Invalid admin name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid admin email");
    if (password.length < 8 || password.length > 200) throw new Error("Admin password must be 8-200 characters");

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
    if (existing) throw new Error("Bootstrap refused: that email already belongs to an account");

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    await prisma.user.create({
      data: { name: name.trim(), email, passwordHash, role: "ADMIN" },
    });

    console.log("Initial admin account created.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Admin bootstrap failed";
  console.error(message);
  process.exitCode = 1;
});
