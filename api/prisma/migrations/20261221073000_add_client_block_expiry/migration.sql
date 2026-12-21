ALTER TABLE `Incident`
  ADD COLUMN `blockDurationDays` INTEGER NULL,
  ADD COLUMN `blockExpiresAt` DATETIME(3) NULL;

ALTER TABLE `Player` ADD COLUMN `blockExpiresAt` DATETIME(3) NULL;

ALTER TABLE `ClientAccount` ADD COLUMN `blockExpiresAt` DATETIME(3) NULL;
