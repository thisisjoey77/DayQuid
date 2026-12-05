"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CalendarConflict, calendarSession } from "./repository";

import { resolvePayee, type PayeeChoice } from "./payees";

export type Tag = { id: string; name: string; color: string; bg: string };
export type Entry = {
  id: string;
  date: string;
  amount: number;
  note: string;
  general: string;
  specific: string;
  context: string[];
};
export type SubscriptionCadence = "monthly" | "yearly";
export type SubscriptionPlan = {
  id: string;
  startsOn: string;
  amount: number;
  cadence: SubscriptionCadence;
};
export type Subscription = {
  id: string;
  general: string;
  specific: string;
  context: string[];
  endsOn: string;
  plans: SubscriptionPlan[];
};
export type Kind = "general" | "specific" | "context";
export type Data = { general: Tag[]; specific: Tag[]; context: Tag[]; entries: Entry[]; subscriptions: Subscription[] };

const uid = () => crypto.randomUUID();

const seed = (): Data => {
  const g = (name: string, color: string, bg: string): Tag => ({ id: uid(), name, color, bg });
  const general = [
    g("Food", "#5c4a1a", "#fbeab8"),
    g("Groceries", "#2f4a22", "#d5e8c8"),
    g("Transportation", "#555555", "#ececea"),
    g("Personal", "#ffffff", "#2f5a4e"),
  ];
  const s = (name: string, color: string, bg: string): Tag => ({ id: uid(), name, color, bg });
  const specific = [
    s("CVS", "#ffffff", "#c0281e"),
    s("Uber", "#ffffff", "#000000"),
    s("Lime", "#000000", "#5fd33e"),
    s("Zipcar", "#ffffff", "#66a52f"),
  ];
  return { general, specific, context: [], entries: [], subscriptions: [] };
};

const sortPlans = (plans: SubscriptionPlan[]) =>
  [...plans].sort((a, b) => a.startsOn.localeCompare(b.startsOn));

type Ctx = {
  ready: boolean;
  loadError: string | null;
  saveError: string | null;
  conflict: CalendarConflict | null;
  draft: Data;
  retryLoad: () => void;
  retrySave: () => void;
  general: Tag[];
  specific: Tag[];
  context: Tag[];
  entries: Entry[];
  subscriptions: Subscription[];
  tag: (kind: Kind, id: string) => Tag | undefined;
  addEntry: (e: Omit<Entry, "id">, payee?: PayeeChoice) => void;
  updateEntry: (id: string, e: Omit<Entry, "id">, payee?: PayeeChoice) => void;
  removeEntry: (id: string) => void;
  addTag: (kind: Kind, name: string) => void;
  updateTag: (kind: Kind, id: string, patch: Partial<Tag>) => void;
  removeTag: (kind: Kind, id: string, replacementId?: string) => void;
  addSubscription: (subscription: Omit<Subscription, "id" | "plans"> & { plans: Omit<SubscriptionPlan, "id">[] }, payee?: PayeeChoice) => void;
  updateSubscription: (id: string, patch: Partial<Pick<Subscription, "general" | "specific" | "context" | "endsOn">>, payee?: PayeeChoice) => void;
  addSubscriptionPlan: (subscriptionId: string, plan: Omit<SubscriptionPlan, "id">) => void;
  removeSubscription: (id: string) => void;
};

const LedgerContext = createContext<Ctx | null>(null);

