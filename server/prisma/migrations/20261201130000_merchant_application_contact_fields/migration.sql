-- Add optional fields so legacy merchant records remain unchanged.
ALTER TABLE `merchant_accounts` ADD COLUMN `residential_address` TEXT NULL;

ALTER TABLE `merchant_shops`
    ADD COLUMN `contact_phone` VARCHAR(40) NULL,
    ADD COLUMN `opening_hours` TEXT NULL;
