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
    <Suspense fallback={<p role="status" className="p-8 text-center text-sm text-muted-foreground">Loading reset form...</p>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
