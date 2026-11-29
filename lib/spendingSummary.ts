import type { Entry, Kind } from "./store";

export function spendingByTag(entries: Entry[], kind: Kind): [string, number][] {
  const sums = new Map<string, number>();
  for (const entry of entries) {
    const ids = kind === "context"
      ? [...new Set(entry.context.filter(Boolean))]
      : [entry[kind]];
    if (!ids.length) ids.push("");
    for (const id of ids) sums.set(id, (sums.get(id) ?? 0) + entry.amount);
  }
  return [...sums.entries()].sort((a, b) => b[1] - a[1]);
}
