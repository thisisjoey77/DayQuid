"use client";

import { useState } from "react";
import { money } from "@/lib/date";
import styles from "@/app/landing.module.css";

type SamplePayment = { day: number; payee: string; amount: number; category: string };

const payments: readonly SamplePayment[] = [
  { day: 2, payee: "Lime", amount: 5.40, category: "Transit" },
  { day: 5, payee: "Trader Joe’s", amount: 38.65, category: "Groceries" },
  { day: 8, payee: "Bookshop", amount: 16.20, category: "Shopping" },
  { day: 10, payee: "Starbucks", amount: 6.75, category: "Coffee" },
  { day: 13, payee: "MARTA", amount: 2.50, category: "Transit" },
  { day: 19, payee: "Target", amount: 24.18, category: "Shopping" },
  { day: 23, payee: "Trader Joe’s", amount: 34.70, category: "Groceries" },
  { day: 27, payee: "Starbucks", amount: 5.80, category: "Coffee" },
];

const imports = [
  { text: "LIME*2 RIDES", payment: payments[0] },
  { text: "STARBUCKS STORE", payment: payments[3] },
  { text: "TARGET T-2171", payment: payments[5] },
];
const startingPayments = payments.filter((payment) => !imports.some((row) => row.payment === payment));

const steps = [
  { name: "Calendar", caption: "Sample month · Purchases organized by day." },
  { name: "Review a CSV", caption: "Sample import · Check the suggested payees before adding payments." },
  { name: "See the result", caption: "Sample result · The reviewed payments are now on the calendar." },
];

export function SpendingPreview() {
  const [step, setStep] = useState(0);
  const shown = step === 2 ? payments : startingPayments;
  const total = shown.reduce((sum, payment) => sum + payment.amount, 0);

  return (
    <section className={styles.demo} id="demo" aria-label="Interactive DayQuid product tour">
      <div className={styles.demoScene}>
        <div className={styles.previewWindow}>
          <div className={styles.previewBar}>
            <strong>February 2026</strong>
            <span className={styles.previewMode}>Month</span>
          </div>
          <div className={styles.previewSummary}><span>Spent this month</span><strong>{money(total)}</strong></div>
          <div className={styles.previewContent} key={step}>
            {step === 1 ? (
              <div className={styles.inboxPreview}>
                <div className={styles.inboxHeading}>
                  <strong>Payment Inbox</strong>
                  <span>chase_activity.csv</span>
                </div>
                <ul>
                  {imports.map(({ text, payment }) => (
                    <li key={text}>
                      <span className={styles.importCheck} aria-hidden="true">✓</span>
                      <div><strong>{payment.payee}</strong><small>{text}</small></div>
                      <span>{money(payment.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className={styles.previewCalendar}>
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) =>
                  <div className={styles.previewWeekday} key={day}>{day}</div>)}
                {Array.from({ length: 28 }, (_, index) => {
                  const day = index + 1;
                  const payment = shown.find((item) => item.day === day);
                  const imported = step === 2 && imports.some((row) => row.payment === payment);
                  return <div className={styles.previewDay} key={day} data-imported={imported || undefined}>
                    <span>{day}</span>
                    {payment && <span className={styles.previewPayee} data-category={payment.category} title={payment.payee}>
                      {payment.payee}
                    </span>}
                  </div>;
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className={styles.demoSteps} role="group" aria-label="Product tour steps">
        {steps.map(({ name }, index) => (
          <button type="button" key={name} aria-pressed={step === index} onClick={() => setStep(index)}>{name}</button>
        ))}
      </div>
      <p className={styles.demoCaption} aria-live="polite">{steps[step].caption}</p>
    </section>
  );
}
