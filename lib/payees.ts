import type { Entry, Tag } from "./store";
import { merchantPalette } from "./importPayees";

export type PayeeChoice = { id: string; text: string };
export const blankPayee: PayeeChoice = { id: "", text: "" };

const matchKey = (text: string) => text.trim().toLowerCase();

export function resolvePayee(tags: Tag[], choice: PayeeChoice): { id: string; created?: Tag } {
  // Keep a historical reference even if its definition is missing.
  if (choice.id) return { id: choice.id };
  const name = choice.text.trim();
  if (!name) return { id: "" };
  if ([...name].length > 50) throw new Error("Use a payee name of 50 characters or fewer.");
  const matches = tags.filter((tag) => matchKey(tag.name) === matchKey(name));
  if (matches.length > 1) throw new Error("Several payees have this name. Select one from the list.");
  if (matches.length === 1 && matches[0].archived) throw new Error("This payee is archived. Restore it in Organize to use it again.");
  if (matches.length === 1) return { id: matches[0].id };
  if (tags.length >= 500) throw new Error("Your directory has 500 payees. Select one or clear the payee field.");
  const palette = merchantPalette(name) ?? { color: "#111111", bg: "#ececea" };
  const created = { id: crypto.randomUUID(), name, accent: false, ...palette };
  return { id: created.id, created };
}

export function rankPayees(tags: Tag[], entries: Entry[]) {
  const counts = new Map<string, number>();
  const recent = new Map<string, string>();
  for (const entry of entries) {
    counts.set(entry.specific, (counts.get(entry.specific) ?? 0) + 1);
    if (entry.date > (recent.get(entry.specific) ?? "")) recent.set(entry.specific, entry.date);
  }
  return tags.filter((tag) => !tag.archived).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) ||
    (recent.get(b.id) ?? "").localeCompare(recent.get(a.id) ?? ""));
}
