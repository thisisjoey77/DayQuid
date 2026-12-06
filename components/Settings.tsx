"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { UsernameField, blocksSubmit, useUsernameCheck } from "./UsernameField";
import { supportsAmbientMotion, themes } from "@/lib/themes";
import { useDisplayPreferences } from "@/lib/displayPreferences";
import { TagVisual, type TagAppearance } from "./TagVisual";

const sampleGeneral = { id: "preview-food", name: "Food", color: "#5c4a1a", bg: "#fbeab8" };
const sampleSpecific = { id: "preview-cafe", name: "Cafe", color: "#ffffff", bg: "#2f5a4e" };

function AppearancePreview({ appearance }: { appearance: TagAppearance }) {
  return (
    <div className="appearance-day" aria-label="Example day with two expenditures">
      <div className="appearance-day-head"><span>Tue 24</span><span>$18.50</span></div>
      <div className="appearance-entry">
        {appearance !== "amount" && <span className="mini-amt">$12.50</span>}
        <TagVisual general={sampleGeneral} specific={sampleSpecific} amount="$12.50" appearance={appearance} />
      </div>
      <div className="appearance-entry">
        {appearance !== "amount" && <span className="mini-amt">$6.00</span>}
        <TagVisual general={sampleGeneral} amount="$6.00" appearance={appearance} />
      </div>
    </div>
  );
}

function useAction() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>, done: string) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: done });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return { msg, busy, run };
}

const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) =>
  m && <p className={m.ok ? "ok" : "err"} role={m.ok ? "status" : "alert"}>{m.text}</p>;

const appearances: { value: TagAppearance; title: string; description: string }[] = [
  { value: "markers", title: "Minimal markers", description: "Keep the amount separate from the tags." },
  { value: "amount", title: "Amount inside tag", description: "Combine the amount and tag shape." },
  { value: "squares", title: "Squares", description: "Show adjacent color squares beside the amount." },
];

export function AppearanceSettings() {
  const { appearance, setAppearance, theme, setTheme, themeMotion, setThemeMotion } = useDisplayPreferences();
  return (
    <section className="settings-section fade">
      <h2>Appearance</h2>
      <section className="settings-panel theme-panel" aria-labelledby="theme-heading">
        <h3 id="theme-heading">Theme</h3>
        <div className="theme-options" role="radiogroup" aria-labelledby="theme-heading">
          {themes.map((option) => (
            <label className="theme-choice" key={option.id}>
              <span className="theme-preview" data-theme-preview={option.id} aria-hidden="true">
                <span className="theme-preview-toolbar"><i /><i /><i /></span>
                <span className="theme-preview-content"><i /><i /><i /></span>
              </span>
              <span className="appearance-choice-head">
                <span className="appearance-choice-title">{option.name}</span>
                <input type="radio" name="theme" checked={theme === option.id}
                  onChange={() => setTheme(option.id)} aria-label={option.name} />
              </span>
              <span className="muted small">{option.description}</span>
            </label>
          ))}
        </div>
        {supportsAmbientMotion(theme) && (
          <label className="check-label theme-motion">
            <input type="checkbox" checked={themeMotion} onChange={(event) => setThemeMotion(event.target.checked)} />
            Animate theme background
          </label>
        )}
      </section>
      <section className="settings-panel appearance-panel" aria-labelledby="calendar-style-heading">
        <h3 id="calendar-style-heading">Minimal calendar style</h3>
        <div className="appearance-options" role="radiogroup" aria-labelledby="calendar-style-heading">
          {appearances.map(({ value, title, description }) => (
            <label className="appearance-choice" key={value}>
              <span className="appearance-choice-head">
                <span className="appearance-choice-title">{title}</span>
                <input type="radio" name="appearance" value={value} checked={appearance === value}
                  onChange={() => setAppearance(value)} aria-label={title} />
              </span>
              <span className="muted small">{description}</span>
              <AppearancePreview appearance={value} />
            </label>
          ))}
        </div>
      </section>
    </section>
  );
}

