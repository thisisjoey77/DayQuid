# Release Organize and saved calendar views

For the Email/Password cutover, follow the [Firebase deployment runbook](docs/firebase-deployment.md).

This release uses calendar API v3. Transfer the updated local [server.py](server.py) to the Lightsail module Uvicorn actually imports. The backend file is Git-ignored. Both v2 routes return 428 after the API switch, so coordinate the frontend deployment and have users refresh. Give anyone with pending edits time to save before switching.

**Upgrading from v2:** the existing revision column is sufficient. Verify it with the schema check in step 1, take and validate a fresh backup as in step 2, then go directly to step 4. The v3 API reads existing documents on demand. It stores optional parent, pin, archive and accent settings in the existing JSON column when users edit. Named views are browser preferences scoped to the signed-in account. If the revision column is missing, also complete step 3.


## 1. Prepare on Lightsail

Run the sequence on a separate API and database first. The documented production schema is `MAIN_DB` on MariaDB 10.11. Verify the database name against the service configuration. Use the MariaDB administrator authentication method for that host. Run the Lightsail shell blocks in Bash. The examples use local `sudo mariadb` access.

Identify the API service, its working directory, the Python interpreter in its virtual environment, and the module it imports. For example, a service running `uvicorn main:app` from `/srv/dayquid` loads `/srv/dayquid/main.py` unless its module search path is overridden.

```sh
systemctl list-units --type=service | grep -Ei 'dayquid|uvicorn|fastapi'
read -r -p 'API systemd unit: ' api_unit
systemctl show "$api_unit" -p WorkingDirectory -p ExecStart
read -r -p 'Absolute path of the active Python module: ' api_module
read -r -p 'Absolute path of the service Python interpreter: ' api_python
```

Upload the local `server.py` as a staging file. On your Mac, from the DayQuid folder, use the same SSH destination you normally use for Lightsail. Add your usual SSH identity option if needed.

```sh
printf 'Lightsail SSH destination (user@host or SSH alias): '
IFS= read -r api_host
scp server.py "$api_host:dayquid-server.py.new"
```

On Lightsail, compare the staged copy to the active module. Keep any host-specific authentication, environment and account changes. If the two files have diverged, apply the calendar model, calendar lookup and calendar route changes to a copy of the active module and stage that combined file. Check it with the service interpreter.

```sh
sudo diff -u "$api_module" "$HOME/dayquid-server.py.new"
"$api_python" -m py_compile "$HOME/dayquid-server.py.new"
"$api_python" -c 'from pydantic import ConfigDict, field_validator; from fastapi import FastAPI'
sudo mariadb MAIN_DB -e 'SHOW CREATE TABLE calendar_documents\G'
```

## 2. Pause writes, back up and verify a restore

Give users with open tabs time to finish their current saves. Stop every instance of the old API that serves this database. The example stops the identified systemd unit. Keep the service stopped until the backup, restore check and schema update succeed. Run each block separately and stop on any failed command.

```sh
sudo systemctl stop "$api_unit"
umask 077
release_dir=$(mktemp -d "$HOME/dayquid-release.XXXXXXXX")
sudo cp -p "$api_module" "$release_dir/api-before.py"
sudo mariadb-dump --single-transaction --quick --triggers --events --routines MAIN_DB > "$release_dir/main-before.sql"
test -s "$release_dir/main-before.sql"
```

Restore to a fresh scratch database on a host authorized to hold the backup. The following example uses the same host and requires enough free disk space for a second copy. Record the scratch database name with the backup.

```sh
restore_db=dayquid_restore_$(date +%Y%m%d_%H%M%S)
sudo mariadb -e "CREATE DATABASE \`$restore_db\` CHARACTER SET utf8mb4"
sudo mariadb "$restore_db" < "$release_dir/main-before.sql"
sudo mariadb -e "SELECT
 (SELECT COUNT(*) FROM MAIN_DB.calendar_documents) AS source_docs,
 (SELECT COUNT(*) FROM \`$restore_db\`.calendar_documents) AS restored_docs,
 (SELECT COUNT(*) FROM MAIN_DB.calendar_documents a
  LEFT JOIN \`$restore_db\`.calendar_documents b USING (calendar_id)
  WHERE b.calendar_id IS NULL OR BINARY a.data <> BINARY b.data) AS mismatches"
```

Proceed when the counts match and `mismatches` is zero. Retain the backup under your normal database-backup access and retention policy.

Verify that the staged Python models can read **every restored ledger** before changing production. This read-only check prints failing calendar IDs and the total checked. The Python process only validates the JSON streamed from MariaDB. The dummy environment values satisfy module imports.

