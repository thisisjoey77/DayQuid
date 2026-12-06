-- Existing accounts keep their profiles. The API marks newly provisioned accounts.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS needs_profile_setup TINYINT(1) NOT NULL DEFAULT 0;
