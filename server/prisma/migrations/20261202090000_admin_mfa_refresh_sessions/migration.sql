ALTER TABLE `users`
  ADD COLUMN `mfa_secret_enc` VARCHAR(255) NULL,
  ADD COLUMN `mfa_enabled` BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE `sessions`
  ADD COLUMN `refresh_token_hash` VARCHAR(64) NULL,
  ADD UNIQUE INDEX `sessions_refresh_token_hash_key` (`refresh_token_hash`);