export function PersonalSettings() {
  const { user, updateProfile, changeEmail, hasPassword } = useAuth();
  const [profile, setProfile] = useState({
    username: user?.username ?? "",
    first_name: user?.first_name ?? "",
    last_name: user?.last_name ?? "",
  });
  const action = useAction();
  const emailAction = useAction();
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const username = useUsernameCheck(profile.username, user?.username);

  return (
    <section className="settings-section fade">
      <h2>Personal info</h2>
      <form className="settings-panel settings-form" onSubmit={(event) => {
        event.preventDefault();
        action.run(() => updateProfile({
          username: profile.username,
          first_name: profile.first_name || null,
          last_name: profile.last_name || null,
        }), "Profile saved");
      }}>
        <label>First name<input autoComplete="given-name" value={profile.first_name}
          onChange={(event) => setProfile({ ...profile, first_name: event.target.value })} /></label>
        <label>Last name<input autoComplete="family-name" value={profile.last_name}
          onChange={(event) => setProfile({ ...profile, last_name: event.target.value })} /></label>
        <UsernameField label="Username" value={profile.username} state={username}
          onChange={(value) => setProfile({ ...profile, username: value })} />
        <div className="settings-actions">
          <button className="btn primary" type="submit" disabled={blocksSubmit(username)}>Save profile</button>
          <Msg m={action.msg} />
        </div>
      </form>
      <form className="settings-panel settings-form" onSubmit={(event) => {
        event.preventDefault();
        emailAction.run(async () => {
          await changeEmail(email.trim(), hasPassword ? password : undefined);
          setPassword("");
        }, "Check your new inbox to verify the address, then sign in again.");
      }}>
        <label>Sign-in email<input type="email" autoComplete="email" value={email} required
          onChange={(event) => setEmail(event.target.value)} /></label>
        {hasPassword && <label>Current password<input type="password" autoComplete="current-password" value={password} required
          onChange={(event) => setPassword(event.target.value)} /></label>}
        {!hasPassword && <p className="muted small">Confirm the change with your Google account.</p>}
        <div className="settings-actions">
          <button className="btn" disabled={email.trim() === user?.email}>Change email</button>
          <Msg m={emailAction.msg} />
        </div>
      </form>
    </section>
  );
}

export function SecuritySettings() {
  const { user, changePassword, setPassword, deleteAccount, signOut, hasPassword } = useAuth();
  const [password, setPasswordFields] = useState({ current: "", next: "", repeat: "" });
  const [confirmation, setConfirmation] = useState("");
  const change = useAction();
  const deletion = useAction();

  return (
    <section className="settings-section fade">
      <h2>Security</h2>
      <div className="security-grid">
        <section className="settings-panel">
          <h3>{hasPassword ? "Change password" : "Set a DayQuid password"}</h3>
          {!hasPassword && <p className="muted small">
            Use {user?.email} and a DayQuid password as another way to sign in. Google will ask you to confirm.
          </p>}
          <form className="settings-form settings-form-single" onSubmit={(event) => {
            event.preventDefault();
            change.run(async () => {
              if (hasPassword) {
                await changePassword(password.current, password.next);
              } else {
                if (password.next !== password.repeat) throw new Error("The passwords don’t match.");
                await setPassword(password.next);
              }
              setPasswordFields({ current: "", next: "", repeat: "" });
            }, hasPassword ? "Password updated" : "DayQuid password set. You can now sign in with email and password.");
          }}>
            {hasPassword && <label>Current password<input type="password" value={password.current} autoComplete="current-password" required disabled={change.busy}
              onChange={(event) => setPasswordFields({ ...password, current: event.target.value })} /></label>}
            <label>New password<input type="password" value={password.next} autoComplete="new-password" minLength={8} required disabled={change.busy}
              onChange={(event) => setPasswordFields({ ...password, next: event.target.value })} /></label>
            {!hasPassword && <label>Confirm new password<input type="password" value={password.repeat} autoComplete="new-password" required disabled={change.busy}
              onChange={(event) => setPasswordFields({ ...password, repeat: event.target.value })} /></label>}
            <div className="settings-actions">
              <button className="btn primary" type="submit" disabled={change.busy}>{hasPassword ? "Update password" : "Set password"}</button>
              <Msg m={change.msg} />
            </div>
          </form>
        </section>
        <section className="settings-panel settings-session">
          <h3>Current session</h3>
          <button className="btn" type="button" onClick={signOut}>Sign out</button>
        </section>
        <section className="settings-panel settings-danger">
          <h3>Delete account</h3>
          <p className="muted small">Permanently deletes your account and all its data.</p>
          <form className="settings-form settings-form-single" onSubmit={(event) => {
            event.preventDefault();
            if (window.confirm("Delete your account permanently?")) {
              deletion.run(() => deleteAccount(hasPassword ? confirmation : undefined), "Account deleted");
            }
          }}>
            {hasPassword && <label>Confirm with password<input type="password" value={confirmation} autoComplete="current-password" required
              onChange={(event) => setConfirmation(event.target.value)} /></label>}
            {!hasPassword && <p className="muted small">Confirm deletion with your Google account.</p>}
            <div className="settings-actions">
              <button className="btn danger" type="submit">Delete account</button>
              <Msg m={deletion.msg} />
            </div>
          </form>
        </section>
      </div>
    </section>
  );
}
