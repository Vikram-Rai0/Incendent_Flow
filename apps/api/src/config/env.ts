const required =
  process.env.NODE_ENV === "test"
    ? []
    : [
        "DATABASE_URL",
        "JWT_ACCESS_SECRET",
        "JWT_REFRESH_SECRET",
        "CLIENT_ORIGIN",
      ];

if (process.env.NODE_ENV === "production") {
  required.push("SETUP_TOKEN", "RESEND_API_KEY", "RESET_FROM_EMAIL");
}

for (const key of required) {
  if (!process.env[key]?.trim()) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  databaseUrl: process.env.DATABASE_URL,
  clientOrigin: process.env.CLIENT_ORIGIN,
  setupToken: process.env.SETUP_TOKEN,
  resendApiKey: process.env.RESEND_API_KEY,
  mailFrom: process.env.RESET_FROM_EMAIL,
  trustProxy: process.env.TRUST_PROXY ?? "loopback",
};
