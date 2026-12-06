import { cleanupPayeeTarget } from "./importPayees";
import { resolvePayee } from "./payees";
import type { Data, Tag } from "./store";

type Source = { payee: Tag; payments: number; subscriptions: number };
type CleanupGroup = { name: string; destination?: Tag; sources: Source[] };

export function planPayeeCleanup(data: Data) {
  const payments = new Map<string, number>();
  const subscriptions = new Map<string, number>();
  for (const { specific } of data.entries) payments.set(specific, (payments.get(specific) ?? 0) + 1);
  for (const { specific } of data.subscriptions) subscriptions.set(specific, (subscriptions.get(specific) ?? 0) + 1);

  const payeeIds = new Map<string, number>();
  for (const { id } of data.specific) payeeIds.set(id, (payeeIds.get(id) ?? 0) + 1);

  const groups = new Map<string, CleanupGroup>();
  for (const payee of data.specific) {
    if (payee.archived || payeeIds.get(payee.id) !== 1) continue;
    const target = cleanupPayeeTarget(payee.name, data.specific);
    if (!target || (target.payee && payeeIds.get(target.payee.id) !== 1)) continue;
    const group = groups.get(target.name) ?? { name: target.name, destination: target.payee, sources: [] };
    group.sources.push({
      payee,
      payments: payments.get(payee.id) ?? 0,
      subscriptions: subscriptions.get(payee.id) ?? 0,
    });
    groups.set(group.name, group);
  }
  return [...groups.values()].sort((a, b) =>
    (a.destination?.name ?? a.name).localeCompare(b.destination?.name ?? b.name));
}

export function applyPayeeCleanup(data: Data, groups: CleanupGroup[], selected: ReadonlySet<string>): Data {
  const sources = new Set(groups.flatMap((group) => group.sources)
    .filter(({ payee }) => selected.has(payee.id)).map(({ payee }) => payee.id));
  if (!sources.size) return data;

  const specific = data.specific.filter((payee) => !sources.has(payee.id));
  const replacements = new Map<string, string>();
  for (const group of groups) {
    const used = group.sources.filter((source) =>
      sources.has(source.payee.id) && (source.payments || source.subscriptions));
    if (!used.length) continue;
    const choice = group.destination ? { id: group.destination.id, text: "" } : { id: "", text: group.name };
    const result = resolvePayee(specific, choice);
    if (result.created) specific.push(result.created);
    for (const source of used) replacements.set(source.payee.id, result.id);
  }

  function reassign<T extends { specific: string }>(record: T): T {
    const replacement = replacements.get(record.specific);
    return replacement ? { ...record, specific: replacement } : record;
  }

  return { ...data, specific, entries: data.entries.map(reassign), subscriptions: data.subscriptions.map(reassign) };
}
