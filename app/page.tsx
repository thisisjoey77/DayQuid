import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Instrument_Serif } from "next/font/google";
import { SpendingPreview } from "@/components/SpendingPreview";
import styles from "./landing.module.css";

const editorial = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--landing-editorial" });

const description = "DayQuid is a spending calendar. Track daily expenses, review Chase CSV imports, and keep subscriptions in view.";

export const metadata: Metadata = {
  title: "DayQuid — Your spending, day by day",
  description,
  alternates: { canonical: "https://dayquid.com/" },
  openGraph: {
    title: "DayQuid — Your spending, day by day",
    description,
    url: "https://dayquid.com/",
    type: "website",
  },
};

const features = [
  {
    title: "See your spending in time",
    description: "Move between day, week, and month views to see when expenses add up.",
    icon: "calendar",
  },
  {
    title: "Remember what it was for",
    description: "Add a note or a tag for things like a trip, a project, or a shared expense.",
    icon: "tag",
  },
  {
    title: "Keep subscriptions in view",
    description: "Track monthly and yearly subscriptions alongside your everyday spending.",
    icon: "repeat",
  },
] as const;

export default function Home() {
  return (
    <div className={`${styles.landing} ${editorial.variable}`}>
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.headerInner}`}>
          <Link className={styles.brand} href="/">
            <Image src="/logo.webp" alt="" width={29} height={29} priority />
            DayQuid
          </Link>
          <nav className={styles.navigation} aria-label="Main navigation">
            <a className={styles.navLink} href="#demo">Product tour</a>
            <Link className={`btn primary ${styles.button} ${styles.headerButton}`} href="/month" prefetch={false}>Open DayQuid <Arrow /></Link>
          </nav>
        </div>
      </header>
      <main>
        <section className={`${styles.wrap} ${styles.hero}`} aria-labelledby="landing-title">
          <div className={styles.intro}>
            <h1 id="landing-title">Your spending,<br /><em>day by day.</em></h1>
            <p>See your purchases and subscriptions on one calendar. Add payments as you go or bring in a Chase CSV.</p>
            <div className={styles.heroActions}>
              <Link className={`btn primary ${styles.button}`} href="/month" prefetch={false}>Open DayQuid <Arrow /></Link>
              <a className={styles.textAction} href="#demo">Try the demo <Arrow down /></a>
            </div>
          </div>
          <SpendingPreview />
        </section>
        <section className={styles.features} aria-labelledby="features-title">
          <div className={styles.wrap}>
            <h2 id="features-title">A clearer picture of your month.</h2>
            <div className={styles.featureGrid}>
              {features.map((feature) => (
                <article key={feature.icon} className={styles.feature}>
                  <FeatureIcon icon={feature.icon} />
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className={`${styles.wrap} ${styles.footer}`}>
        <Link className={styles.brand} href="/">
          <Image src="/logo.webp" alt="" width={23} height={23} />
          DayQuid
        </Link>
        <Link className={styles.textAction} href="/month" prefetch={false}>Open DayQuid <Arrow /></Link>
      </footer>
    </div>
  );
}

function Arrow({ down = false }: { down?: boolean }) {
  return <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={down ? "M8 3v10m-4-4 4 4 4-4" : "M3 8h10m-4-4 4 4-4 4"} />
  </svg>;
}

function FeatureIcon({ icon }: { icon: typeof features[number]["icon"] }) {
  const paths = {
    calendar: "M7 3v4m10-4v4M4 10h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z",
    tag: "M4 4h7l9 9-7 7-9-9V4Zm4 4h.01",
    repeat: "M17 2l3 4-3 4M4 11V9a3 3 0 0 1 3-3h13M7 22l-3-4 3-4m13-1v2a3 3 0 0 1-3 3H4",
  };
  return <svg width="23" height="23" className={styles.featureIcon} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[icon]} />
  </svg>;
}
