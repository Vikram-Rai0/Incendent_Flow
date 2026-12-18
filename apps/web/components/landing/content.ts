// Copy and links for the public landing page.

import type { LucideIcon } from "lucide-react";
import {
  ClipboardList,
  FileText,
  ListChecks,
  Lock,
  Radio,
  ScrollText,
  ShieldCheck,
  Users,
} from "lucide-react";

export const GITHUB_URL = "https://github.com/Vikram-Rai0/Incendent_Flow";
export const DOCS_URL = `${GITHUB_URL}/blob/main/docs/ARCHITECTURE.md`;
export const AUTHOR = "Vikram Rai";

export const NAV_LINKS = [
  { label: "The room", href: "#room" },
  { label: "A shift", href: "#shift" },
  { label: "The server", href: "#server" },
];

export const FACTS = [
  { k: "Lifecycle", v: "Seven statuses, one legal step at a time" },
  { k: "Claiming", v: "One conditional write picks the winner" },
  { k: "Reconnect", v: "A full snapshot, not a replay" },
];

export type Feature = { index: string; title: string; text: string; icon: LucideIcon };

export const FEATURES: Feature[] = [
  {
    index: "01",
    title: "One live room",
    text: "Status, tasks, timeline, decisions and the thread update together. A reconnecting client gets the server's current snapshot.",
    icon: Radio,
  },
  {
    index: "02",
    title: "Claims that cannot double-book",
    text: "Two people can hit claim in the same moment. The database accepts one. The other is told who already has the task.",
    icon: ListChecks,
  },
  {
    index: "03",
    title: "Who is actually on it",
    text: "Presence shows who is in the room. Each person's current work comes from the task they claimed, not from a status they typed.",
    icon: Users,
  },
  {
    index: "04",
    title: "A lifecycle the API enforces",
    text: "Detected through Closed. The server rejects a jump the state machine does not allow, even if a client asks for it.",
    icon: ShieldCheck,
  },
  {
    index: "05",
    title: "A timeline written by the server",
    text: "Status changes, access grants, claims and decisions are appended with the actor's name and role.",
    icon: ScrollText,
  },
  {
    index: "06",
    title: "Decisions kept out of the chat",
    text: "A decision and its reason sit in their own log, so the thread can stay a conversation.",
    icon: ClipboardList,
  },
  {
    index: "07",
    title: "A closed list of responders",
    text: "Only a responder or an admin can open an incident. The creator is the first responder. Teammates are added by email.",
    icon: Lock,
  },
  {
    index: "08",
    title: "A review you can hand over",
    text: "Resolving requires a written note. The summary then shows duration, time to acknowledge, time in each phase, and who did what.",
    icon: FileText,
  },
];

export const STEPS = [
  {
    time: "00:00",
    title: "Declare",
    text: "Title, description, severity from SEV-1 to SEV-4. You are on the incident as soon as it exists.",
  },
  {
    time: "00:04",
    title: "Work the room",
    text: "Add people by email, claim tasks, log the decision and the reason, and move status only along the legal path.",
  },
  {
    time: "00:41",
    title: "Resolve, then read it back",
    text: "A resolution note is required. The summary is computed from the timeline, tasks and decisions already stored.",
  },
];

export const ENGINEERING = [
  {
    title: "Clients ask. The server answers.",
    text: "The screen does not invent the next state. It waits for the API, then the room hears the same event.",
  },
  {
    title: "The claim is one conditional update",
    text: "There is no check-then-write gap. The row changes only if it is still unclaimed, and the version moves with it.",
  },
  {
    title: "Missed events are replaced, not replayed",
    text: "Join and reconnect both send the current incident. Presence is live. History is the timeline.",
  },
  {
    title: "Sessions can be thrown out",
    text: "Access token in memory, refresh token in an httpOnly cookie. Logout and a completed password reset both increment a version that rejects every earlier token.",
  },
];

export const TECH = [
  "Next.js",
  "React",
  "TypeScript",
  "Tailwind CSS",
  "Express",
  "Socket.IO",
  "PostgreSQL",
  "Prisma",
  "Zustand",
];
