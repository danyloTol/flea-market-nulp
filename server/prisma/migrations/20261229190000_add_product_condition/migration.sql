CREATE TYPE "ProductCondition" AS ENUM ('NEW', 'USED');
ALTER TABLE "products" ADD COLUMN "condition" "ProductCondition";
