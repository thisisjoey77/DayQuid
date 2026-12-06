# DayQuid Architecture & Staging Environment Summary

*Last Updated: December 6, 2026*

## 1. High-Level Architecture Overview

DayQuid runs on a separated **Production** and **Staging** setup so all feature branches (such as `codex/payment-inbox` and future betas) can be tested end-to-end without touching live users or `MAIN_DB`.

| Layer | Production Environment | Staging / Beta Environment |
| :--- | :--- | :--- |
| **Frontend Host** | Vercel (`Production` branch: `main`) | Vercel (`Preview` branches: e.g., `codex/payment-inbox`) |
| **Frontend Domain** | `https://dayquid.com` | `https://dayquid-git-codex-payment-inbox-thisisjoey77s-projects.vercel.app` (and deployment-specific `*.vercel.app` URLs) |
| **Authentication** | Firebase Auth (`dayquid` / ID `1056827457500`) | Firebase Auth (`dayquid-staging` / ID `233692864176`) |
| **Backend API Origin** | `https://3-134-147-17.nip.io` | `https://staging.3-134-147-17.sslip.io` |
| **Backend Process** | Uvicorn in `tmux` on `127.0.0.1:8000` | `systemd` (`dayquid-staging.service`) on `127.0.0.1:8001` |
| **Backend Code Path** | `/home/ubuntu/main.py` | `/home/ubuntu/dayquid-staging/main.py` |
| **Service Account Key** | `/home/ubuntu/firebase-service-account.json` | `/home/ubuntu/firebase-staging-key.json` |
| **Database (MariaDB)** | `MAIN_DB` (MariaDB 10.11) | `dayquid_staging` (MariaDB 10.11) |

## 2. What Has Been Completed

### A. Production Rollouts Completed (`MAIN_DB` + `main.py` on Port `8000`)

1. **Calendar Revision & Optimistic Concurrency (`v2` & `v3`):**
   * Added `revision BIGINT UNSIGNED NOT NULL DEFAULT 1` to `calendar_documents`.
   * Upgraded API to `GET/PUT /me/calendar/v3` with strict Pydantic validation (`CalendarModel`, `CalendarWrite`) and `428` guards on legacy unversioned writers.
2. **Firebase Authentication & Google Sign-In:**
   * Migrated from custom username/password JWTs to Firebase ID token verification (`firebase_admin.auth.verify_id_token()`).
   * Added `firebase_uid`, `email`, and `needs_profile_setup` columns (with unique indexes) to `users` in `MAIN_DB` via migrations `002-firebase-auth.sql` and `003-profile-setup.sql`.
   * Enforced `email_verified == True` on protected backend endpoints.
   * Configured `/home/ubuntu/.env` with `GOOGLE_APPLICATION_CREDENTIALS=/home/ubuntu/firebase-service-account.json` and running Uvicorn on `127.0.0.1:8000`.

### B. Isolated Staging Infrastructure (`dayquid-staging`)

1. **Dedicated Firebase Project (`dayquid-staging`):**
   * Enabled Email/Password authentication.
   * Generated staging Admin SDK key saved on Lightsail at `/home/ubuntu/firebase-staging-key.json` (`chmod 600`).
2. **Dedicated MariaDB Database (`dayquid_staging`):**
   * Created `dayquid_staging` on Lightsail (`3.134.147.17`) with schema cloned from `MAIN_DB` (including `revision`, `firebase_uid`, `email`, and `needs_profile_setup`) and zero production user data.
3. **Systemd FastAPI Service (`dayquid-staging.service`):**
   * Directory: `/home/ubuntu/dayquid-staging/`
   * Application file: `/home/ubuntu/dayquid-staging/main.py` (copied from production `main.py`).
   * Environment file: `/home/ubuntu/dayquid-staging/.env` pointing `DB_NAME=dayquid_staging` and `GOOGLE_APPLICATION_CREDENTIALS=/home/ubuntu/firebase-staging-key.json`.
   * Listening locally on `127.0.0.1:8001` (port `8001` stays closed to external traffic in Lightsail firewall).
   * Verified `http://127.0.0.1:8001/health` returns `{"ok":true}`.
4. **Caddy Reverse Proxy & HTTPS:**
   * Updated `/etc/caddy/Caddyfile` to keep production on `3-134-147-17.nip.io -> localhost:8000` and route `staging.3-134-147-17.sslip.io -> 127.0.0.1:8001`.
   * Verified `https://staging.3-134-147-17.sslip.io/health` returns `{"ok":true}` over valid HTTPS (and protected endpoints return `401` without a token).
