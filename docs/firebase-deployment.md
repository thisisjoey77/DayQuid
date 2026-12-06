# Deploy Firebase Email/Password on Lightsail

Use this sequence for an existing DayQuid v3 installation on MariaDB 10.11. For a pre-v3 installation, complete the calendar revision rollout first. Use the same Firebase project for the web app and the API service account. Enable Email/Password in Firebase Authentication, add the frontend host to Authorized domains, and check the verification and password-reset email templates. The API service account needs Firebase Authentication user lookup and deletion permissions. [Firebase user management](https://firebase.google.com/docs/auth/web/manage-users) · [Firebase ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens)

Legacy users register with their existing account email, choose a Firebase password and follow the verification link. Password reset applies after Firebase registration. The first verified request links the original MariaDB user ID. Before opening signups, resolve missing, stale or disputed addresses with the account owners through a trusted channel. For a confirmed missing email, populate the existing user row before Firebase registration. Verify ownership independently of the new email address. An account without a matching address cannot link automatically.

## Stage the release from the Mac

Run from the project root. Use an SSH destination for the Ubuntu deployment account. The server source is a Git-ignored editing copy and must be staged separately from the frontend deployment.

```sh
printf 'Lightsail SSH destination: '
IFS= read -r api_host
ssh "$api_host" 'umask 077 && mkdir -p ~/dayquid-firebase-release'
scp server.py requirements.txt migrations/002-firebase-auth.sql "$api_host:dayquid-firebase-release/"
```

Provision the private key on Lightsail at `/home/ubuntu/firebase-service-account.json`. If the correct key is already installed there, use it. To transfer a newly downloaded key from the Mac, use the following block. The remote shell creates a private file and refuses to overwrite an existing one.

```sh
printf 'Local path to Firebase Admin service account JSON: '
IFS= read -r key_file
ssh "$api_host" 'umask 077; set -C; cat > /home/ubuntu/firebase-service-account.json' < "$key_file"
```

## Inspect the service and rehearse

Run the Lightsail blocks in one Bash shell. Stop on errors. Use the actual unit, imported module path and virtualenv Python from the running service. Compare the staged file with the active module and reconcile any independent Lightsail changes in the staged copy before installation.

```bash
set -euo pipefail
umask 077
stage="$HOME/dayquid-firebase-release"
systemctl list-units --type=service | grep -Ei 'dayquid|uvicorn|fastapi'
read -r -p 'API unit (including .service): ' api_unit
systemctl show "$api_unit" -p WorkingDirectory -p ExecStart -p User -p Group
read -r -p 'Absolute path of imported API module: ' api_module
read -r -p 'Absolute path of service virtualenv Python: ' api_python
read -r -p 'API origin (https://...): ' api_origin
sudo diff -u "$api_module" "$stage/server.py" || test "$?" -eq 1
sudo mariadb MAIN_DB -e 'SELECT VERSION(); SHOW CREATE TABLE users\G'
sudo mariadb MAIN_DB -e 'SHOW CREATE TABLE calendar_documents\G'
```

Confirm the v3 revision column, existing user ID and calendar foreign keys. If the email column already exists, check for missing addresses and duplicate groups before the maintenance window.

```bash
if sudo mariadb -N MAIN_DB -e "SHOW COLUMNS FROM users LIKE 'email'" | grep -q '^email'; then
  sudo mariadb MAIN_DB -e "SELECT id FROM users WHERE email IS NULL OR TRIM(email)='';
    SELECT COUNT(*) AS duplicate_email_groups FROM
    (SELECT email FROM users WHERE email IS NOT NULL GROUP BY email HAVING COUNT(*) > 1) d;"
fi
```

Rehearse on staging. The automated suite needs the local server.py, Python 3.11+ and MariaDB server tools. These commands create an isolated database instance with networking disabled. The test mocks Firebase verification and uses real HTTP handlers and SQL. It creates a uniquely named schema, runs migrations 002 and 003 twice and drops the fixture after the tests.

```bash
# From the DayQuid source directory on a development or staging machine
fixture=$(mktemp -d)
python3 -m venv "$fixture/venv"
"$fixture/venv/bin/pip" install -r requirements.txt httpx
mariadb-install-db --no-defaults --datadir="$fixture/data" --auth-root-authentication-method=normal > "$fixture/install.log"
mariadbd --no-defaults --datadir="$fixture/data" --socket="$fixture/db.sock" --skip-networking \
  --pid-file="$fixture/db.pid" --log-error="$fixture/db.log" &
fixture_pid=$!
trap 'kill "$fixture_pid" 2>/dev/null || true' EXIT
for attempt in {1..30}; do
  if mariadb-admin --no-defaults --socket="$fixture/db.sock" -u root ping >/dev/null 2>&1; then break; fi
  sleep 1
done
DAYQUID_TEST_SOCKET="$fixture/db.sock" "$fixture/venv/bin/python" -m unittest discover -s tests -p 'test_firebase_auth.py' -v
kill "$fixture_pid"
wait "$fixture_pid"
trap - EXIT
```

## Back up, migrate, and restart on Lightsail

Let users finish pending saves. Stop all API instances using MAIN_DB. Retain the backup and verify its restore using the scratch database procedure in the [calendar deployment guide](../DEPLOYMENT.md#2-pause-writes-back-up-and-verify-a-restore). Use a fresh release directory for each attempt.

```bash
sudo systemctl stop "$api_unit"
release_dir=$(mktemp -d "$HOME/dayquid-auth-backup.XXXXXXXX")
sudo cp -p "$api_module" "$release_dir/api-before.py"
"$api_python" -m pip freeze > "$release_dir/packages-before.txt"
sudo mariadb-dump --single-transaction --quick --triggers --events --routines MAIN_DB > "$release_dir/main-before.sql"
test -s "$release_dir/main-before.sql"
restore_db="dayquid_auth_restore_$(date +%Y%m%d_%H%M%S)"
sudo mariadb -e "CREATE DATABASE \`$restore_db\` CHARACTER SET utf8mb4"
sudo mariadb "$restore_db" < "$release_dir/main-before.sql"
sudo mariadb "$restore_db" < "$stage/002-firebase-auth.sql"
sudo mariadb MAIN_DB -e "SELECT
 (SELECT COUNT(*) FROM users) AS users_before,
 (SELECT COUNT(*) FROM \`$restore_db\`.users) AS users_restored,
 (SELECT COUNT(*) FROM calendar_documents) AS docs_before,
 (SELECT COUNT(*) FROM \`$restore_db\`.calendar_documents) AS docs_restored,
 (SELECT COUNT(*) FROM calendar_documents a LEFT JOIN \`$restore_db\`.calendar_documents b USING(calendar_id)
  WHERE b.calendar_id IS NULL OR a.revision <> b.revision OR BINARY a.data <> BINARY b.data) AS mismatches;"
```

Check that both pairs of counts match and mismatches is zero. Apply the identity migration, verify both unique indexes, then install the SDK in the service virtualenv.

```bash
sudo mariadb MAIN_DB < "$stage/002-firebase-auth.sql"
sudo mariadb MAIN_DB -e 'SHOW CREATE TABLE users\G'
sudo "$api_python" -m pip install -r "$stage/requirements.txt"
"$api_python" -m py_compile "$stage/server.py"
svc_user=$(systemctl show "$api_unit" -p User --value)
svc_user=${svc_user:-root}
key_path=/home/ubuntu/firebase-service-account.json
sudo chown "$svc_user" "$key_path"
sudo chmod 600 "$key_path"
read -r -p 'Expected Firebase web project ID: ' expected_project
sudo -u "$svc_user" env GOOGLE_APPLICATION_CREDENTIALS="$key_path" "$api_python" -c '
import sys, firebase_admin
from firebase_admin import auth
app = firebase_admin.initialize_app()
if app.project_id != sys.argv[1]:
    sys.exit("Service credential and web project IDs differ")
auth.list_users(max_results=1)
' "$expected_project"
sudo install -d "/etc/systemd/system/$api_unit.d"
printf '[Service]\nEnvironment="GOOGLE_APPLICATION_CREDENTIALS=%s"\n' "$key_path" |
  sudo tee "/etc/systemd/system/$api_unit.d/dayquid-firebase.conf" >/dev/null
sudo tee "$api_module" < "$stage/server.py" >/dev/null
sudo systemctl daemon-reload
sudo systemctl start "$api_unit"
sudo systemctl is-active "$api_unit"
curl -fsS "$api_origin/health"
test "$(curl -sS -o /dev/null -w '%{http_code}' "$api_origin/me")" = 401
```

If the unit uses EnvironmentFile, set any existing GOOGLE_APPLICATION_CREDENTIALS entry there to the same path. Confirm the service user can traverse the key directory under the unit's filesystem restrictions. Keep DB_NAME set to MAIN_DB and preserve the existing DB and CORS settings.

## Release the frontend and verify access

In the DayQuid Vercel project, open **Settings → Environment Variables**. Add the six `NEXT_PUBLIC_FIREBASE_*` values from the Firebase web app configuration and set `NEXT_PUBLIC_API_URL` to the public HTTPS API origin. Select **Production** for each variable. The service-account JSON belongs on Lightsail.

Redeploy the Firebase frontend from the **Deployments** tab after saving the variables. Next.js embeds the values during the build. The local `.env.local` file is Git-ignored and stays on the development machine. [Vercel environment variables](https://vercel.com/docs/environment-variables)

Open the production site in a fresh private window. A sign-in attempt from the Firebase form should be followed by `GET /me` after verification. A tab that still sends `POST /auth/signin` is running the older frontend and needs to reload.

```sh
npm ci
node --test tests/*.test.cjs
npm run build
```

1. On staging, sign up with a mailbox you control. Open a dated calendar URL before verification. Confirm the verification screen shows that address, resend gives feedback and a cooldown, and the calendar stays gated. A direct request with the unverified ID token must return 403.
2. Follow the email link, then click **I've verified my email** in the original tab. Check that the calendar opens immediately. Sign out and verify the password-reset email and subsequent sign-in.
3. Use a legacy pilot account with a known ledger. Record its user ID, calendar ID and revision before login. After verified linking, compare all three and check the ledger contents. A plain read should preserve the revision.
4. With a separate, empty, disposable verified staging account, run the script below. It prompts privately for a Firebase ID token and writes a test ledger. Delete the disposable account through Settings when finished.

```sh
python3 tests/verify_calendar_api.py https://YOUR-STAGING-API
```

## Recovery

If the cutover fails, stop the API, retain the current module and database, and keep the frontend in maintenance. Before anyone has used Firebase account management or written new data, the backup module and matching frontend release can be restored with the previous service environment. The additional nullable columns and indexes can stay in place. For a failure after use, preserve linked UIDs, user IDs and document revisions and fix forward. Restoring a pre-cutover database can discard accepted ledger writes or reconnect a changed account to its legacy password.

If an account deletion loses its database connection after Firebase confirms deletion, MariaDB may retain a row linked to a deleted UID. Confirm the UID's deletion in Firebase and reconcile the original deletion request under maintenance before removing the local row. Never relink that row solely because a new Firebase account has the same email.

## Roll out Google sign-in and profile setup

1. In Firebase Authentication, enable **Google** under **Sign-in method**, select the project support email, and check that the live frontend hostname is in **Authorized domains**. [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin)
2. Back up MAIN_DB as described above, then run `sudo mariadb MAIN_DB < 003-profile-setup.sql` on Lightsail from the directory containing the uploaded migration. Existing users keep their current profiles. Install the reviewed `server.py` in the module Uvicorn actually imports and restart the API using its regular environment.
3. Deploy the frontend after the API update. Sign in with a verified legacy account to confirm it opens its existing calendar. Test a new Google account and a new email/password account on staging. Check a taken and an available username, reload before completing the form, then complete setup and reload again. Confirm that the welcome form appears until setup is complete.

### Link a legacy username to a verified email

Check both the legacy username and the target email in MAIN_DB before the first sign-in with that email. This tells you whether the legacy row already owns the address or whether Firebase sign-in has already provisioned a separate row.

```sql
USE MAIN_DB;
SET @legacy_username = 'REPLACE_WITH_LEGACY_USERNAME';
SET @target_email = 'REPLACE_WITH_VERIFIED_EMAIL';
SELECT u.id, u.username, u.email, u.firebase_uid IS NOT NULL AS linked, u.is_active,
       (SELECT COUNT(*) FROM calendars WHERE user_id = u.id) AS calendars,
       (SELECT COUNT(*) FROM calendars c JOIN calendar_documents d ON d.calendar_id = c.id
        WHERE c.user_id = u.id) AS saved_ledgers
FROM users u
WHERE u.username = @legacy_username OR u.email = @target_email;
```

If the active legacy row already has the target email, sign in with that verified email and confirm that the original calendar opens. If the query shows only the active legacy row, its email is empty and it has no Firebase UID, assign the verified email in the same MariaDB session.

```sql
UPDATE users AS legacy
LEFT JOIN users AS other ON other.email = @target_email AND other.id <> legacy.id
SET legacy.email = @target_email
WHERE legacy.username = @legacy_username AND legacy.is_active = 1
  AND legacy.firebase_uid IS NULL AND (legacy.email IS NULL OR TRIM(legacy.email) = '')
  AND other.id IS NULL;
SELECT ROW_COUNT() AS updated_users;
```

Expect one updated row. The next verified sign-in binds the Firebase UID to the same MariaDB user ID and retains its calendars and ledger revisions. If the target email belongs to a separate row, or the legacy row already uses a different address or Firebase UID, stop and reconcile the identities and calendars before making changes. Keep both records while investigating.
