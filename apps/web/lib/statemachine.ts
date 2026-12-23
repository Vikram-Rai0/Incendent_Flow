// lib/statemachine.ts
// Client-side copy of the incident state machine
// Used to derive allowedTransitions from the current status
// without relying on the server to send them

export type IncidentStatus =
  | "DETECTED"
  | "ACKNOWLEDGED"
  | "INVESTIGATING"
  | "IDENTIFIED"
  | "MITIGATING"
  | "RESOLVED"
  | "CLOSED";

export const STATUS_ORDER: IncidentStatus[] = [
  "DETECTED",
  "ACKNOWLEDGED",
  "INVESTIGATING",
  "IDENTIFIED",
  "MITIGATING",
  "RESOLVED",
  "CLOSED",
];

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  DETECTED: "Detected",
  ACKNOWLEDGED: "Acknowledged",
  INVESTIGATING: "Investigating",
  IDENTIFIED: "Identified",
  MITIGATING: "Mitigating",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export function isIncidentStatus(status: string): status is IncidentStatus {
  return Object.prototype.hasOwnProperty.call(STATUS_LABELS, status);
}

const VALID_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  DETECTED: ["ACKNOWLEDGED"],
  ACKNOWLEDGED: ["INVESTIGATING"],
  INVESTIGATING: ["IDENTIFIED"],
  IDENTIFIED: ["MITIGATING", "INVESTIGATING"],
  MITIGATING: ["RESOLVED", "INVESTIGATING"],
  RESOLVED: ["CLOSED"],
  CLOSED: [],
};

export function getAllowedTransitions(status: IncidentStatus): IncidentStatus[] {
  return VALID_TRANSITIONS[status] ?? [];
}