```bash
set -o pipefail
sudo mariadb --batch --raw --skip-column-names "$restore_db" \
  -e 'SELECT calendar_id, JSON_COMPACT(data) FROM calendar_documents' |
  DB_PASSWORD=unused "$api_python" -c '
import runpy, sys
from pydantic import ValidationError
model = runpy.run_path(sys.argv[1])["CalendarData"]
checked = failed = 0
for line in sys.stdin:
    calendar_id, document = line.rstrip("\n").split("\t", 1)
    checked += 1
    try:
        model.model_validate_json(document)
    except ValidationError:
        failed += 1
        print("Review calendar", calendar_id)
print("Checked", checked, "ledgers. Failed:", failed)
sys.exit(bool(failed))
' "$HOME/dayquid-server.py.new"
```

Match the checked count to the restored document count. Resolve any failures on the restore before continuing.

## 3. Apply the MariaDB change once

Run this in the MariaDB monitor. The script in [migrations/001-calendar-revision.sql](migrations/001-calendar-revision.sql) contains the same ALTER. Existing rows start at revision 1. Revision 0 in the API means the row does not exist. This migration leaves the ledger JSON and the relational entries and tags tables intact.

```sql
USE MAIN_DB;
ALTER TABLE calendar_documents
    ADD COLUMN IF NOT EXISTS revision BIGINT UNSIGNED NOT NULL DEFAULT 1;
SHOW COLUMNS FROM calendar_documents LIKE 'revision';
SELECT COUNT(*) AS documents, SUM(revision <> 1) AS unexpected_revisions
FROM calendar_documents;
```

On the first rollout, expect zero unexpected revisions or NULL for an empty table. On a retry after versioned writes have begun, higher revisions are expected. Keep those values.

## 4. Install the API, then release the frontend

While the service is stopped, copy the reviewed file over the existing module, preserving the existing file owner and permissions. Set the health URL to the upstream used by this service.

```sh
sudo tee "$api_module" < "$HOME/dayquid-server.py.new" > /dev/null
sudo systemctl start "$api_unit"
sudo systemctl is-active "$api_unit"
read -r -p 'API origin for health check: ' api_origin
curl --fail --silent --show-error "$api_origin/health"
```

Run the repeatable API check from the project folder against your **staging** API. Supply a verified Firebase ID token for a disposable staging account with an empty ledger at the hidden prompt. The script races two first saves and two updates and checks full read-back. Delete the test account in Settings afterward. It uses the Python standard library.

```sh
python3 tests/verify_calendar_api.py https://YOUR-STAGING-API
```

A successful health check only confirms that the process started. Sign in with a pilot account on the new frontend, built with the correct `NEXT_PUBLIC_API_URL`. In the browser network panel, verify that `GET /me/calendar/v3` returns version 3 and a revision. An ordinary view must issue zero calendar PUTs. Users with an old tab need to refresh after the frontend release. The service rejects every authenticated unversioned PUT with 428, including autosaves from long-lived tabs.

1. Open the same pilot calendar in two tabs. In the first, add an amount with a new payee. Wait for a successful PUT, reload and check the payment, payee total and monthly Excel row.
2. In the second tab, make an edit. Expect 409 and an offer to download both versions. Verify that the first tab's payment survives and that the download contains the second tab's draft. Use the saved calendar to resume editing.
3. On a pilot ledger with existing data, check custom colors, generic payees such as Restaurant, multiple context tags, monthly totals and subscription plan history. Edit one note and compare again after reload.
4. Before broad release, try a cash purchase, a new café and a repeat payee with an actual user. Confirm they can complete each from the calendar and observe whether they find the suggested categories helpful.

5. On the pilot account, nest a category, confirm that its parent includes both direct and child spending, then preview a payee cleanup. Apply a subset and check undo before making another edit. Save a filtered calendar view and confirm its summary and export after a reload.

## Recovery

If checks fail, stop calendar writes and capture the current database and module. A UI-only rollback must keep the versioned write guard active. Restoring the original backend would reopen unconditional writes to every old tab. Before a versioned write has been accepted, the matching older release can be restored during maintenance after all writers are stopped and stale tabs are accounted for. The extra revision column has a default and can stay in place.

After any accepted writes, retain the current documents and their revisions. Compare affected calendars with the verified snapshot. Recover individual ledgers under maintenance after reconciling subsequent valid edits, and advance the revision when replacing a document. Rehearse the recovery on the scratch database first. Keep older writers blocked when reopening the service.
