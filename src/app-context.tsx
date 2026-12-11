import { createContext, useContext } from "react";
import type { Principal, RosterShift, Shift, ShiftNote, StaffMember } from "./api";
import type { TabKey } from "./components/TabBar";

/** Screens pushed over the tabs. */
export type Route =
  | { name: "shift"; shiftId: string }
  | { name: "clock-out"; shiftId: string }
  | { name: "note-editor"; shiftId: string; note?: ShiftNote }
  | { name: "note"; noteId: string; note?: ShiftNote }
  /** Report an incident. With a shift it is filed against that shift; `onReported` hands the new number back (e.g. to the note being written). */
  | { name: "report-incident"; shiftId?: string; onReported?: (number: string) => void }
  | { name: "my-incidents" }
  | { name: "incident"; incidentId: string }
  /** Add another business to this sign-in with the access code it gave. */
  | { name: "add-business" }
  | { name: "link-code" }
  | { name: "combine-sign-ins" }
  | { name: "delete-account" }
  /** Policies and procedures: read and confirm; the register for people who look after compliance. */
  | { name: "policies" }
  | { name: "policy"; documentId: string }
  /** Add someone who already uses VivaWorkbench elsewhere, with their link code. */
  | { name: "add-worker"; onAdded?: () => void }
  | { name: "payslip"; payslipId: string }
  /** Travel and expenses on a shift: see, change, add a receipt, or add something forgotten. */
  | { name: "claims"; shiftId: string; title?: string }
  /** Weekly hours and days away. */
  | { name: "availability" }
  // ── For people who run the business ──
  /** Everyone's shifts on one day (today unless given, as "2026-11-30"). */
  | { name: "roster-day"; day?: string }
  /** Find someone for a shift without a worker: suggestions, offers and assigning. */
  | { name: "fill-shift"; shiftId: string; shift?: RosterShift; onFilled?: () => void }
  | { name: "participants"; search?: string }
  | { name: "person"; person: StaffMember }
  | { name: "bots" }
  /** Every incident report the role may see, with the NDIS Commission clock. */
  | { name: "incidents-review" }
  /** Approvals and reviews, for when "To do" is not one of the tabs. */
  | { name: "todo" }
  /** The team directory, for when it is not one of the tabs. */
  | { name: "team" }
  /** Pay and My notes, for people whose tabs are taken by managing the business. */
  | { name: "my-pay" }
  | { name: "my-notes" };

export interface Navigation {
  tab: TabKey;
  setTab: (tab: TabKey) => void;
  push: (route: Route) => void;
  pop: () => void;
  /** Replace the top screen (e.g. after saving a note, show it). */
  replace: (route: Route) => void;
}

export interface Session {
  token: string;
  principal: Principal;
  signOut: () => Promise<void>;
  shifts: Shift[];
  shiftsState: "loading" | "ready" | "error";
  shiftsError: string;
  refreshShifts: () => Promise<void>;
  upsertShift: (shift: Shift) => void;
  /** Increments whenever a note is created or changed, so lists can reload. */
  notesVersion: number;
  notesChanged: () => void;
  /** Show another business this sign-in works for. Reloads everything for it. */
  switchBusiness: (organisationId: string, name?: string) => Promise<void>;
  /** A short message across the top, e.g. "Now showing Harbour Care". */
  announce: (message: string) => void;
}

export const NavigationContext = createContext<Navigation | null>(null);
export const SessionContext = createContext<Session | null>(null);

export function useNavigation() {
  const value = useContext(NavigationContext);
  if (!value) throw new Error("useNavigation outside NavigationContext");
  return value;
}
export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession outside SessionContext");
  return value;
}
