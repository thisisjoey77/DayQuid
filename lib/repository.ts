import { api } from "./api";
import { migrateData } from "./migrate";
import type { Data } from "./store";

const endpoint = "/me/calendar/v3";
type Snapshot = { version: 3; revision: number; data: Data | null };

export class CalendarConflict extends Error {
  constructor(public latest: Data | null) {
    super("Another tab saved a newer calendar. Your edits are still in this tab.");
  }
}

function sameDocument(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && sameDocument(left[key], right[key]));
}

function checkSnapshot(snapshot: Snapshot): Snapshot {
  if (snapshot?.version !== 3 || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0 ||
      (snapshot.revision === 0) !== (snapshot.data === null)) {
    throw new Error("The API did not confirm support for versioned calendar saves.");
  }
  const d = snapshot.data;
  if (d !== null && (!d || !Array.isArray(d.general) || !Array.isArray(d.specific) ||
      !Array.isArray(d.context) || !Array.isArray(d.entries) || !Array.isArray(d.subscriptions) ||
      d.entries.some((entry) => !Array.isArray(entry.context)) ||
      d.subscriptions.some((sub) => typeof sub.general !== "string" || !Array.isArray(sub.context) || !Array.isArray(sub.plans)))) {
    throw new Error("The API returned an incomplete calendar.");
  }
  return snapshot;
}

// One session per mounted account. Queued edits use the revision of the last
// acknowledged write from this session, never a revision from a different tab.
export function calendarSession(userId: string, token: string) {
  const legacyKey = `account-site:v1:${userId}`;
  let revision: number | undefined;
  let pending: Data | null = null;
  let queue = Promise.resolve();
  const read = async () => checkSnapshot(await api<Snapshot>(endpoint, { token }));

  async function reconcile() {
    const latest = await read();
    if (latest.revision === revision) return;
    if (pending && latest.revision === revision! + 1 && sameDocument(pending, latest.data)) {
      revision = latest.revision;
      pending = null;
      return;
    }
    throw new CalendarConflict(latest.data);
  }

  async function write(data: Data) {
    if (revision === undefined) throw new Error("Load the calendar before saving.");
    if (pending) {
      const previous = pending;
      await reconcile();
      if (!pending && sameDocument(previous, data)) return;
    }
    pending = data;
    try {
      const saved = checkSnapshot(await api<Snapshot>(endpoint, {
        method: "PUT", token, body: { version: 3, revision, data },
      }));
      if (saved.revision !== revision + 1 || !sameDocument(saved.data, data)) {
        throw new Error("The API did not confirm the complete calendar.");
      }
      revision = saved.revision;
      pending = null;
    } catch (error) {
      if ((error as { status?: number }).status === 409) {
        await reconcile();
        if (!pending) return;
      }
      throw error;
    }
  }

  return {
    async load(): Promise<Data | null> {
      const snapshot = await read();
      revision = snapshot.revision;
      if (snapshot.data) return snapshot.data;

      const raw = localStorage.getItem(legacyKey);
      if (raw === null) return null;
      const imported = migrateData(JSON.parse(raw));
      await write(imported);
      const confirmed = await read();
      if (confirmed.revision !== revision || !sameDocument(imported, confirmed.data)) {
        throw new Error("The legacy calendar import could not be verified. Its browser copy has been retained.");
      }
      if (localStorage.getItem(legacyKey) === raw) localStorage.removeItem(legacyKey);
      return imported;
    },
    save(data: Data) {
      const request = queue.then(() => write(data));
      queue = request.catch(() => undefined);
      return request;
    },
  };
}
