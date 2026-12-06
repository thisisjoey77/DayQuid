"use client";

import { useEffect, useMemo, useState } from "react";
import { fmt, money } from "@/lib/date";
import { useLedger, type Subscription, type SubscriptionCadence } from "@/lib/store";
import { blankPayee } from "@/lib/payees";
import { OptionSelect } from "./OptionSelect";
import { PayeeField } from "./PayeeField";
import { Chip } from "./Chip";
import { ContextSelect, TagSelect } from "./TagSelect";

const cadenceOptions = [{ id: "monthly", label: "Monthly" }, { id: "yearly", label: "Yearly" }];

function cadenceLabel(cadence: SubscriptionCadence) {
  return cadence === "monthly" ? "month" : "year";
}

function currentPlan(subscription: Subscription, onDate: string) {
  const sorted = [...subscription.plans].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return sorted.filter((plan) => plan.startsOn <= onDate).at(-1) ?? sorted[0];
}

function SubscriptionCard({ subscription }: { subscription: Subscription }) {
  const { general, specific, context, updateSubscription, addSubscriptionPlan, removeSubscription } = useLedger();
  const today = useMemo(() => fmt(new Date()), []);
  const [payee, setPayee] = useState({ id: subscription.specific, text: "" });
  const [payeeError, setPayeeError] = useState("");
  useEffect(() => { setPayee({ id: subscription.specific, text: "" }); }, [subscription.specific]);
  const [endsOn, setEndsOn] = useState(subscription.endsOn);
  const [planAmount, setPlanAmount] = useState("");
  const [planCadence, setPlanCadence] = useState<SubscriptionCadence>("monthly");
  const [planStartsOn, setPlanStartsOn] = useState(today);
  const tag = specific.find((entry) => entry.id === subscription.specific);
  const active = !subscription.endsOn || subscription.endsOn >= today;
  const plans = [...subscription.plans].sort((a, b) => b.startsOn.localeCompare(a.startsOn));
  const plan = currentPlan(subscription, today);

  useEffect(() => {
    setEndsOn(subscription.endsOn);
  }, [subscription.endsOn]);

  return (
    <details className={"subscription-card" + (active ? "" : " inactive")}>
      <summary className="subscription-head">
        <div className="subscription-meta">
          <Chip tag={tag} fallback="No payee" />
          {subscription.endsOn && (
            <span className="muted small">{active ? "Ends" : "Ended"} {subscription.endsOn}</span>
          )}
        </div>
        <span className="subscription-price">
          <strong>{plan ? money(plan.amount) : "No plan"}</strong>
          {plan && <span className="muted"> / {cadenceLabel(plan.cadence)}</span>}
          <span className="view-chevron" aria-hidden="true" />
        </span>
      </summary>
      <div className="subscription-body">
        <section className="subscription-section">
          <h3>Details</h3>
          <div className="subscription-fields">
            <div>
              <span className="field-caption">Category</span>
              <TagSelect value={subscription.general} tags={general} placeholder="Uncategorized" label="Subscription category"
                onChange={(id) => updateSubscription(subscription.id, { general: id })} />
            </div>
            <div>
              <span className="field-caption">Payee</span>
              <div className="subscription-inline">
                <PayeeField value={payee} onChange={(next) => { setPayee(next); setPayeeError(""); }} />
                {(payee.id !== subscription.specific || payee.text) && (
                  <button className="btn" type="button" onClick={() => {
                    try {
                      const normalized = payee.text.trim().toLowerCase();
                      updateSubscription(subscription.id, {}, payee);
                      if (normalized && normalized === tag?.name.trim().toLowerCase()) {
                        setPayee({ id: subscription.specific, text: "" });
                      }
                      setPayeeError("");
                    } catch (cause) { setPayeeError((cause as Error).message); }
                  }}>Save payee</button>
                )}
              </div>
              {payeeError && <p className="err" role="alert">{payeeError}</p>}
            </div>
            <div>
              <span className="field-caption">Tags</span>
              <ContextSelect value={subscription.context} tags={context} placeholder="Choose tags"
                onChange={(ids) => updateSubscription(subscription.id, { context: ids })} />
            </div>
            <form className="subscription-end" onSubmit={(event) => {
              event.preventDefault();
              updateSubscription(subscription.id, { endsOn });
            }}>
              <label>End date<input type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} /></label>
              <button className="btn" type="submit" disabled={endsOn === subscription.endsOn}>Save date</button>
              {subscription.endsOn && <button className="link" type="button" onClick={() => {
                setEndsOn("");
                updateSubscription(subscription.id, { endsOn: "" });
              }}>Remove end date</button>}
            </form>
          </div>
        </section>
        <section className="subscription-section">
          <h3>Billing</h3>
          {plans.length > 0 ? (
            <div className="subscription-history" aria-label="Plan history">
              {plans.map((entry) => (
                <div key={entry.id} className="subscription-history-row">
                  <time dateTime={entry.startsOn}>{entry.startsOn}</time>
                  <span>{entry.cadence === "monthly" ? "Monthly" : "Yearly"}</span>
                  <strong>{money(entry.amount)}</strong>
                </div>
              ))}
            </div>
          ) : <p className="muted small">No billing history yet.</p>}
          <form className="subscription-plan-form" onSubmit={(event) => {
            event.preventDefault();
            const amount = parseFloat(planAmount);
            if (!Number.isFinite(amount) || amount <= 0 || !planStartsOn) return;
            addSubscriptionPlan(subscription.id, { startsOn: planStartsOn, amount, cadence: planCadence });
            setPlanAmount("");
          }}>
            <h4>Change billing plan</h4>
            <label>Amount<input type="number" inputMode="decimal" step="0.01" min="0.01"
              value={planAmount} onChange={(event) => setPlanAmount(event.target.value)} required /></label>
            <div className="select-field"><span className="field-caption">Cycle</span>
              <OptionSelect label="Billing plan cycle" value={planCadence} options={cadenceOptions}
                onChange={(value) => setPlanCadence(value as SubscriptionCadence)} />
            </div>
            <label>Effective date<input type="date" value={planStartsOn} onChange={(event) => setPlanStartsOn(event.target.value)} required /></label>
            <button className="btn primary" type="submit">Save change</button>
          </form>
        </section>
        <footer className="subscription-footer">
          <button className="btn danger" type="button" onClick={() => removeSubscription(subscription.id)}>Delete subscription</button>
        </footer>
      </div>
    </details>
  );
}

