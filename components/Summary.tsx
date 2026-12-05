"use client";

import { useLedger, type Entry, type Kind } from "@/lib/store";
import { money } from "@/lib/date";
import { spendingByTag } from "@/lib/spendingSummary";
import { Chip } from "./Chip";
import { SlidingTabs } from "./SlidingTabs";

function Group({ kind, title, entries, total }: {
  kind: Kind;
  title: string;
  entries: Entry[];
  total: number;
}) {
  const { tag } = useLedger();
  const rows = spendingByTag(entries, kind, (id) => Boolean(tag(kind, id)));
  return (
    <div className="group">
      <h2>{title}</h2>
      {kind === "context" && <p className="muted small">A payment can have multiple context tags, so totals may overlap.</p>}
      {rows.length === 0 && <p className="muted small">Nothing yet.</p>}
      {rows.map(([id, sum]) => (
        <div key={id} className="srow">
          <div className="srow-top">
            <Chip tag={tag(kind, id)} fallback={kind === "general" ? "Uncategorized" : kind === "specific" ? "No payee" : "Untagged"} />
            <span>{money(sum)}</span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${total ? (sum / total) * 100 : 0}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Summary({ entries, subscriptions, total, subscriptionTotal }: { entries: Entry[]; subscriptions: Entry[]; total: number; subscriptionTotal: number }) {
  const combinedTotal = total + subscriptionTotal;
  const subscriptionShare = combinedTotal ? (subscriptionTotal / combinedTotal) * 100 : 0;
  const spending = [...entries, ...subscriptions];
  return (
    <div>
      <div className="group">
        <h2>Total</h2>
        <div className="big">{money(combinedTotal)}</div>
        <p className="muted small">{entries.length} manual payments</p>
        <p className="muted small">
          Scheduled subscriptions: {money(subscriptionTotal)} ({subscriptionShare.toFixed(1)}%)
        </p>
      </div>
      <SlidingTabs
        label="Spending breakdown"
        items={[
          { id: "general", label: "Category", content: <Group kind="general" title="By category" entries={spending} total={combinedTotal} /> },
          { id: "specific", label: "Payee", content: <Group kind="specific" title="By payee" entries={spending} total={combinedTotal} /> },
          { id: "context", label: "Context", content: <Group kind="context" title="By context" entries={spending} total={combinedTotal} /> },
        ]}
      />
    </div>
  );
}
