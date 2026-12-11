import { Platform } from "react-native";

export type ShiftStatus = "draft" | "published" | "in_progress" | "completed" | "cancelled";
export interface Shift {
  id: string; participantId: string; participantName: string; startsAt: string; endsAt: string;
  status: ShiftStatus; location: string; notes: string;
  clockedInAt?: string; clockedOutAt?: string; completionNote?: string; noteSource?: "manual" | "ai_assisted"; updatedAt?: string;
}

export interface Principal {
  id: string; email: string; firstName: string; lastName: string;
  organisation: { id: string; name: string; slug: string };
  role: string; roleName: string; customRoleId?: string;
  permissions: Partial<Record<string, string[]>>;
}

export const wellbeingLevels = ["great", "good", "okay", "low", "distressed"] as const;
export type Wellbeing = typeof wellbeingLevels[number];
export type NoteSource = "manual" | "ai_assisted" | "voice";
export type NoteStatus = "submitted" | "approved" | "returned";

export interface ShiftNote {
  id: string; shiftId: string; participantId: string; participantName: string; authorUserId?: string; authorName?: string;
  kind: "progress" | "completion"; body: string; wellbeing?: Wellbeing; goals?: string;
  incidentOccurred: boolean; source: NoteSource; transcript?: string;
  hasAudio: boolean; audioContentType?: string; audioSizeBytes?: number; audioDurationSeconds?: number;
  status: NoteStatus; reviewedByName?: string; reviewedAt?: string; reviewComment?: string;
  shiftStartsAt: string; shiftEndsAt: string; createdAt: string; updatedAt: string;
  /** The incident report this note is linked to, by number. */
  incident?: { id: string; number: string } | null;
}

export interface NoteInput {
  body: string; wellbeing?: Wellbeing; goals?: string; incidentOccurred: boolean; source: NoteSource; transcript?: string; incidentNumber?: string;
}
export interface NoteRevision {
  body: string; wellbeing: Wellbeing | null; goals: string | null; incidentOccurred: boolean; source?: NoteSource; transcript?: string | null;
  /** A number links the note to a report; null takes the link off; leave it out to keep what is there. */
  incidentNumber?: string | null;
}

// ── Incident reports ─────────────────────────────────────────────────────────
export const incidentCategories = ["injury", "health", "medication", "behaviour", "abuse_neglect", "property", "missing_person", "vehicle", "near_miss", "complaint", "other"] as const;
export type IncidentCategory = typeof incidentCategories[number];
export const incidentSeverities = ["low", "medium", "high", "critical"] as const;
export type IncidentSeverity = typeof incidentSeverities[number];
export const reportableKinds = ["death", "serious_injury", "abuse_neglect", "unlawful_contact", "sexual_misconduct", "restrictive_practice"] as const;
export type ReportableKind = typeof reportableKinds[number];
export type IncidentStatus = "submitted" | "reviewing" | "actions" | "closed";

export const categoryLabel: Record<IncidentCategory, string> = {
  injury: "Injury or fall", health: "Health or medical", medication: "Medication", behaviour: "Behaviour of concern", abuse_neglect: "Abuse or neglect concern",
  property: "Property damage or loss", missing_person: "Missing person", vehicle: "Vehicle or transport", near_miss: "Near miss", complaint: "Complaint", other: "Something else",
};
export const severityLabel: Record<IncidentSeverity, { label: string; hint: string }> = {
  low: { label: "Low", hint: "No harm, or a small problem sorted on the spot" },
  medium: { label: "Medium", hint: "Minor harm or upset, first aid at most" },
  high: { label: "High", hint: "Harm needing medical care, or a real risk to safety" },
  critical: { label: "Critical", hint: "Serious harm, police, ambulance, or someone missing" },
};
export const reportableLabel: Record<ReportableKind, string> = {
  death: "The death of a person with disability", serious_injury: "A serious injury", abuse_neglect: "Abuse or neglect",
  unlawful_contact: "Unlawful physical or sexual contact, or assault", sexual_misconduct: "Sexual misconduct", restrictive_practice: "A restrictive practice used without authorisation",
};
export const incidentStatusLabel: Record<IncidentStatus, string> = { submitted: "New", reviewing: "Being looked into", actions: "Actions under way", closed: "Closed" };
export const INCIDENT_NUMBER = /^INC-\d{4}-\d{4,}$/;

