ALTER TABLE `UnitSettings` ADD COLUMN `publicPricingVisible` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `singlePriceEnabled` BOOLEAN NOT NULL DEFAULT false;
