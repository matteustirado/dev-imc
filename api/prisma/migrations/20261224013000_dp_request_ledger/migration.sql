CREATE TABLE `SolidesDpRequest` (
    `id` VARCHAR(191) NOT NULL,
    `unitId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `providerBinding` VARCHAR(64) NOT NULL,
    `requestKey` VARCHAR(64) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `providerId` VARCHAR(20) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `SolidesDpRequest_unitId_userId_requestKey_key`(`unitId`, `userId`, `requestKey`),
    INDEX `SolidesDpRequest_unitId_userId_status_idx`(`unitId`, `userId`, `status`),
    PRIMARY KEY (`id`),
    CONSTRAINT `SolidesDpRequest_unitId_fkey` FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `SolidesDpRequest_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;