export interface IncidentSummary {
  id: string; number: string; status: IncidentStatus; category: IncidentCategory; severity: IncidentSeverity; summary: string; occurredAt: string; location?: string;
  participantId?: string; participantName?: string; shiftId?: string; reporterName: string; reportableKind?: ReportableKind; commissionDueAt?: string; createdAt: string;
}
export interface Incident extends IncidentSummary {
  description: string; immediateActions: string; othersInvolved?: string; injury: boolean; medicalAttention: boolean; policeNotified: boolean; policeReference?: string; familyNotified: boolean;
  updates: Array<{ id: string; kind: string; body: string; authorName: string; createdAt: string }>;
}
export interface IncidentInput {
  category: IncidentCategory; severity: IncidentSeverity; occurredAt: string; location?: string; shiftId?: string; participantId?: string; noteId?: string;
  summary: string; description: string; immediateActions: string; othersInvolved?: string;
  injury: boolean; medicalAttention: boolean; policeNotified: boolean; familyNotified: boolean; reportableKind?: ReportableKind;
  /** The police event or reference number, when the police were told. */
  policeReference?: string;
}
export interface IncidentOptions {
  shifts: Array<{ id: string; startsAt: string; endsAt: string; status: string; participantId: string; participantName: string; workerName?: string }>;
  participants: Array<{ id: string; name: string }>;
}
export interface ShiftIncident { id: string; number: string; summary: string; occurredAt: string }
export interface Page<T> { data: T[]; meta: { total: number; limit: number; offset: number } }

// ── Businesses and access codes ──────────────────────────────────────────────
export interface Workspace { id: string; name: string; slug: string; role: string; roleName: string; worksShifts: boolean; contactEmail: string | null }
export interface Workspaces { current: string; linkedThrough: string; workerLimit: number; workerCount: number; workspaces: Workspace[] }
export interface MergeBusiness { id: string; name: string; outcome: "moves" | "both"; role: string; switchedOff: boolean }
export interface MergePreview { other: { name: string; email: string }; businesses: MergeBusiness[]; records: number; blocks: Array<{ code: string; message: string }>; confirmBy: string }
export interface AccessCodeCheck { organisationName: string; firstName: string; lastName: string; email: string; accountExists: boolean; expiresAt: string }
/** "7kq4 m9xp2h" → "7KQ4-M9XP-2H" as the worker types. */
export function formatAccessCode(value: string) {
  const code = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  return [code.slice(0, 4), code.slice(4, 8), code.slice(8)].filter(Boolean).join("-");
}
export const accessCodeComplete = (value: string) => value.replace(/[^A-Za-z0-9]/g, "").length === 10;

// ── Pay and timesheets ───────────────────────────────────────────────────────
export type TimesheetState = "waiting" | "approved" | "in_pay_run" | "paid";

// ── Travel and expenses ──────────────────────────────────────────────────────
export type ClaimKind = "participant_km" | "travel_km" | "travel_time" | "expense";
export type ExpenseCategory = "parking" | "tolls" | "activity" | "meal" | "public_transport" | "other";
export type ClaimStatus = "pending" | "approved" | "rejected";
export interface Claim {
  id: string; shiftId?: string; kind: ClaimKind; quantity: number; amount: number; category?: ExpenseCategory; note: string; status: ClaimStatus; reason?: string;
  hasReceipt: boolean; needsReceipt: boolean; paid: boolean; autoApproved: boolean;
}
export interface ClaimInput { kind: ClaimKind; quantity?: number; amount?: number; category?: ExpenseCategory; note?: string }
export interface ClaimOptions { betweenTravel: boolean; kmRateSet: boolean; kmRate: number | null; receiptRequiredOver: number; categories: Array<{ id: ExpenseCategory; label: string }> }
/** A photo (or PDF) of a receipt on the phone. */
export interface ReceiptFile { uri: string; name: string; type: string }
export const expenseLabel: Record<ExpenseCategory, string> = { parking: "Parking", tolls: "Tolls", activity: "Activity entry or cost", meal: "Meal with the participant", public_transport: "Public transport", other: "Other" };
/** "18 km with the participant", "22 min travelling between shifts", or "Parking · $12.50". */
export const claimText = (claim: Pick<Claim, "kind" | "quantity" | "amount" | "category">) =>
  claim.kind === "expense" ? `${claim.category ? expenseLabel[claim.category] : "Expense"} · ${new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(claim.amount)}`
    : claim.kind === "travel_time" ? `${Math.round(claim.quantity)} min travelling between shifts` : `${claim.quantity} km ${claim.kind === "participant_km" ? "with the participant" : "between shifts"}`;
