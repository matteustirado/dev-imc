CREATE TABLE `SolidesGestaoDirectory` (
  `unitId` VARCHAR(191) NOT NULL,
  `externalId` VARCHAR(20) NOT NULL,
  `providerBinding` VARCHAR(64) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `position` VARCHAR(160) NULL,
  `department` VARCHAR(160) NULL,
  `manager` VARCHAR(160) NULL,
  `active` BOOLEAN NOT NULL,
  `present` BOOLEAN NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `SolidesGestaoDirectory_unitId_providerBinding_present_idx`(`unitId`, `providerBinding`, `present`),
  PRIMARY KEY (`unitId`, `externalId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SolidesGestaoSyncState` (
  `unitId` VARCHAR(191) NOT NULL,
  `providerBinding` VARCHAR(64) NOT NULL,
  `lastSyncedAt` DATETIME(3) NULL,
  `lastAttemptAt` DATETIME(3) NOT NULL,
  `count` INTEGER NOT NULL DEFAULT 0,
  `lastError` VARCHAR(64) NULL,
  PRIMARY KEY (`unitId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `SolidesGestaoDirectory` ADD CONSTRAINT `SolidesGestaoDirectory_unitId_fkey` FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `SolidesGestaoSyncState` ADD CONSTRAINT `SolidesGestaoSyncState_unitId_fkey` FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;