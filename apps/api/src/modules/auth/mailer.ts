import { Resend } from "resend";

const RESET_TTL_MINUTES = 30;

export function passwordResetMailConfigured() {
  return Boolean(
    process.env.RESEND_API_KEY && process.env.RESET_FROM_EMAIL && process.env.CLIENT_ORIGIN,
  );
}

export async function sendPasswordResetEmail(to: string, rawToken: string) {
  const origin = process.env.CLIENT_ORIGIN;
  const from = process.env.RESET_FROM_EMAIL;
  const apiKey = process.env.RESEND_API_KEY;
  if (!origin || !from || !apiKey) return false;

  const link = new URL("/reset-password", origin);
  link.hash = new URLSearchParams({ token: rawToken }).toString();

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from,
      to,
      subject: "Reset your IncidentFlow password",
      text: [
        "A password reset was requested for this IncidentFlow account.",
        `This link works once and expires in ${RESET_TTL_MINUTES} minutes:`,
        link.toString(),
        "If you did not ask for this, ignore the email. Your password will not change.",
      ].join("\n\n"),
    });
    if (error) {
      console.error("Password reset email was not sent");
      return false;
    }
    return true;
  } catch {
    console.error("Password reset email was not sent");
    return false;
  }
}
