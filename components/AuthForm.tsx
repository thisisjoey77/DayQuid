"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { User as FirebaseUser } from "firebase/auth";
import { useAuth } from "@/lib/auth";

export function AuthForm() {
  const { signIn, signInWithGoogle, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<"in" | "up" | "reset">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const title = { in: "Sign in", up: "Create account", reset: "Reset password" }[mode];

  function switchMode(next: typeof mode) {
    setMode(next);
    setMessage("");
    setPassword("");
    setError("");
  }

  async function googleSignIn() {
    setBusy(true);
    setError("");
    try {
      await signInWithGoogle();
    } catch (err) {
      switch ((err as { code?: string }).code) {
        case "auth/popup-closed-by-user":
          break;
        case "auth/popup-blocked":
          setError("Allow pop-ups for DayQuid and try again.");
          break;
        case "auth/account-exists-with-different-credential":
          setError("This email already has an account. Sign in with your existing method.");
          break;
        case "auth/operation-not-allowed":
          setError("Google sign-in is unavailable. You can still sign in with email.");
          break;
        default:
          setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-wrap">
      <form className="auth fade" onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setMessage("");
        setBusy(true);
        try {
          if (mode === "in") await signIn(email.trim(), password);
          if (mode === "up") await signUp(email.trim(), password);
          if (mode === "reset") {
            await resetPassword(email.trim());
            setMessage("If this email has an account, check your inbox for a reset link.");
          }
        } catch (err) {
          const { code, message } = err as Error & { code?: string };
          const invalidCredentials = code === "auth/invalid-credential" ||
            code === "auth/wrong-password" || code === "auth/user-not-found";
          if (mode === "in" && invalidCredentials) {
            setError("Email or password is incorrect. If you use Google for DayQuid, choose Sign in with Google.");
          } else {
            setError(message);
          }
        } finally {
          setBusy(false);
        }
      }}>
        <div className="brand">DayQuid</div>
        <h1>{title}</h1>
        {mode !== "reset" && <>
          <button type="button" className="btn google-sign-in" disabled={busy} onClick={googleSignIn}>
            <Image src="/google-sign-in.png" width={18} height={18} alt="" unoptimized />
            Sign in with Google
          </button>
          <div className="auth-divider">or</div>
        </>}
        {mode === "up" && <p className="muted small">Already used DayQuid? Register with the email on your existing account to keep your calendar.</p>}
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)}
          autoComplete="email" autoFocus required /></label>
        {mode !== "reset" && <label>DayQuid password<input type="password" value={password}
          onChange={e => setPassword(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"}
          minLength={mode === "up" ? 8 : undefined} required /></label>}
        {error && <p className="err" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        <button className="btn primary wide" disabled={busy}>{mode === "reset" ? "Send password reset email" : title}</button>
        {mode === "in" && <button type="button" className="link" disabled={busy} onClick={() => switchMode("reset")}>Forgot password?</button>}
        <button type="button" className="link" disabled={busy} onClick={() => switchMode(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "Create an account" : "Back to sign in"}
        </button>
      </form>
    </main>
  );
}

export function VerifyEmail({ identity }: { identity: FirebaseUser }) {
  const { delivery, resend, checkVerification, signOut } = useAuth();
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sent = delivery.uid === identity.uid ? delivery : null;
  const seconds = Math.max(0, Math.ceil(((sent?.nextSend ?? 0) - now) / 1000));
  useEffect(() => {
    if (!sent?.nextSend || sent.nextSend <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= sent.nextSend) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [sent?.nextSend]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return <main className="auth-wrap">
    <section className="auth fade">
      <div className="brand">DayQuid</div>
      <h1>Verify your email</h1>
      <p>Open the verification link in the email for <strong>{identity.email}</strong>.</p>
      {sent?.message && <p role="status">{sent.message}</p>}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy} onClick={() => run(() => checkVerification(identity))}>I've verified my email</button>
      <button className="btn" disabled={busy || seconds > 0} onClick={() => run(() => resend(identity))}>
        Resend verification email{seconds > 0 && ` (${seconds}s)`}
      </button>
      <button className="link" disabled={busy} onClick={() => run(signOut)}>Sign out</button>
    </section>
  </main>;
}
