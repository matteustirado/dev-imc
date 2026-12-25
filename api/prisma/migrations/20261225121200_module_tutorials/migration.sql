CREATE TABLE `UserModuleTutorial` (
  `userId` VARCHAR(191) NOT NULL,
  `moduleKey` VARCHAR(48) NOT NULL,
  `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `finishedAt` DATETIME(3) NULL,
  `disposition` ENUM('COMPLETED', 'SKIPPED') NULL,
  PRIMARY KEY (`userId`, `moduleKey`),
  CONSTRAINT `UserModuleTutorial_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
