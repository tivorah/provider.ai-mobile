import type { Principal } from "./api";

/**
 * What this person's role lets them do in the business that is showing, read from the permissions the server sent at
 * sign-in. It only decides what the app offers: the server checks every request again, so nothing here grants access.
 */
export function can(principal: Principal, resource: string, action: string) {
  return principal.permissions?.[resource]?.includes(action) ?? false;
}

export interface Abilities {
  /** Clocks in and out of their own shifts. */
  worksShifts: boolean;
  /** Sees everyone's shifts. */
  seesRoster: boolean;
  /** Assigns workers and offers open shifts. */
  fillsShifts: boolean;
  reviewsNotes: boolean;
  seesTimesheets: boolean;
  approvesTimesheets: boolean;
  seesClaims: boolean;
  approvesClaims: boolean;
  seesAllIncidents: boolean;
  managesIncidents: boolean;
  seesTeam: boolean;
  /** Adds someone who already uses VivaWorkbench elsewhere, with their link code. */
  addsWorkers: boolean;
  seesParticipants: boolean;
  seesBots: boolean;
  /** This month's AI credits (owners, administrators and roles given the permission). */
  seesAiCredits: boolean;
  /** Anything to approve or review at all, so the "To do" tab is worth showing. */
  approves: boolean;
  /** Runs any part of the business, as opposed to only working shifts. */
  manages: boolean;
}

export function abilities(principal: Principal): Abilities {
  const has = (resource: string, action: string) => can(principal, resource, action);
  const admin = has("organisation", "admin");
  const result = {
    worksShifts: has("roster", "perform"),
    seesRoster: has("roster", "read"),
    fillsShifts: has("roster", "manage"),
    reviewsNotes: has("shift_notes", "review"),
    seesTimesheets: has("finance", "read"),
    approvesTimesheets: has("finance", "manage"),
    seesClaims: has("finance", "read"),
    approvesClaims: has("finance", "manage"),
    seesAllIncidents: has("compliance", "read") || admin,
    managesIncidents: has("compliance", "manage"),
    seesTeam: has("workforce", "read"),
    addsWorkers: has("workforce", "manage") || has("access", "manage"),
    seesParticipants: has("participants", "read"),
    seesBots: admin,
    seesAiCredits: has("ai_usage", "read"),
  };
  const approves = result.reviewsNotes || result.approvesTimesheets || result.approvesClaims || result.managesIncidents;
  // A support worker can read their own roster; "manages" means more than that.
  const manages = result.fillsShifts || result.seesTeam || result.seesParticipants || result.seesTimesheets || result.seesAllIncidents || result.reviewsNotes || result.seesAiCredits || admin;
  return { ...result, approves, manages };
}
