-- DropForeignKey
ALTER TABLE `CouponBenefitItem` DROP FOREIGN KEY `CouponBenefitItem_couponId_fkey`;

-- AlterTable
ALTER TABLE `Coupon` ADD COLUMN `appliesTo` ENUM('ENTRY', 'LOCKER', 'CONSUMPTION', 'TOTAL') NOT NULL DEFAULT 'ENTRY',
    ADD COLUMN `linkedCheckInId` VARCHAR(191) NULL,
    ADD COLUMN `parentCouponId` VARCHAR(191) NULL,
    ADD COLUMN `reservedForName` VARCHAR(191) NULL,
    ADD COLUMN `rules` JSON NULL,
    ADD COLUMN `triggerMode` ENUM('CODE', 'AUTOMATIC') NOT NULL DEFAULT 'CODE',
    MODIFY `code` VARCHAR(191) NULL,
    MODIFY `value` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    MODIFY `validUntil` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `Coupon_parentCouponId_idx` ON `Coupon`(`parentCouponId`);

-- CreateIndex
CREATE INDEX `Coupon_linkedCheckInId_idx` ON `Coupon`(`linkedCheckInId`);

-- AddForeignKey
ALTER TABLE `Coupon` ADD CONSTRAINT `Coupon_parentCouponId_fkey` FOREIGN KEY (`parentCouponId`) REFERENCES `Coupon`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CouponBenefitItem` ADD CONSTRAINT `CouponBenefitItem_couponId_fkey` FOREIGN KEY (`couponId`) REFERENCES `Coupon`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
