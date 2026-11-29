import type { Data } from "./store";

export function migrateData(value: Data): Data {
  return {
    general: Array.isArray(value.general) ? value.general : [],
    specific: Array.isArray(value.specific) ? value.specific : [],
    context: Array.isArray(value.context) ? value.context : [],
    entries: Array.isArray(value.entries)
      ? value.entries.map((entry) => ({ ...entry, context: Array.isArray(entry.context) ? entry.context : [] }))
      : [],
    subscriptions: Array.isArray(value.subscriptions)
      ? value.subscriptions.map((subscription) => ({
          ...subscription,
          general: subscription.general ?? "",
          context: Array.isArray(subscription.context) ? subscription.context : [],
          endsOn: subscription.endsOn ?? "",
          plans: Array.isArray(subscription.plans)
            ? [...subscription.plans].sort((a, b) => a.startsOn.localeCompare(b.startsOn))
            : [],
        }))
      : [],
  };
}
