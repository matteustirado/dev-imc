ALTER TABLE `ClientAccount` ADD COLUMN `mirrorStaffUserId` VARCHAR(191) NULL;

UPDATE `ClientAccount` c
JOIN `User` u ON u.unitId = c.unitId AND u.username = c.username
SET c.mirrorStaffUserId = u.id;

UPDATE `ClientAccount` c
SET c.mirrorStaffUserId = CONCAT('unresolved-', c.id)
WHERE c.mirrorStaffUserId IS NULL AND (
  c.email LIKE '%@staff.vortice.local' OR c.email LIKE '%+staff@vortice.local'
  OR EXISTS (SELECT 1 FROM `User` u WHERE u.unitId = c.unitId AND BINARY u.password = BINARY c.password)
);

CREATE UNIQUE INDEX `ClientAccount_mirrorStaffUserId_key` ON `ClientAccount`(`mirrorStaffUserId`);

CREATE TABLE `ClientPortalSession` (
  `id` VARCHAR(191) NOT NULL,
  `clientId` VARCHAR(191) NOT NULL,
  `tokenHash` VARCHAR(191) NOT NULL,
  `credentialVersion` VARCHAR(191) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `ClientPortalSession_tokenHash_key`(`tokenHash`),
  INDEX `ClientPortalSession_clientId_expiresAt_idx`(`clientId`, `expiresAt`),
  INDEX `ClientPortalSession_expiresAt_idx`(`expiresAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ClientPortalSession` ADD CONSTRAINT `ClientPortalSession_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `ClientAccount`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