export interface PaySummary {
  linked: boolean; employeeName?: string; classification?: string; hourlyRate?: number;
  notYetPaid?: { hours: number; approvedHours: number; waitingHours: number; shifts: number };
  nextPayment?: { date: string; gross: number }; lastPayslip?: { id: string; date: string; gross: number; hours: number };
  week?: { shifts: number; next?: string };
  claims?: { waiting: number; approved: number; expenses: number; km: number };
}
export interface TimesheetLine { shiftId: string; date: string; participant: string; location: string; rosteredStart: string; rosteredEnd: string; clockedIn?: string; clockedOut?: string; hours: number; state: TimesheetState; paymentDate?: string; claims: Claim[] }
export interface Timesheets { linked: boolean; from: string; to: string; items: TimesheetLine[]; totals: { hours: number; waiting: number; approved: number; inPayRun: number; paid: number; claims?: { waiting: number; rejected: number; expensesWaiting: number; expensesApproved: number } } }
export interface PayslipSummary { id: string; periodStart: string; periodEnd: string; paymentDate: string; hours: number; gross: number; reimbursements?: number }
export interface Payslip {
  id: string; periodStart: string; periodEnd: string; paymentDate: string; employer: { name: string; abn?: string }; employee: { name: string; classification: string };
  hourlyRate: number; hours: number; gross: number; yearToDate: { from: string; gross: number; hours: number };
  shifts: Array<{ shiftId: string; date: string; participant: string; hours: number; amount: number }>; taxAndSuper: string;
  travelTime?: { minutes: number; hours: number; amount: number };
  reimbursements?: { total: number; km?: { km: number; rate: number; amount: number }; expenses: Array<{ id: string; date: string; label: string; note?: string; amount: number }> };
}
export interface ShiftBrief {
  shiftId: string; location: string; notes?: string;
  participant: { name: string; preferredName?: string; phone?: string; alerts: string[]; communication: Array<{ label: string; value: string }> };
  contact?: { name: string; relationship: string; phone?: string };
  handover?: { body: string; wellbeing?: Wellbeing; author: string; at: string };
}
export interface Recording { uri: string; durationSeconds: number }

/** An API failure with the server's error code, so screens can explain it in plain words. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly fields?: Record<string, string[]>) { super(message); this.name = "ApiError"; }
}
export const isApiError = (error: unknown, code?: string): error is ApiError => error instanceof ApiError && (!code || error.code === code);
export const errorMessage = (error: unknown, fallback = "Something went wrong. Please try again.") => error instanceof Error && error.message ? error.message : fallback;

const platformUrl = Platform.OS === "android" ? process.env.EXPO_PUBLIC_ANDROID_API_URL : Platform.OS === "ios" ? process.env.EXPO_PUBLIC_IOS_API_URL : undefined;
export const baseUrl = (platformUrl || process.env.EXPO_PUBLIC_API_URL)?.replace(/\/$/, "");

const JSON_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 90_000;

let unauthorizedHandler: ((error: ApiError) => void) | undefined;
/** The business the app is showing. Sent with every signed-in request; the server checks the person belongs to it. */
let workspaceId: string | undefined;
export function setWorkspace(id: string | undefined) { workspaceId = id; }
export const currentWorkspace = () => workspaceId;
/** Called when the API rejects the saved session (expired, revoked or suspended), so the app can return to sign in. */
export function onUnauthorized(handler: ((error: ApiError) => void) | undefined) { unauthorizedHandler = handler; }

async function send(path: string, init: RequestInit, token: string | undefined, timeoutMs: number): Promise<Response> {
  if (!baseUrl) throw new ApiError("Set EXPO_PUBLIC_API_URL to your API address.", 0, "NOT_CONFIGURED");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { accept: "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(token && workspaceId ? { "x-provider-workspace": workspaceId } : {}), ...(init.headers as Record<string, string> | undefined) },
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) throw new ApiError("The server took too long to respond. Check your connection and try again.", 0, "TIMEOUT");
    throw new ApiError("Can't reach VivaWorkbench. Check your internet connection and try again.", 0, "NETWORK");
  } finally {
    clearTimeout(timer);
  }
}

async function parse<T>(response: Response, token: string | undefined, envelope: "data" | "page" = "data"): Promise<T> {
  const body = await response.json().catch(() => undefined) as { data?: unknown; meta?: unknown; error?: { code?: string; message?: string; fields?: Record<string, string[]> } } | undefined;
  if (!response.ok) {
    const code = body?.error?.code ?? `HTTP_${response.status}`;
    const error = new ApiError(body?.error?.message ?? `Request failed (${response.status})`, response.status, code, body?.error?.fields);
    if (token && (response.status === 401 || code === "ACCESS_SUSPENDED")) unauthorizedHandler?.(error);
    throw error;
  }
  if (body?.data === undefined) throw new ApiError("The server returned an incomplete response.", response.status, "BAD_RESPONSE");
  return (envelope === "page" ? { data: body.data, meta: body.meta } : body.data) as T;
}