export function Subscriptions() {
  const { general, context, subscriptions, addSubscription } = useLedger();
  const today = useMemo(() => fmt(new Date()), []);
  const [payee, setPayee] = useState(blankPayee);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    specific: "",
    general: "",
    context: [] as string[],
    amount: "",
    cadence: "monthly" as SubscriptionCadence,
    startsOn: today,
    endsOn: "",
  });

  const active = subscriptions
    .filter((entry) => !entry.endsOn || entry.endsOn >= today)
    .sort((a, b) => a.id.localeCompare(b.id));
  const inactive = subscriptions
    .filter((entry) => entry.endsOn && entry.endsOn < today)
    .sort((a, b) => (b.endsOn || "").localeCompare(a.endsOn || ""));

  return (
    <div className="subscriptions-page">
      <section className="subscription-new">
        <h1>Subscriptions</h1>
        <form
          className="subscription-form"
          onSubmit={(event) => {
            event.preventDefault();
            const amount = parseFloat(form.amount);
            if (!isFinite(amount) || amount <= 0 || !form.startsOn) return;
            try {
              addSubscription({
                general: form.general,
                specific: form.specific,
                context: form.context,
                endsOn: form.endsOn,
                plans: [{ startsOn: form.startsOn, amount, cadence: form.cadence }],
              }, payee);
            } catch (cause) {
              setError((cause as Error).message);
              return;
            }
            setError("");
            setPayee(blankPayee);
            setForm((prev) => ({ ...prev, amount: "", endsOn: "" }));
          }}
        >
          <div><span className="field-caption">Payee</span>
            <PayeeField value={payee} onChange={(next) => { setPayee(next); setError(""); }} />
          </div>
          <div><span className="field-caption">Category</span>
            <TagSelect value={form.general} tags={general} placeholder="Choose" label="Subscription category"
              onChange={(id) => setForm((prev) => ({ ...prev, general: id }))} />
          </div>
          <div><span className="field-caption">Tags</span>
            <ContextSelect value={form.context} tags={context} placeholder="Choose" onChange={(ids) => setForm((prev) => ({ ...prev, context: ids }))} />
          </div>
          <label>Amount<input type="number" inputMode="decimal" step="0.01" min="0.01" placeholder="0.00"
            value={form.amount} onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))} required /></label>
          <div className="select-field"><span className="field-caption">Cycle</span>
            <OptionSelect label="Subscription cycle" value={form.cadence} options={cadenceOptions}
              onChange={(value) => setForm((prev) => ({ ...prev, cadence: value as SubscriptionCadence }))} />
          </div>
          <label>Start date<input type="date" value={form.startsOn}
            onChange={(event) => setForm((prev) => ({ ...prev, startsOn: event.target.value }))} required /></label>
          <label><span>End date <span className="field-optional">(optional)</span></span><input type="date" value={form.endsOn}
            onChange={(event) => setForm((prev) => ({ ...prev, endsOn: event.target.value }))} /></label>
          <button className="btn primary" type="submit">Add subscription</button>
          {error && <p className="err" role="alert">{error}</p>}
        </form>
      </section>

      <section>
        <h2>Active</h2>
        {!active.length && <p className="muted small">No active subscriptions yet.</p>}
        <div className="subscription-list">
          {active.map((subscription) => (
            <SubscriptionCard key={subscription.id} subscription={subscription} />
          ))}
        </div>
      </section>

      <section>
        <h2>Past / inactive</h2>
        {!inactive.length && <p className="muted small">No inactive subscriptions yet.</p>}
        <div className="subscription-list">
          {inactive.map((subscription) => (
            <SubscriptionCard key={subscription.id} subscription={subscription} />
          ))}
        </div>
      </section>
    </div>
  );
}

