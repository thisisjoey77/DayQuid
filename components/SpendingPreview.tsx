"use client";

import { useState } from "react";
import { getImageProps } from "next/image";
import styles from "@/app/landing.module.css";

const screens = [
  {
    id: "calendar",
    name: "Calendar",
    caption: "See purchases by date, with monthly totals by category, payee, and tag.",
    alt: "DayQuid’s November calendar with purchases on individual days and a monthly spending breakdown.",
  },
  {
    id: "import",
    name: "Review a CSV",
    caption: "Review which Chase purchases to add. DayQuid has recognized Lime, Starbucks, and Target.",
    alt: "DayQuid’s Payment Inbox reviewing three selected purchases from a sample Chase CSV.",
  },
  {
    id: "result",
    name: "After import",
    caption: "The approved purchases appear on November 19, 20, and 23, and the monthly total updates.",
    alt: "DayQuid’s calendar after importing Lime, Starbucks, and Target payments on November 19, 20, and 23.",
  },
] as const;

export function SpendingPreview() {
  const [step, setStep] = useState(0);
  const screen = screens[step];
  const { props: desktop } = getImageProps({
    src: `/landing/desktop-${screen.id}.webp`,
    alt: screen.alt,
    width: 1320,
    height: 780,
    unoptimized: true,
  });

  return (
    <section className={`${styles.wrap} ${styles.demo}`} id="demo" aria-label="DayQuid product walkthrough">
      <div className={styles.demoToolbar}>
        <div className={styles.demoSteps} role="group" aria-label="Walkthrough steps">
          {screens.map(({ name, id }, index) => (
            <button type="button" key={id} aria-pressed={step === index} onClick={() => setStep(index)}>{name}</button>
          ))}
        </div>
        <small className={styles.sampleLabel}>Sample data</small>
      </div>
      <figure className={styles.demoFigure}>
        <div className={styles.demoFrame}>
          <picture key={screen.id}>
            <source media="(max-width: 600px)" srcSet={`/landing/phone-${screen.id}.webp`} width="860" height="1720" />
            {/* getImageProps supplies the image element for the desktop source in this picture. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...desktop} />
          </picture>
        </div>
        <figcaption className={styles.demoCaption} aria-live="polite">{screen.caption}</figcaption>
      </figure>
    </section>
  );
}
