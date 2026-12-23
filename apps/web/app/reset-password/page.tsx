import { Suspense } from "react";
import type { Metadata } from "next";
import ResetPasswordForm from "./form";

export const metadata: Metadata = {
  title: "Reset password | IncidentFlow",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <div role="status" className="flex min-h-screen items-center justify-center bg-background px-6">
        <p className="animate-enter rounded-xl border border-border bg-surface px-5 py-4 text-sm font-medium text-foreground shadow-soft">
          Loading reset form...
        </p>
      </div>
    }>
      <ResetPasswordForm />
    </Suspense>
  );
}
