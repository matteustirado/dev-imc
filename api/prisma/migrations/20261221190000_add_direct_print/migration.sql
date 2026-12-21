-- CreateTable
CREATE TABLE `DirectPrintConfig` (
    `unitId` VARCHAR(191) NOT NULL,
    `mainStationId` VARCHAR(191) NULL,

    PRIMARY KEY (`unitId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DirectPrintStation` (
    `id` VARCHAR(191) NOT NULL,
    `unitId` VARCHAR(191) NOT NULL,
    `browserId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `paperWidth` INTEGER NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `ready` BOOLEAN NOT NULL DEFAULT false,
    `lastSeenAt` DATETIME(3) NULL,
    `pairingHash` VARCHAR(64) NULL,
    `pairingExpiresAt` DATETIME(3) NULL,
    `tokenHash` VARCHAR(64) NULL,

    UNIQUE INDEX `DirectPrintStation_pairingHash_key`(`pairingHash`),
    UNIQUE INDEX `DirectPrintStation_tokenHash_key`(`tokenHash`),
    UNIQUE INDEX `DirectPrintStation_unitId_browserId_key`(`unitId`, `browserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DirectPrintJob` (
    `id` VARCHAR(191) NOT NULL,
    `stationId` VARCHAR(191) NOT NULL,
    `unitId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `requestKey` VARCHAR(96) NOT NULL,
    `status` ENUM('QUEUED', 'CLAIMED', 'SPOOLED', 'EXPIRED', 'REJECTED', 'UNKNOWN') NOT NULL DEFAULT 'QUEUED',
    `payload` MEDIUMBLOB NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `claimedAt` DATETIME(3) NULL,

    INDEX `DirectPrintJob_stationId_status_expiresAt_idx`(`stationId`, `status`, `expiresAt`),
    INDEX `DirectPrintJob_status_expiresAt_idx`(`status`, `expiresAt`),
    UNIQUE INDEX `DirectPrintJob_unitId_requestKey_key`(`unitId`, `requestKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `DirectPrintConfig` ADD CONSTRAINT `DirectPrintConfig_unitId_fkey` FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DirectPrintStation` ADD CONSTRAINT `DirectPrintStation_unitId_fkey` FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DirectPrintJob` ADD CONSTRAINT `DirectPrintJob_stationId_fkey` FOREIGN KEY (`stationId`) REFERENCES `DirectPrintStation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
