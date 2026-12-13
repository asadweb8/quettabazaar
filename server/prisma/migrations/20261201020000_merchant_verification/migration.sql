-- Additive merchant verification schema. Existing merchant records and status values are preserved.

ALTER TABLE `merchant_accounts`
  MODIFY `status` ENUM('PENDING', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'PENDING',
  ADD COLUMN `father_name` VARCHAR(150) NULL,
  ADD COLUMN `date_of_birth` DATE NULL,
  ADD COLUMN `cnic_encrypted` TEXT NULL,
  ADD COLUMN `cnic_lookup_hash` CHAR(64) NULL,
  ADD COLUMN `application_ref` VARCHAR(30) NULL,
  ADD COLUMN `identity_status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'RESUBMIT_REQUIRED') NOT NULL DEFAULT 'PENDING',
  ADD COLUMN `business_status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'RESUBMIT_REQUIRED') NOT NULL DEFAULT 'PENDING',
  ADD COLUMN `submitted_at` DATETIME(3) NULL,
  ADD COLUMN `reviewed_at` DATETIME(3) NULL,
  ADD COLUMN `reviewed_by_admin_id` VARCHAR(36) NULL,
  ADD COLUMN `admin_feedback` TEXT NULL,
  ADD COLUMN `requested_documents_note` TEXT NULL;

CREATE UNIQUE INDEX `merchant_accounts_cnic_lookup_hash_key` ON `merchant_accounts`(`cnic_lookup_hash`);
CREATE UNIQUE INDEX `merchant_accounts_application_ref_key` ON `merchant_accounts`(`application_ref`);
CREATE INDEX `merchant_accounts_status_submitted_at_idx` ON `merchant_accounts`(`status`, `submitted_at`);

CREATE TABLE `merchant_application_documents` (
  `id` VARCHAR(36) NOT NULL,
  `merchant_account_id` VARCHAR(36) NOT NULL,
  `document_type` ENUM('PROFILE_PHOTO', 'CNIC_FRONT', 'CNIC_BACK', 'BUSINESS_DOCUMENT', 'BUSINESS_LICENSE', 'TAX_DOCUMENT', 'OTHER') NOT NULL,
  `storage_key` VARCHAR(255) NOT NULL,
  `original_file_name` VARCHAR(255) NULL,
  `mime_type` VARCHAR(100) NOT NULL,
  `size_bytes` INTEGER NOT NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `is_current` BOOLEAN NOT NULL DEFAULT true,
  `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'RESUBMIT_REQUIRED') NOT NULL DEFAULT 'PENDING',
  `review_reason` TEXT NULL,
  `uploaded_by_user_id` VARCHAR(36) NOT NULL,
  `reviewed_by_admin_id` VARCHAR(36) NULL,
  `reviewed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `merchant_application_documents_storage_key_key` (`storage_key`),
  UNIQUE INDEX `merchant_app_docs_account_type_version_key` (`merchant_account_id`, `document_type`, `version`),
  INDEX `merchant_app_docs_account_type_current_idx` (`merchant_account_id`, `document_type`, `is_current`),
  CONSTRAINT `merchant_application_documents_merchant_account_id_fkey`
    FOREIGN KEY (`merchant_account_id`) REFERENCES `merchant_accounts`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `admin_audit_logs_target_type_target_id_created_at_idx`
  ON `admin_audit_logs`(`target_type`, `target_id`, `created_at`);

INSERT INTO `role_permissions` (`id`, `role`, `resource`, `action`, `scope`)
VALUES
  (UUID(), 'ADMIN', 'MERCHANT_APPLICATIONS', 'READ', 'ALL'),
  (UUID(), 'ADMIN', 'MERCHANT_APPLICATIONS', 'UPDATE', 'ALL'),
  (UUID(), 'SUPER_ADMIN', 'MERCHANT_APPLICATIONS', 'MANAGE', 'ALL');
