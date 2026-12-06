import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { teamApi } from "./api";
import { abilities, type Abilities } from "./access";
import { useSession } from "./app-context";
import { isoDay } from "./format";

/** How many things are waiting on this person, by kind. `undefined` means their role does not see that kind. */
export interface Waiting { notes?: number; timesheets?: number; claims?: number; incidents?: number; toNotify?: number; offers?: number }
interface Work { can: Abilities; waiting: Waiting; loaded: boolean; /** Approvals and reviews waiting, for the "To do" badge. */ todo: number; refresh: () => Promise<void> }

const WorkContext = createContext<Work | null>(null);

/** The fortnight of timesheets the app offers to approve: the last 14 days up to today. */
export function timesheetWindow(now = new Date()) {
  const from = new Date(now); from.setDate(from.getDate() - 13);
  return { from: isoDay(from), to: isoDay(now) };
}

/**
 * Counts of what is waiting, read with the same API calls the screens use (each one is checked by the server against the
 * person's role). A count the server refuses or cannot answer is simply left out.
 */
export function WorkProvider({ children }: { children: ReactNode }) {
  const { token, principal } = useSession();
  const can = useMemo(() => abilities(principal), [principal]);
  const [waiting, setWaiting] = useState<Waiting>({});
  const [loaded, setLoaded] = useState(false);
  const active = useRef(true);
  useEffect(() => () => { active.current = false; }, []);

  const refresh = useCallback(async () => {
    const { from, to } = timesheetWindow();
    const ask = <T,>(allowed: boolean, read: () => Promise<T>) => (allowed ? read().catch(() => undefined) : Promise.resolve(undefined));
    const [notes, timesheets, claims, incidents, offers] = await Promise.all([
      ask(can.reviewsNotes, () => teamApi.notesToReview(token, { limit: 1, offset: 0 })),
      ask(can.approvesTimesheets, () => teamApi.timesheets(token, from, to)),
      ask(can.approvesClaims, () => teamApi.claims(token, "pending")),
      ask(can.seesAllIncidents, () => teamApi.incidents(token, { view: "open", limit: 1, offset: 0 })),
      ask(can.worksShifts, () => teamApi.myOffers(token)),
    ]);
    if (!active.current) return;
    setWaiting({
      notes: notes?.meta.total,
      timesheets: timesheets?.filter((row) => row.status === "pending" && !row.inPayRun).length,
      claims: claims?.length,
      incidents: incidents?.meta.counts.new,
      toNotify: incidents?.meta.counts.toNotify,
      offers: offers?.filter((offer) => offer.status === "pending").length,
    });
    setLoaded(true);
  }, [can, token]);

  useEffect(() => { void refresh(); }, [refresh]);

  const todo = (can.reviewsNotes ? waiting.notes ?? 0 : 0) + (can.approvesTimesheets ? waiting.timesheets ?? 0 : 0) + (can.approvesClaims ? waiting.claims ?? 0 : 0) + (can.managesIncidents ? waiting.incidents ?? 0 : 0);
  const value = useMemo<Work>(() => ({ can, waiting, loaded, todo, refresh }), [can, waiting, loaded, todo, refresh]);
  return <WorkContext.Provider value={value}>{children}</WorkContext.Provider>;
}

export function useWork() {
  const value = useContext(WorkContext);
  if (!value) throw new Error("useWork outside WorkProvider");
  return value;
}
