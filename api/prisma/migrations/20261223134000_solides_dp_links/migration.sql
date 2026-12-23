CREATE TABLE `SolidesDpLink` (
    `id` VARCHAR(191) NOT NULL,
    `unitId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `dpExternalId` VARCHAR(20) NOT NULL,
    `companyExternalId` VARCHAR(20) NOT NULL,
    `providerBinding` VARCHAR(64) NOT NULL,
    `approvedById` VARCHAR(191) NOT NULL,
    `approvedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `verifiedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `SolidesDpLink_unitId_userId_key`(`unitId`, `userId`),
    UNIQUE INDEX `SolidesDpLink_unitId_dpExternalId_key`(`unitId`, `dpExternalId`),
    INDEX `SolidesDpLink_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `SolidesDpLink` ADD CONSTRAINT `SolidesDpLink_unitId_fkey` FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `SolidesDpLink` ADD CONSTRAINT `SolidesDpLink_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
