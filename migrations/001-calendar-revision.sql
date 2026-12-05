-- Existing documents start at revision 1. Revision 0 represents an absent row.
ALTER TABLE calendar_documents
    ADD COLUMN IF NOT EXISTS revision BIGINT UNSIGNED NOT NULL DEFAULT 1;
