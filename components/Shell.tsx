"use client";

import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "@/lib/auth";
import { LedgerProvider, useLedger } from "@/lib/store";
import { AuthForm } from "./AuthForm";
import { CalendarViewProvider } from "./CalendarViews";
import { Header } from "./Header";
import { DisplayPreferences } from "@/lib/displayPreferences";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <Gate>{children}</Gate>
    </AuthProvider>
  );
}

function Gate({ children }: { children: ReactNode }) {
  const { user, token, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <AuthForm />;
  return (
    <LedgerProvider key={token} userId={String(user.id)} token={token!}>
      <Content>{children}</Content>
    </LedgerProvider>
  );
}

function Content({ children }: { children: ReactNode }) {
  const { ready, loadError, saveError, conflict, draft, retryLoad, retrySave } = useLedger();
  if (!ready) return null;
  if (loadError) {
    return (
      <main className="page storage-error">
        <p className="err">Could not load your calendar: {loadError}</p>
        <button className="btn" onClick={retryLoad}>Retry</button>
      </main>
    );
  }
  return (
    <div className="shell">
      <DisplayPreferences>
        <Header />
        {saveError && (
          <div className="storage-warning" role="alert">
            <span>Calendar changes could not be saved: {saveError}</span>
            {conflict ? <>
              <button className="link" onClick={() => {
                const blob = new Blob([JSON.stringify({ localDraft: draft, savedCalendar: conflict.latest }, null, 2)], { type: "application/json" });
                const link = document.createElement("a");
                link.href = URL.createObjectURL(blob);
                link.download = "dayquid-conflict.json";
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 1000);
              }}>Download both versions</button>
              <button className="link" onClick={() => {
                if (window.confirm("Replace this tab’s unsaved draft with the latest saved calendar?")) retryLoad();
              }}>Use saved calendar</button>
            </> : <button className="link" onClick={retrySave}>Retry</button>}
          </div>
        )}
        <CalendarViewProvider>{children}</CalendarViewProvider>
      </DisplayPreferences>
    </div>
  );
}
