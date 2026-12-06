"use client";

import { useEffect, useId, type RefObject } from "react";
import { releases } from "@/lib/releases";

const latest = releases[0];

export function ReleaseNotes({ accountId, dialog }: {
  accountId: number;
  dialog: RefObject<HTMLDialogElement | null>;
}) {
  const title = useId();
  const seenKey = `dayquid:release-seen:${accountId}:${latest.version}`;

  useEffect(() => {
    try {
      if (localStorage.getItem(seenKey) === null && !dialog.current?.open) {
        dialog.current?.showModal();
      }
    } catch {
      // Keep the account menu available if the browser blocks storage.
    }
  }, [dialog, seenKey]);

  function markSeen() {
    try { localStorage.setItem(seenKey, "1"); } catch { /* Browser storage is unavailable. */ }
  }

  return (
    <dialog ref={dialog} className="glass-dialog tag-dialog release-dialog" aria-labelledby={title} onClose={markSeen}>
      <h2 id={title}>What’s new</h2>
      <p className="muted small">{latest.title} · v{latest.version}</p>
      <ul className="release-highlights">
        {latest.highlights.map((highlight) => (
          <li key={highlight.title}>
            <h3>{highlight.title}</h3>
            <p className="muted">{highlight.description}</p>
          </li>
        ))}
      </ul>
      <form method="dialog" className="tag-dialog-actions">
        <button type="submit" className="btn primary" autoFocus>Got it</button>
      </form>
    </dialog>
  );
}