async function request<T>(path: string, options: { method?: string; body?: unknown } = {}, token?: string): Promise<T> {
  const response = await send(path, {
    method: options.method ?? "GET",
    headers: options.body === undefined ? undefined : { "content-type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }, token, JSON_TIMEOUT_MS);
  return parse<T>(response, token);
}

/** Multipart upload. The content-type header is left to fetch so it can add the boundary. */
async function upload<T>(path: string, method: "POST" | "PUT", recording: Recording, token: string, fields: Record<string, string> = {}): Promise<T> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  const extension = recording.uri.split("?")[0].split(".").pop()?.toLowerCase();
  const isWebm = extension === "webm";
  // React Native's FormData accepts a { uri, name, type } descriptor for files on disk.
  form.append("audio", { uri: recording.uri, name: isWebm ? "note.webm" : "note.m4a", type: isWebm ? "audio/webm" : "audio/mp4" } as unknown as Blob);
  const response = await send(path, { method, body: form }, token, UPLOAD_TIMEOUT_MS);
  return parse<T>(response, token);
}

/** A receipt photo or PDF, sent as multipart form data under "file". */
async function uploadReceipt<T>(path: string, file: ReceiptFile, token: string): Promise<T> {
  const form = new FormData();
  form.append("file", { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  const response = await send(path, { method: "PUT", body: form }, token, UPLOAD_TIMEOUT_MS);
  return parse<T>(response, token);
}

const query = (params: Record<string, string | number | undefined>) =>
  Object.entries(params).filter(([, value]) => value !== undefined && value !== "").map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`).join("&");

export const noteAudioUrl = (noteId: string) => `${baseUrl ?? ""}/v1/shift-notes/${noteId}/audio`;

export interface TwoStepChallenge { challengeId: string; email: string; expiresAt: string; resendAfter: number }

export const workerApi = {
  /** A session, or a two-step challenge when the account needs an emailed code first. */
  login: (email: string, password: string) => request<{ token: string; user: Principal } | { twoStep: TwoStepChallenge }>("/v1/auth/mobile-login", { method: "POST", body: { email, password } }),
  verifyLoginCode: (challengeId: string, code: string) => request<{ token: string; user: Principal }>("/v1/auth/login/verify", { method: "POST", body: { challengeId, code } }),
  resendLoginCode: (challengeId: string) => request<{ expiresAt: string; resendAfter: number; sendsLeft: number }>("/v1/auth/login/resend", { method: "POST", body: { challengeId } }),
  /** Forgot password: emails a reset link (it opens the web page to choose a new password). Same answer for any email. */
  forgotPassword: (email: string) => request<{ sent: boolean; message: string }>("/v1/auth/password/forgot", { method: "POST", body: { email } }),
  me: (token: string) => request<Principal>("/v1/auth/me", {}, token),
  logout: async (token: string) => {
    const response = await send("/v1/auth/logout", { method: "POST" }, token, JSON_TIMEOUT_MS);
    if (!response.ok && response.status !== 401) throw new ApiError("Could not end your session. Please try again.", response.status, "LOGOUT_FAILED");
  },

  /** This person's own shifts, whatever their role (a manager who also works shifts sees only theirs here). */
  shifts: (token: string) => request<Shift[]>("/v1/shifts?mine=true", {}, token),
  clockIn: (token: string, id: string) => request<Shift>(`/v1/shifts/${id}/clock-in`, { method: "POST" }, token),
  clockOut: (token: string, id: string, completionNote: string, noteSource: "manual" | "ai_assisted") =>
    request<Shift>(`/v1/shifts/${id}/clock-out`, { method: "POST", body: { completionNote, noteSource } }, token),
  draftNote: (token: string, id: string, observations: string) => request<{ note: string }>(`/v1/shifts/${id}/draft-note`, { method: "POST", body: { observations } }, token),

  shiftNotes: (token: string, shiftId: string) => request<ShiftNote[]>(`/v1/shifts/${shiftId}/notes`, {}, token),
  createNote: (token: string, shiftId: string, input: NoteInput) => request<ShiftNote>(`/v1/shifts/${shiftId}/notes`, { method: "POST", body: input }, token),
  transcribe: (token: string, shiftId: string, recording: Recording) => upload<{ transcript: string }>(`/v1/shifts/${shiftId}/transcribe`, "POST", recording, token),
  myNotes: async (token: string, params: { status?: NoteStatus; limit: number; offset: number }) => {
    const response = await send(`/v1/shift-notes?${query({ mine: "true", ...params })}`, { method: "GET" }, token, JSON_TIMEOUT_MS);
    return parse<Page<ShiftNote>>(response, token, "page");
  },
  note: (token: string, id: string) => request<ShiftNote>(`/v1/shift-notes/${id}`, {}, token),
  reviseNote: (token: string, id: string, revision: NoteRevision) => request<ShiftNote>(`/v1/shift-notes/${id}`, { method: "PATCH", body: revision }, token),
  attachAudio: (token: string, id: string, recording: Recording) =>
    upload<ShiftNote>(`/v1/shift-notes/${id}/audio`, "PUT", recording, token, { durationSeconds: String(Math.min(600, Math.max(0, Math.round(recording.durationSeconds)))) }),

  workspaces: (token: string) => request<Workspaces>("/v1/auth/workspaces", {}, token),
  checkCode: (code: string) => request<AccessCodeCheck>("/v1/auth/access-code/check", { method: "POST", body: { code } }),
  activateWithCode: (input: { code: string; firstName: string; lastName: string; password: string }) =>
    request<{ token: string; user: Principal }>("/v1/auth/access-code/activate", { method: "POST", body: { ...input, mobile: true } }),
  signInWithCode: (input: { code: string; email: string; password: string }) =>
    request<{ token: string; user: Principal }>("/v1/auth/access-code/sign-in", { method: "POST", body: { ...input, mobile: true } }),
  redeemCode: (token: string, code: string) => request<Principal & { alreadyMember?: boolean }>("/v1/auth/access-code/redeem", { method: "POST", body: { code } }, token),

  /** Delete my account: whether it can be closed now, and closing it (the password again). */
  closeAccountCheck: (token: string) => request<{ canClose: boolean; soleOwnerOf: string[] }>("/v1/me/close-account", {}, token),
  closeAccount: (token: string, password: string) => request<{ closed: boolean }>("/v1/me/close-account", { method: "POST", body: { password } }, token),
  // Worker link codes, leaving a business, and combining two sign-ins (see the API's routes/worker-links.ts and routes/sign-in-merge.ts).
  myLinkCode: (token: string) => request<{ waiting?: { createdAt: string; expiresAt: string }; days: number }>("/v1/me/link-code", {}, token),
  makeLinkCode: (token: string) => request<{ code: string; createdAt: string; expiresAt: string }>("/v1/me/link-code", { method: "POST" }, token),
  cancelLinkCode: (token: string) => request<{ cancelled: boolean }>("/v1/me/link-code", { method: "DELETE" }, token),
  leaveBusiness: (token: string, organisationId: string) => request<{ left: string; upcoming: number; next?: Principal }>(`/v1/me/businesses/${encodeURIComponent(organisationId)}/leave`, { method: "POST" }, token),
  startMerge: (token: string, email: string, password: string) => request<{ id: string; email: string; expiresAt: string; resendAfter: number }>("/v1/me/merge", { method: "POST", body: { email, password } }, token),
  resendMerge: (token: string, id: string) => request<{ expiresAt: string; resendAfter: number; sendsLeft: number }>(`/v1/me/merge/${encodeURIComponent(id)}/resend`, { method: "POST" }, token),
  verifyMerge: (token: string, id: string, code: string) => request<MergePreview>(`/v1/me/merge/${encodeURIComponent(id)}/verify`, { method: "POST", body: { code } }, token),
  confirmMerge: (token: string, id: string) => request<{ otherEmail: string; businesses: MergeBusiness[]; records: number }>(`/v1/me/merge/${encodeURIComponent(id)}/confirm`, { method: "POST", body: {} }, token),

  paySummary: (token: string) => request<PaySummary>("/v1/me/pay-summary", {}, token),
  timesheets: (token: string, range: { from?: string; to?: string } = {}) => request<Timesheets>(`/v1/me/timesheets?${query(range)}`, {}, token),
  payslips: (token: string) => request<{ linked: boolean; items: PayslipSummary[] }>("/v1/me/payslips", {}, token),
  payslip: (token: string, id: string) => request<Payslip>(`/v1/me/payslips/${id}`, {}, token),
  shiftBrief: (token: string, shiftId: string) => request<ShiftBrief>(`/v1/shifts/${shiftId}/brief`, {}, token),

  claimOptions: (token: string) => request<ClaimOptions>("/v1/claims/options", {}, token),
  shiftClaims: (token: string, shiftId: string) => request<Claim[]>(`/v1/shifts/${shiftId}/claims`, {}, token),
  addClaims: (token: string, shiftId: string, claims: ClaimInput[]) => request<Claim[]>(`/v1/shifts/${shiftId}/claims`, { method: "POST", body: { claims } }, token),
  updateClaim: (token: string, id: string, input: Partial<Omit<ClaimInput, "kind">>) => request<Claim>(`/v1/claims/${id}`, { method: "PATCH", body: input }, token),
  removeClaim: (token: string, id: string) => request<{ removed: boolean }>(`/v1/claims/${id}`, { method: "DELETE" }, token),
  attachReceipt: (token: string, id: string, file: ReceiptFile) => uploadReceipt<Claim>(`/v1/claims/${id}/receipt`, file, token),

  incidentOptions: (token: string) => request<IncidentOptions>("/v1/incidents/options", {}, token),
  reportIncident: (token: string, input: IncidentInput) => request<Incident>("/v1/incidents", { method: "POST", body: input }, token),
  shiftIncidents: (token: string, shiftId: string) => request<ShiftIncident[]>(`/v1/shifts/${shiftId}/incidents`, {}, token),
  myIncidents: async (token: string, params: { limit: number; offset: number }) => {
    const response = await send(`/v1/incidents?${query({ view: "all", mine: "true", ...params })}`, { method: "GET" }, token, JSON_TIMEOUT_MS);
    return parse<Page<IncidentSummary>>(response, token, "page");
  },
  incident: (token: string, id: string) => request<Incident>(`/v1/incidents/${id}`, {}, token),
  addIncidentUpdate: (token: string, id: string, body: string) => request<Incident>(`/v1/incidents/${id}/updates`, { method: "POST", body: { body } }, token),
};

/** The first field-level message from the API, or its general message. */
export const fieldError = (error: unknown, field: string) => error instanceof ApiError ? error.fields?.[field]?.[0] : undefined;

// ── When I can work ─────────────────────────────────────────────────────────
/** One stretch of a weekday the worker can work. ISO weekday: 1 is Monday. "24:00" means until midnight. */
export interface AvailabilityWindow { weekday: number; starts: string; ends: string }
export interface TimeOff { id: string; startsOn: string; endsOn: string; kind: "leave" | "unavailable"; note?: string }
/** `set` is false until the worker says when they can work; until then they count as available any time. */
export interface Availability { employeeId: string; name: string; set: boolean; windows: AvailabilityWindow[]; leave: TimeOff[] }
export interface TimeOffInput { startsOn: string; endsOn: string; kind: "leave" | "unavailable"; note: string }
export const availabilityApi = {
  mine: (token: string) => request<Availability>("/v1/me/availability", {}, token),
  save: (token: string, windows: AvailabilityWindow[]) => request<Availability>("/v1/me/availability", { method: "PUT", body: { windows } }, token),
  clear: (token: string) => request<Availability>("/v1/me/availability", { method: "PUT", body: { notSet: true } }, token),
  addTimeOff: (token: string, input: TimeOffInput) => request<{ id: string; clashes: Array<{ shiftId: string; startsAt: string }>; availability: Availability }>("/v1/me/time-off", { method: "POST", body: input }, token),
  removeTimeOff: (token: string, id: string) => request<Availability>(`/v1/me/time-off/${id}`, { method: "DELETE" }, token),
};


// ── Running the business: what managers, coordinators, finance and HR use ────
/** A shift on the business's roster, with who is working it. */
export interface RosterShift extends Shift { employeeId?: string; workerName?: string; scheduleId?: string }
/** A notification the server works out from what this person's role may see. */
export interface AppNotification {
  id: string; kind: string; severity: "info" | "warning" | "urgent"; title: string; detail: string; page: string; at: string; read?: boolean;
}
export interface NotificationFeed { items: AppNotification[]; unread: number }
export interface StaffMember { id: string; firstName: string; lastName: string; email: string; phone?: string; jobTitle: string; employmentType: string; status: "onboarding" | "active" | "inactive" | "terminated" }
export interface ParticipantSummary {
  id: string; firstName: string; lastName: string; preferredName?: string; ndisNumber?: string; email?: string; phone?: string;
  status: "intake" | "active" | "inactive" | "exited"; criticalAlerts: string[];
  currentPlan?: { management: string; startsOn: string; endsOn: string; totalBudget: number }; nextShiftAt?: string;
}
export interface WorkerMatch { id: string; name: string; firstName: string; hours: number; supportedBefore: number; availabilitySet: boolean; why: string }
export interface MatchResult { matches: WorkerMatch[]; skipped: Array<{ id: string; name: string; reason: string }> }
export interface ShiftOffer { id: string; shiftId: string; employeeId: string; status: string; message?: string; expiresAt: string; workerName?: string; startsAt?: string; endsAt?: string; participantName?: string; location?: string }
export interface TimesheetRow { shiftId: string; employeeId: string; employeeName: string; participantName: string; date: string; startsAt: string; endsAt: string; hours: number; clocked: boolean; status: "pending" | "approved"; inPayRun: boolean }
export interface ClaimRow extends Claim { shiftId: string; date: string; employeeName?: string; participantName?: string; createdAt: string }
export interface IncidentCounts { open: number; new: number; toNotify: number; reportable: number; closedThisMonth: number; closed: number; all: number }
export interface IncidentPage { data: IncidentSummary[]; meta: { total: number; counts: IncidentCounts; scope: "mine" | "all" } }
export interface BotPresence { id: string; name: string; persona: string; kind: string; role: string; mode: "suggest" | "act"; nextRunAt?: string; lastRunAt?: string; lastSummary?: string; needsYou?: number }
export interface BotFinding { title: string; detail: string; tone?: "info" | "warning" | "done" }
export interface BotRun { id: string; status: "ok" | "failed"; summary: string; findings: BotFinding[]; startedAt: string }

/** This month's AI credits for the business (people who can see AI credits only). */
export interface AiCreditsBrief {
  plan: { key: string; name: string; credits: number }; used: number; planLeft: number; topUpsLeft: number; available: number; percent: number; status: "ok" | "low" | "used_up"; hardStop: boolean;
  month: { key: string; resetsAt: string; resetsOn: string; daysLeft: number }; forecast?: { projected: number; perDay: number; botsPerMonth: number; runsOutOn?: string; withinPlan: boolean };
}
export const creditsApi = { summary: (token: string) => request<{ data: AiCreditsBrief }>("/v1/ai-usage/summary", {}, token).then((result) => result.data) };

export const teamApi = {
  notifications: (token: string) => request<NotificationFeed>("/v1/notifications", {}, token),
  markRead: async (token: string, ids: string[]) => { await send("/v1/notifications/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids }) }, token, JSON_TIMEOUT_MS); },
  /** Everyone's shifts between two instants (needs roster access). */
  roster: (token: string, from: Date, to: Date) => request<RosterShift[]>(`/v1/shifts?${query({ from: from.toISOString(), to: to.toISOString() })}`, {}, token),
  matches: (token: string, shiftId: string) => request<MatchResult>(`/v1/shifts/${shiftId}/matches`, {}, token),
  assign: (token: string, shiftId: string, employeeId: string) => request<RosterShift>(`/v1/shifts/${shiftId}`, { method: "PATCH", body: { employeeId } }, token),
  offer: (token: string, shiftId: string, employeeId: string, message = "") => request<ShiftOffer>(`/v1/shifts/${shiftId}/offers`, { method: "POST", body: { employeeId, message } }, token),
  offersFor: (token: string, shiftId: string) => request<ShiftOffer[]>(`/v1/shift-offers?${query({ shiftId })}`, {}, token),
  myOffers: (token: string) => request<ShiftOffer[]>("/v1/shift-offers/mine", {}, token),
  answerOffer: (token: string, offerId: string, decision: "accept" | "decline") => request<ShiftOffer>(`/v1/shift-offers/${offerId}/${decision}`, { method: "POST" }, token),
  staff: (token: string) => request<StaffMember[]>("/v1/employees?limit=500", {}, token),
  participants: (token: string, search?: string) => request<ParticipantSummary[]>(`/v1/participants?${query({ include: "summary", query: search, limit: 200 })}`, {}, token),
  timesheets: (token: string, from: string, to: string) => request<TimesheetRow[]>(`/v1/finance/timesheets?${query({ from, to })}`, {}, token),
  approveTimesheets: (token: string, shiftIds: string[], approved = true) => request<{ changed: number }>("/v1/finance/timesheets/approval", { method: "POST", body: { shiftIds, approved } }, token),
  claims: (token: string, status: "pending" | "approved" | "rejected" = "pending") => request<ClaimRow[]>(`/v1/finance/claims?${query({ status })}`, {}, token),
  decideClaims: (token: string, claimIds: string[], decision: "approve" | "reject", reason?: string) =>
    request<{ changed: number; told: number }>("/v1/finance/claims/decision", { method: "POST", body: { claimIds, decision, ...(reason ? { reason } : {}) } }, token),
  notesToReview: async (token: string, params: { limit: number; offset: number }) => {
    const response = await send(`/v1/shift-notes?${query({ status: "submitted", ...params })}`, { method: "GET" }, token, JSON_TIMEOUT_MS);
    return parse<Page<ShiftNote>>(response, token, "page");
  },
  reviewNote: (token: string, noteId: string, decision: "approved" | "returned", comment?: string) =>
    request<ShiftNote>(`/v1/shift-notes/${noteId}/review`, { method: "POST", body: { decision, ...(comment ? { comment } : {}) } }, token),
  incidents: async (token: string, params: { view: "open" | "reportable" | "closed" | "all"; limit: number; offset: number }) => {
    const response = await send(`/v1/incidents?${query(params)}`, { method: "GET" }, token, JSON_TIMEOUT_MS);
    return parse<IncidentPage>(response, token, "page");
  },
  setIncidentStatus: (token: string, id: string, status: IncidentStatus) => request<Incident>(`/v1/incidents/${id}`, { method: "PATCH", body: { status } }, token),
  bots: (token: string) => request<{ manager?: boolean; bots: BotPresence[] }>("/v1/bots/presence", {}, token),
  botRuns: (token: string, botId: string) => request<BotRun[]>(`/v1/bots/${botId}/runs`, {}, token),
};

// ── Policies and procedures (document control; see the API's routes/documents.ts) ──
export type DocumentKind = "policy" | "procedure" | "form" | "guide" | "plan" | "other";
export type DocumentArea = "governance" | "rights" | "supports" | "environment" | "workforce" | "incidents" | "risk" | "clinical" | "privacy" | "other";
export type DocumentStatus = "draft" | "active" | "archived";
export type DocumentReviewState = "not_set" | "overdue" | "due_soon" | "ok";
export type DocumentReadState = "acknowledged" | "overdue" | "to_read" | "not_needed";
export interface DocumentFile { id: string; versionNo: number; fileName: string; sizeBytes: number; needsAcknowledgement: boolean; publishedAt: string }
/** A document in the library, as this person sees it. */
export interface MyDocument {
  id: string; reference: string; title: string; kind: DocumentKind; area: DocumentArea; summary?: string; ownerName?: string; current?: DocumentFile; nextReviewOn?: string;
  mine: boolean; state: DocumentReadState; openedAt?: string; acknowledgedAt?: string; dueAt?: string;
}
/** A document on the register (people who look after compliance). */
export interface RegisterDocument {
  id: string; reference: string; title: string; kind: DocumentKind; area: DocumentArea; summary?: string; status: DocumentStatus;
  ownerName?: string; reviewMonths: number; nextReviewOn?: string; lastReviewedOn?: string; reviewState: DocumentReviewState; acknowledgeWithinDays: number;
  current?: DocumentFile; required?: { versionNo: number; publishedAt: string };
  readers: { required: number; acknowledged: number; opened: number; overdue: number; percent: number }; updatedAt: string;
}
export interface DocumentReader { userId: string; name: string; role: string; state: DocumentReadState; openedAt?: string; acknowledgedAt?: string; acknowledgedVersionNo?: number; dueAt?: string }
export interface RegisterDocumentDetail extends RegisterDocument { people: DocumentReader[]; today: string; versions: Array<{ id: string; versionNo: number; status: "draft" | "published" | "superseded"; fileName: string; contentType: string; publishedAt?: string }> }

const documentPath = (id: string, rest = "") => `/v1/documents/${encodeURIComponent(id)}${rest}`;
export const documentsApi = {
  access: (token: string) => request<{ read: boolean; manage: boolean; ready: boolean; emailReady: boolean }>("/v1/documents/access", {}, token),
  mine: async (token: string) => {
    const response = await send("/v1/documents/mine", { method: "GET" }, token, JSON_TIMEOUT_MS);
    return parse<{ data: MyDocument[]; meta: { today: string } }>(response, token, "page");
  },
  register: async (token: string) => {
    const response = await send("/v1/documents", { method: "GET" }, token, JSON_TIMEOUT_MS);
    return parse<{ data: RegisterDocument[]; meta: { today: string; manage: boolean } }>(response, token, "page");
  },
  get: (token: string, id: string) => request<RegisterDocumentDetail>(documentPath(id), {}, token),
  acknowledge: (token: string, id: string) => request<{ versionId: string; versionNo: number; acknowledgedAt: string }>(documentPath(id, "/acknowledge"), { method: "POST" }, token),
  remind: (token: string, id: string) => request<{ sent: number; failed: number }>(documentPath(id, "/remind"), { method: "POST" }, token),
  reviewed: (token: string, id: string) => request<RegisterDocumentDetail>(documentPath(id, "/reviewed"), { method: "POST", body: {} }, token),
  /** The file's address. Opening it records that this person opened the version in use. */
  fileUrl: (id: string, versionId: string) => `${baseUrl ?? ""}${documentPath(id, `/versions/${encodeURIComponent(versionId)}/download`)}`,
};

// ── Add a worker by code (the business's side of link codes) ──
export interface WorkerLinkPreview {
  firstName: string; lastName: string; /** Masked: a•••s@gmail.com */ email: string; expiresAt: string;
  membership: "active" | "suspended" | "none";
  tiedRecord?: { id: string; name: string };
  suggestions: Array<{ id: string; name: string; email: string; jobTitle: string; status: string; reason: "email" | "name" }>;
  atLimit: boolean;
}
export type WorkerLinkChoice = { employeeId: string } | { newWorker: { jobTitle: string; employmentType: string; status: "active" | "onboarding" } };
export const workerLinksApi = {
  check: (token: string, code: string) => request<WorkerLinkPreview>("/v1/workers/link-code/check", { method: "POST", body: { code } }, token),
  accept: (token: string, input: { code: string } & WorkerLinkChoice) =>
    request<{ employeeId: string; name: string; created: boolean; joined: boolean; reactivated: boolean; emailed: boolean }>("/v1/workers/link-code/accept", { method: "POST", body: input }, token),
};
