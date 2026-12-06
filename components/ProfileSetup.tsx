"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { UsernameField, useUsernameCheck } from "./UsernameField";

export function ProfileSetup({ displayName }: { displayName: string | null }) {
  const { completeProfileSetup, signOut } = useAuth();
  const [givenName = "", ...familyName] = displayName?.trim().split(/\s+/) ?? [];
  const [firstName, setFirstName] = useState(givenName.slice(0, 50));
  const [lastName, setLastName] = useState(familyName.join(" ").slice(0, 50));
  const [username, setUsername] = useState("");
  const [claimed, setClaimed] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const availability = useUsernameCheck(username);
  const usernameState = claimed === username && claimed ? "taken" : availability;

  return (
    <main className="auth-wrap">
      <form className="auth fade" onSubmit={async (event) => {
        event.preventDefault();
        if (busy || usernameState !== "available" || !firstName.trim()) return;
        setError("");
        setBusy(true);
        try {
          await completeProfileSetup({
            username,
            first_name: firstName.trim(),
            last_name: lastName.trim() || null,
          });
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) setClaimed(username);
          else setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}>
        <div className="brand">DayQuid</div>
        <h1>Welcome to DayQuid</h1>
        <p className="muted">Add your name and choose a username to get started.</p>
        <label>First name<input autoComplete="given-name" value={firstName} required maxLength={50}
          onChange={(event) => setFirstName(event.target.value)} /></label>
        <label>Last name (optional)<input autoComplete="family-name" value={lastName} maxLength={50}
          onChange={(event) => setLastName(event.target.value)} /></label>
        <UsernameField label="Username" value={username} state={usernameState} onChange={(value) => {
          setClaimed("");
          setUsername(value.trim());
        }} />
        <button className="btn primary wide" disabled={busy || usernameState !== "available" || !firstName.trim()}>
          Continue to calendar
        </button>
        {error && <p className="err" role="alert">{error}</p>}
        <button type="button" className="link" disabled={busy}
          onClick={() => signOut().catch((err: Error) => setError(err.message))}>Sign out</button>
      </form>
    </main>
  );
}
