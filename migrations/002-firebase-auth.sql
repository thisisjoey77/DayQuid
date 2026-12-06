-- Run against MAIN_DB after checking legacy email ownership and uniqueness.
-- NULL identifies a legacy user who has not linked a Firebase account yet.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS firebase_uid VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin NULL,
    ADD COLUMN IF NOT EXISTS email VARCHAR(254) NULL,
    ADD UNIQUE INDEX IF NOT EXISTS uq_users_firebase_uid (firebase_uid),
    ADD UNIQUE INDEX IF NOT EXISTS uq_users_email (email);
