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

export const NAV_LINKS = [
  { label: "Workspace", href: "#room" },
  { label: "Response flow", href: "#shift" },
  { label: "Operational controls", href: "#server" },
];

export const FACTS = [
  { k: "Response", v: "A defined lifecycle keeps each stage clear" },
  { k: "Ownership", v: "Task claims make responsibility visible" },
  { k: "Reconnect", v: "Return to the latest incident state" },
];

export type Feature = { index: string; title: string; text: string; icon: LucideIcon };

export const FEATURES: Feature[] = [
  {
    index: "01",
    title: "One shared response room",
    text: "Keep incident status, tasks, decisions, discussion, and the timeline together so responders work from the same context.",
    icon: Radio,
  },
  {
    index: "02",
    title: "Clear task ownership",
    text: "Claim a task to show who is responsible. If someone else gets there first, the room shows the current owner.",
    icon: ListChecks,
  },
  {
    index: "03",
    title: "Know who is responding",
    text: "See who is online and the work each responder has claimed, without relying on manually updated status messages.",
    icon: Users,
  },
  {
    index: "04",
    title: "A structured response lifecycle",
    text: "Move incidents through defined stages. Invalid transitions are rejected so the incident record stays consistent.",
    icon: ShieldCheck,
  },
  {
    index: "05",
    title: "A shared incident timeline",
    text: "Review status changes, responder updates, task activity, and decisions with the person who recorded each event.",
    icon: ScrollText,
  },
  {
    index: "06",
    title: "Decisions with context",
    text: "Record what the team decided and why in a dedicated log, while keeping discussion focused on updates.",
    icon: ClipboardList,
  },
  {
    index: "07",
    title: "Controlled responder access",
    text: "Incidents are available to assigned responders and administrators. Add teammates to the response by email.",
    icon: Lock,
  },
  {
    index: "08",
    title: "A useful resolution record",
    text: "Capture a resolution note and review incident duration, response milestones, task progress, decisions, and activity.",
    icon: FileText,
  },
];

export const STEPS = [
  {
    time: "01",
    title: "Open the incident",
    text: "Describe the impact, set a severity, and bring the incident team into a shared workspace.",
  },
  {
    time: "02",
    title: "Coordinate the response",
    text: "Assign responders, claim investigation tasks, record decisions, and keep the lifecycle current.",
  },
  {
    time: "03",
    title: "Resolve with context",
    text: "Add a resolution note and leave a clear record of what happened for the next handoff or review.",
  },
];

export const ENGINEERING = [
  {
    title: "Consistent incident states",
    text: "The server validates each lifecycle transition and shares the accepted update with everyone in the room.",
  },
  {
    title: "Reliable task ownership",
    text: "Task claims are checked when they are saved, preventing two responders from becoming the owner of the same task.",
  },
  {
    title: "Current context after reconnect",
    text: "Rejoining the room loads the latest incident state, while the timeline preserves the history of the response.",
  },
  {
    title: "Access stays controlled",
    text: "Only responders and administrators can access an incident. Signing out or resetting a password invalidates earlier sessions.",
  },
];

export const CAPABILITIES = [
  "Shared incident rooms",
  "Live responder presence",
  "Claimable tasks",
  "Decision log",
  "Incident timeline",
  "Resolution summary",
];
