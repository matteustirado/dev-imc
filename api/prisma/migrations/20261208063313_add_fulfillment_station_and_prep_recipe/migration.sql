-- AlterTable
ALTER TABLE `OrderItem` ADD COLUMN `deliveredAt` DATETIME(3) NULL,
    ADD COLUMN `deliveredById` VARCHAR(191) NULL,
    ADD COLUMN `fulfillmentStation` ENUM('NONE', 'SOFT', 'PREP') NOT NULL DEFAULT 'NONE',
    ADD COLUMN `fulfillmentStatus` ENUM('NONE', 'PENDING', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE `Product` ADD COLUMN `fulfillmentStation` ENUM('NONE', 'SOFT', 'PREP') NOT NULL DEFAULT 'NONE',
    ADD COLUMN `preparationMethod` TEXT NULL;

-- AddForeignKey
ALTER TABLE `OrderItem` ADD CONSTRAINT `OrderItem_deliveredById_fkey` FOREIGN KEY (`deliveredById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
