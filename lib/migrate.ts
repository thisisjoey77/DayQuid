import type { Data } from "./store";

function legacyArray<T>(value: T[] | undefined): T[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("The legacy calendar contains an invalid list. Its browser copy has been retained.");
  return value;
}

export function migrateData(value: Data): Data {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some((key) => !["general", "specific", "context", "entries", "subscriptions"].includes(key))) {
    throw new Error("Unrecognized legacy calendar. Its browser copy has been retained.");
  }
  return {
    general: legacyArray(value.general),
    specific: legacyArray(value.specific),
    context: legacyArray(value.context),
    entries: legacyArray(value.entries).map((entry) => ({
      ...entry, general: entry.general ?? "", specific: entry.specific ?? "", note: entry.note ?? "",
      context: legacyArray(entry.context),
    })),
    subscriptions: legacyArray(value.subscriptions).map((sub) => ({
      ...sub, general: sub.general ?? "", specific: sub.specific ?? "", endsOn: sub.endsOn ?? "",
      context: legacyArray(sub.context), plans: legacyArray(sub.plans),
    })),
  };
}
