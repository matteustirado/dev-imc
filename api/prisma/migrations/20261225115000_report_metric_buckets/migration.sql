CREATE TABLE `ReportMetricBucket` (
  `id` VARCHAR(191) NOT NULL,
  `unitId` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(32) NOT NULL,
  `dimension` VARCHAR(32) NOT NULL,
  `bucketAt` DATETIME(3) NOT NULL,
  `count` INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `ReportMetricBucket_unitId_kind_dimension_bucketAt_key`(`unitId`, `kind`, `dimension`, `bucketAt`),
  INDEX `ReportMetricBucket_unitId_kind_bucketAt_idx`(`unitId`, `kind`, `bucketAt`),
  CONSTRAINT `ReportMetricBucket_unitId_fkey` FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;