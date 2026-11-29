# Three-part payment labels

The frontend uses categories, merchants, and optional context tags. Existing
general and specific labels remain categories and merchants without being
reclassified. Existing subscriptions start with no category or context tags.

The API source `server.py` is intentionally Git-ignored and is not included in
this repository. Deploy the updated local file separately to the API host (where
it may be named `main.py`).

Before deploying, back up the database and verify the backup can be restored.
No new MariaDB table is required. The API must preserve `context` on the
calendar document and payments, and `general` and `context` on subscriptions.
The updated API returns these fields with empty defaults for old documents.

Test on a separate API and database first. Older frontends can overwrite context
tags when saving, even against the updated API. For production, prevent edits
from older clients, deploy and restart the API, deploy the frontend, then reload
all open clients before allowing edits again. Verify a payment with multiple
context tags and a categorized subscription survive a reload.
