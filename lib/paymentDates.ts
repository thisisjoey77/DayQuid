import { fmt } from "./date";
import type { Entry } from "./store";

type DateRange = { from: string; to: string };
export type PaymentRange = (DateRange & { kind: "payment" | "added" }) |
  { kind: "recent"; minutes: number; now: number };

// New IDs carry the time the payment was entered while staying within the v3 ID contract.
// Legacy IDs stay opaque so existing ledgers can still be read and written by older clients.
export function createPaymentId(addedAt = Date.now()) {
  return `payment-v1-${addedAt}-${crypto.randomUUID()}`;
}

export function paymentAddedAt(id: string): number | null {
  const tagged = /^payment-v1-(\d{1,15})-[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.exec(id);
  return tagged ? Number(tagged[1]) : null;
}

export function paymentsInRange(entries: Entry[], range: PaymentRange) {
  return entries.filter((entry) => {
    if (range.kind === "payment") return range.from <= entry.date && entry.date <= range.to;

    const addedAt = paymentAddedAt(entry.id);
    if (addedAt === null) return false;
    if (range.kind === "recent") return range.now - range.minutes * 60_000 <= addedAt && addedAt <= range.now;

    const addedDate = fmt(new Date(addedAt));
    return range.from <= addedDate && addedDate <= range.to;
  });
}