5. **Vercel Environment Variable Architecture:**
   * **Core Staging Variables (7 vars — scoped to `Preview` for ALL preview branches):**
     * `NEXT_PUBLIC_API_URL` = `https://staging.3-134-147-17.sslip.io`
     * `NEXT_PUBLIC_FIREBASE_API_KEY` = the staging Firebase web app’s `apiKey`
     * `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` = `dayquid-staging.firebaseapp.com`
     * `NEXT_PUBLIC_FIREBASE_PROJECT_ID` = `dayquid-staging`
     * `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` = `dayquid-staging.firebasestorage.app`
     * `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` = `233692864176`
     * `NEXT_PUBLIC_FIREBASE_APP_ID` = `1:233692864176:web:de4a96f3235f2b99c56575`
   * **Branch-Specific Feature Flag (scoped ONLY to `Preview -> codex/payment-inbox`):**
     * `NEXT_PUBLIC_PAYMENT_INBOX_BETA` = `all`
   * **Production Variables:** Left intact and isolated on `Production`.
6. **GitHub Branch Push (`codex/payment-inbox`):**
   * Branch `codex/payment-inbox` is pushed at commit `90b9c2c` (`PR #1`) with stable Vercel preview domain `dayquid-git-codex-payment-inbox-thisisjoey77s-projects.vercel.app`.

## 3. Current Status & Final Verification Steps for `codex/payment-inbox`

1. **Authorize the Vercel Preview Domain in Firebase & Lightsail:**
   * **Firebase Console (`dayquid-staging`) → Authentication → Settings → Authorized domains:** Add `dayquid-git-codex-payment-inbox-thisisjoey77s-projects.vercel.app` (and `dayquid-qyrw8upuh-thisisjoey77s-projects.vercel.app` if testing the deployment-specific URL directly).
   * **Lightsail (`/home/ubuntu/dayquid-staging/.env`):** Ensure `CORS_ORIGINS` includes the preview hostname(s) and restart `dayquid-staging`:
     ```bash
     grep -q '^CORS_ORIGINS=' /home/ubuntu/dayquid-staging/.env \
       && sed -i 's|^CORS_ORIGINS=.*|CORS_ORIGINS=https://dayquid-git-codex-payment-inbox-thisisjoey77s-projects.vercel.app,https://dayquid-qyrw8upuh-thisisjoey77s-projects.vercel.app|' /home/ubuntu/dayquid-staging/.env \
       || echo 'CORS_ORIGINS=https://dayquid-git-codex-payment-inbox-thisisjoey77s-projects.vercel.app,https://dayquid-qyrw8upuh-thisisjoey77s-projects.vercel.app' >> /home/ubuntu/dayquid-staging/.env

     sudo systemctl restart dayquid-staging
     ```
2. **Redeploy the `codex/payment-inbox` Preview in Vercel:**
   * Trigger **Redeploy** (with **Use existing Build Cache** unchecked) on the `codex/payment-inbox` deployment (`90b9c2c`) in **Vercel → Deployments** so Next.js embeds all 8 staging variables cleanly.
3. **End-to-End Authenticated Smoke Test on the Preview URL:**
   * Open `https://dayquid-git-codex-payment-inbox-thisisjoey77s-projects.vercel.app` in an incognito/private window.
   * Sign up with a fresh test email, verify the email link, and sign in.
   * Save one manual payment, reload to confirm persistence in `dayquid_staging`, and test **Import CSV** + **Undo last import** before leaving the page.

## 4. Reusable Playbook for Future Betas (e.g., `codex/next-feature`)

Because the 7 core staging variables in Vercel are scoped to **all `Preview` deployments**, every future branch automatically connects to `dayquid-staging` without touching `MAIN_DB`. For any future beta:

1. **Vercel:** Only add a new `NEXT_PUBLIC_*_BETA` flag if that feature uses one, scoped strictly to that branch under **Preview Branches**.
2. **Authorize Preview URL:** Add the new branch's `*.vercel.app` domain to `dayquid-staging` Firebase **Authorized domains** and `CORS_ORIGINS` in `/home/ubuntu/dayquid-staging/.env` (comma-separated if keeping multiple active previews), then run `sudo systemctl restart dayquid-staging`.
3. **Backend / Schema Changes (Only if `server.py` or SQL changes):**
   * Copy updated `server.py` to `/home/ubuntu/dayquid-staging/main.py` and run `sudo systemctl restart dayquid-staging`.
   * Apply any SQL migrations to `dayquid_staging` first to verify before running against `MAIN_DB`.
4. **Cleanup After Merging to `main`:**
   * Delete the old branch-scoped `NEXT_PUBLIC_*_BETA` variable in Vercel once the feature is promoted to production.