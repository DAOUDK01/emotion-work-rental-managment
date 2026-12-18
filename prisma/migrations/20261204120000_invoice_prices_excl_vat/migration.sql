-- Invoice unit prices are now typed WITHOUT VAT (VAT added on top), like POS sales.
-- Invoices that already exist were priced VAT-inclusive, so they keep the old maths.
ALTER TABLE `invoices` ADD COLUMN `pricesExclVat` BOOLEAN NOT NULL DEFAULT true;
UPDATE `invoices` SET `pricesExclVat` = false;
