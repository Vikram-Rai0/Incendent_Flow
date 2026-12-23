import type { Metadata } from "next";
import { Onest, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/ui/AuthProvider";

const onest = Onest({ variable: "--font-onest", subsets: ["latin"] });
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "IncidentFlow",
  description: "Calm coordination when production is on fire.",
};

// Runs before first paint so there is no flash of the wrong theme.
// The saved choice is "light" | "dark" | "system"; light is the default.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('theme');if(t!=='light'&&t!=='dark'&&t!=='system')t='light';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // The script above sets the "dark" class on <html> before first paint.
      // suppressHydrationWarning: that script changes the class and style on <html>.
      className={`${onest.variable} ${plexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      {/* suppressHydrationWarning: browser extensions inject attributes on <body> */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {/* On every page load, AuthProvider silently restores the session
            from the httpOnly refresh cookie BEFORE rendering the page.
            Without it, every reload looks logged out. */}
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}