"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ViewControls, useCalendarView } from "./CalendarViews";
import type { Entry } from "@/lib/store";
import { DOW, MONTHS, addDays, fmt, money, parse, shortDate, startOfWeek } from "@/lib/date";
import { cursorFromParam, dayPath, pathFor, stepDate, type CalView } from "@/lib/routes";
import { subscriptionChargesInRange } from "@/lib/subscriptions";
import { EntryForm, EntryRow } from "./Entries";
import { MonthView, WeekView } from "./Views";
import { Summary } from "./Summary";
import { ExportMonth } from "./ExportMonth";
import { useDisplayPreferences } from "@/lib/displayPreferences";

export function GoToToday({ view }: { view: CalView }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(pathFor(view, new Date()));
  }, [router, view]);
  return null;
}

export function CalendarRoute({ view, param }: { view: CalView; param: string }) {
  const cursor = cursorFromParam(view, param);
  if (!cursor) return <GoToToday view={view} />;
  return <Calendar view={view} cursor={cursor} />;
}

function Calendar({ view, cursor }: { view: CalView; cursor: string }) {
  const { entries, subscriptions } = useCalendarView();
  const { compact, setCompact, appearance } = useDisplayPreferences();
  const router = useRouter();
  const cur = parse(cursor);

  const [from, to, label] = useMemo(() => {
    const d = parse(cursor);
    if (view === "week") {
      const s = startOfWeek(d);
      const e = addDays(s, 6);
      return [fmt(s), fmt(e), `${shortDate(s)} – ${shortDate(e)}, ${e.getFullYear()}`];
    }
    if (view === "month") {
      const s = new Date(d.getFullYear(), d.getMonth(), 1);
      const e = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      return [fmt(s), fmt(e), `${MONTHS[d.getMonth()]} ${d.getFullYear()}`];
    }
    return [cursor, cursor, `${DOW[d.getDay()]}, ${shortDate(d)}, ${d.getFullYear()}`];
  }, [view, cursor]);

  const inRange = useMemo(
    () => entries.filter((e) => e.date >= from && e.date <= to),
    [entries, from, to],
  );
  const subscriptionCharges = useMemo(
    () => subscriptionChargesInRange(subscriptions, { from, to }),
    [subscriptions, from, to],
  );
  const subscriptionTotal = useMemo(
    () => subscriptionCharges.reduce((sum, charge) => sum + charge.amount, 0),
    [subscriptionCharges],
  );
  const total = inRange.reduce((s, e) => s + e.amount, 0);

  const todayStr = fmt(new Date());
  const entryDate = view === "month" && todayStr.slice(0, 7) === cursor.slice(0, 7) ? todayStr : cursor;

  return (
    <main className="page">
      <div className="bar calendar-bar">
        <div className="calendar-heading"><h1>{label}</h1><ViewControls /></div>
        <div className="bar-right">
          {(view === "month" || view === "week") && (
            <div className="tag-density" role="group" aria-label="Calendar tag display">
              <button
                type="button"
                className={!compact ? "selected" : ""}
                aria-pressed={!compact}
                onClick={() => setCompact(false)}
              >
                Full
              </button>
              <button
                type="button"
                className={compact ? "selected" : ""}
                aria-pressed={compact}
                onClick={() => setCompact(true)}
              >
                Minimal
              </button>
            </div>
          )}
          {view === "month" && <ExportMonth month={cursor.slice(0, 7)} />}
          <div className="totals">
            <span className="total">{money(total)}</span>
            {subscriptionTotal > 0 && (
              <span className="sub-total">{money(subscriptionTotal)} subscriptions</span>
            )}
          </div>
          <Link className="btn" href={pathFor(view, stepDate(view, cur, -1))} aria-label="Previous">‹</Link>
          <Link className="btn" href={pathFor(view, new Date())}>Today</Link>
          <Link className="btn" href={pathFor(view, stepDate(view, cur, 1))} aria-label="Next">›</Link>
        </div>
      </div>

      <EntryForm defaultDate={entryDate} />

      <div className="cols">
        <section className="main fade" key={view + cursor}>
          {view === "day" && <DayList list={inRange} />}
          {view === "week" && <WeekView start={startOfWeek(cur)} onOpen={(d) => router.push(dayPath(d))} compact={compact} appearance={appearance} />}
          {view === "month" && <MonthView cursor={cur} onOpen={(d) => router.push(dayPath(d))} compact={compact} appearance={appearance} />}
        </section>
        <aside className="side">
          <Summary entries={inRange} subscriptions={subscriptionCharges} total={total} subscriptionTotal={subscriptionTotal} />
        </aside>
      </div>
    </main>
  );
}

function DayList({ list }: { list: Entry[] }) {
  if (!list.length) return <p className="empty">No spending recorded for this day.</p>;
  return (
    <div className="list">
      {list.map((e) => (
        <EntryRow key={e.id} entry={e} />
      ))}
    </div>
  );
}
