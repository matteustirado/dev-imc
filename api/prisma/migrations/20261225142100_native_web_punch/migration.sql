CREATE TABLE `SolidesDpPunchCredential` (
  `linkId` VARCHAR(191) NOT NULL,
  `encrypted` VARCHAR(512) NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`linkId`),
  CONSTRAINT `SolidesDpPunchCredential_linkId_fkey` FOREIGN KEY (`linkId`) REFERENCES `SolidesDpLink`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `SolidesDpPunchAttempt` (
  `id` VARCHAR(191) NOT NULL,
  `unitId` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `requestId` VARCHAR(36) NOT NULL,
  `status` VARCHAR(20) NOT NULL,
  `providerId` VARCHAR(20) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `SolidesDpPunchAttempt_unitId_userId_requestId_key`(`unitId`, `userId`, `requestId`),
  INDEX `SolidesDpPunchAttempt_unitId_userId_status_idx`(`unitId`, `userId`, `status`),
  INDEX `SolidesDpPunchAttempt_unitId_userId_createdAt_idx`(`unitId`, `userId`, `createdAt`),
  CONSTRAINT `SolidesDpPunchAttempt_unitId_fkey` FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `SolidesDpPunchAttempt_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
