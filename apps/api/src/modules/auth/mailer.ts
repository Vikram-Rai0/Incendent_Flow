import { Resend } from "resend";

const RESET_TTL_MINUTES = 30;

function getMailConfig() {
  const origin = process.env.CLIENT_ORIGIN?.trim();
  const from = process.env.RESET_FROM_EMAIL?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  return { origin, from, apiKey };
}

function logMailFailure(type: string, error?: unknown) {
  if (error instanceof Error) {
    console.error(`${type} email was not sent`, { error: error.message });
    return;
  }
  if (error && typeof error === "object" && "message" in error) {
    console.error(`${type} email was not sent`, { error: String(error.message) });
    return;
  }
  console.error(`${type} email was not sent`);
}

export function passwordResetMailConfigured() {
  const { origin, from, apiKey } = getMailConfig();
  return Boolean(origin && from && apiKey);
}

export async function sendPasswordResetEmail(to: string, rawToken: string) {
  const { origin, from, apiKey } = getMailConfig();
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
      logMailFailure("Password reset", error);
      return false;
    }
    return true;
  } catch (error) {
    logMailFailure("Password reset", error);
    return false;
  }
}

export async function sendVerificationEmail(to: string, rawToken: string) {
  const { origin, from, apiKey } = getMailConfig();
  if (!origin || !from || !apiKey) return false;

  const link = new URL("/register/verify", origin);
  link.hash = new URLSearchParams({ token: rawToken }).toString();

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from,
      to,
      subject: "Verify your IncidentFlow email",
      text: [
        "Confirm this email address to finish creating your IncidentFlow account.",
        "This verification link works once and expires in 30 minutes:",
        link.toString(),
        "You will be asked to enter your password again to complete signup.",
      ].join("\n\n"),
    });
    if (error) {
      logMailFailure("Verification", error);
      return false;
    }
    return true;
  } catch (error) {
    logMailFailure("Verification", error);
    return false;
  }
}

export async function sendAdminInvitationEmail(to: string, rawToken: string) {
  const { origin, from, apiKey } = getMailConfig();
  if (!origin || !from || !apiKey) return false;

  const link = new URL("/accept-admin-invite", origin);
  link.searchParams.set("token", rawToken);

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from,
      to,
      subject: "You're invited to administer IncidentFlow",
      text: [
        "An IncidentFlow administrator invited you to create an administrator account.",
        "This link works once and expires in 24 hours:",
        link.toString(),
        "If you did not expect this invitation, ignore this email.",
      ].join("\n\n"),
    });
    if (error) {
      logMailFailure("Admin invitation", error);
      return false;
    }
    return true;
  } catch (error) {
    logMailFailure("Admin invitation", error);
    return false;
  }
}
