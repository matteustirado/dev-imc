ALTER TABLE `Locker`
  ADD COLUMN `holdDraftId` VARCHAR(36) NULL,
  ADD COLUMN `holdActorId` VARCHAR(191) NULL,
  ADD COLUMN `holdUntil` DATETIME(3) NULL,
  ADD UNIQUE INDEX `Locker_unitId_holdDraftId_key` (`unitId`, `holdDraftId`);