export function LedgerProvider({ children, userId, token }: { children: ReactNode; userId: string; token: string }) {
  const [data, renderData] = useState<Data>({ general: [], specific: [], context: [], entries: [], subscriptions: [] });
  const currentData = useRef(data);
  const setData = useCallback((change: Data | ((previous: Data) => Data)) => {
    const next = typeof change === "function" ? change(currentData.current) : change;
    currentData.current = next;
    renderData(next);
  }, []);
  const withPayee = useCallback((choice: PayeeChoice | undefined, fallback: string,
    update: (ledger: Data, id: string) => Data) => {
    setData((ledger) => {
      const result = choice ? resolvePayee(ledger.specific, choice) : { id: fallback };
      const next = result.created ? { ...ledger, specific: [...ledger.specific, result.created] } : ledger;
      return update(next, result.id);
    });
  }, [setData]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveAttempt, setSaveAttempt] = useState(0);

  const [conflict, setConflict] = useState<CalendarConflict | null>(null);
  const baseline = useRef<Data | null>(null);
  const session = useRef<ReturnType<typeof calendarSession> | null>(null);

  useEffect(() => {
    let active = true;
    setReady(false);
    setLoadError(null);
    const current = calendarSession(userId, token);
    session.current = current;
    current.load()
      .then((loaded) => {
        if (!active) return;
        const initial = loaded ?? seed();
        baseline.current = initial;
        setData(initial);
        setConflict(null);
        setSaveError(null);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "Could not load calendar data");
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [userId, token, loadAttempt, setData]);

  useEffect(() => {
    const current = session.current;
    if (!current || !ready || loadError || conflict || data === baseline.current) return;
    let active = true;
    const timeout = setTimeout(() => {
      current.save(data)
        .then(() => {
          if (active) { baseline.current = data; setSaveError(null); }
        })
        .catch((error: unknown) => {
          if (active) {
            setSaveError(error instanceof Error ? error.message : "Could not save calendar data");
            if (error instanceof CalendarConflict) setConflict(error);
          }
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [data, ready, userId, token, loadError, saveAttempt, conflict]);

  useEffect(() => {
    function protectDraft(event: BeforeUnloadEvent) {
      if (ready && data !== baseline.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", protectDraft);
    return () => window.removeEventListener("beforeunload", protectDraft);
  }, [data, ready]);

  const tag = useCallback(
    (kind: Kind, id: string) => data[kind].find((t) => t.id === id),
    [data],
  );

  const value = useMemo<Ctx>(
    () => ({
      ready,
      draft: data,
      conflict,
      loadError,
      saveError,
      retryLoad: () => setLoadAttempt((n) => n + 1),
      retrySave: () => setSaveAttempt((n) => n + 1),
      general: data.general,
      specific: data.specific,
      context: data.context,
      entries: data.entries,
      subscriptions: data.subscriptions,
      tag,
      addEntry: (e, payee) =>
        withPayee(payee, e.specific, (d, specific) => ({ ...d, entries: [...d.entries, { ...e, specific, id: uid() }] })),
      updateEntry: (id, e, payee) =>
        withPayee(payee, e.specific, (d, specific) => ({
          ...d,
          entries: d.entries.map((x) => (x.id === id ? { ...x, ...e, specific, id } : x)),
        })),
      removeEntry: (id) =>
        setData((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== id) })),
      addTag: (kind, name) =>
        setData((d) => ({
          ...d,
          [kind]: [...d[kind], { id: uid(), name, color: "#111111", bg: "#ececea" }],
        })),
      updateTag: (kind, id, patch) =>
        setData((d) => ({
          ...d,
          [kind]: d[kind].map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),
      removeTag: (kind, id, replacementId = "") =>
        setData((d) => ({
          ...d,
          [kind]: d[kind].filter((t) => t.id !== id),
          entries: d.entries.map((e) =>
            kind === "context"
              ? { ...e, context: e.context.includes(id)
                  ? [...new Set(e.context.flatMap((tagId) => tagId === id ? (replacementId ? [replacementId] : []) : [tagId]))]
                  : e.context }
              : e[kind] === id ? { ...e, [kind]: replacementId } : e,
          ),
          subscriptions: d.subscriptions.map((subscription) =>
            kind === "context"
              ? { ...subscription, context: subscription.context.includes(id)
                  ? [...new Set(subscription.context.flatMap((tagId) => tagId === id ? (replacementId ? [replacementId] : []) : [tagId]))]
                  : subscription.context }
              : subscription[kind] === id ? { ...subscription, [kind]: replacementId } : subscription,
          ),
        })),
      addSubscription: (subscription, payee) =>
        withPayee(payee, subscription.specific, (d, specific) => ({
          ...d,
          subscriptions: [
            ...d.subscriptions,
            {
              id: uid(),
              ...subscription,
              specific,
              plans: sortPlans(subscription.plans.map((plan) => ({ ...plan, id: uid() }))),
            },
          ],
        })),
      updateSubscription: (id, patch, payee) =>
        withPayee(payee, patch.specific ?? "", (d, specific) => ({
          ...d,
          subscriptions: d.subscriptions.map((subscription) =>
            subscription.id === id ? { ...subscription, ...patch, ...(payee ? { specific } : {}) } : subscription,
          ),
        })),
      addSubscriptionPlan: (subscriptionId, plan) =>
        setData((d) => ({
          ...d,
          subscriptions: d.subscriptions.map((subscription) =>
            subscription.id === subscriptionId
              ? {
                  ...subscription,
                  plans: sortPlans([
                    ...subscription.plans.filter((existing) => existing.startsOn !== plan.startsOn),
                    { ...plan, id: uid() },
                  ]),
                }
              : subscription,
          ),
        })),
      removeSubscription: (id) =>
        setData((d) => ({
          ...d,
          subscriptions: d.subscriptions.filter((subscription) => subscription.id !== id),
        })),
    }),
    [data, ready, loadError, saveError, conflict, tag, withPayee, setData],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export const useLedger = () => {
  const c = useContext(LedgerContext);
  if (!c) throw new Error("useLedger outside provider");
  return c;
};
