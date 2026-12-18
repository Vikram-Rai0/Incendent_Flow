// Wraps every page in this section with the signed-in frame
// (rail, mobile bar, and the redirect to /login when signed out).

import { AppShell } from "@/components/ui/AppShell";

export default function SectionLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
