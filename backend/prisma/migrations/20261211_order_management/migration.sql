BEGIN;

CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- Legacy orders only recorded a description. Keep their missing metadata null.
ALTER TABLE "Order"
    ADD COLUMN "tracking_number" TEXT,
    ADD COLUMN "Price" DOUBLE PRECISION,
    ADD COLUMN "Date_Created" TIMESTAMP(3),
    ADD COLUMN "Date_Updated" TIMESTAMP(3),
    ADD COLUMN "Status" "OrderStatus";

-- Defaults apply to new orders without inventing dates or statuses for old ones.
ALTER TABLE "Order"
    ALTER COLUMN "Date_Created" SET DEFAULT CURRENT_TIMESTAMP,
    ALTER COLUMN "Status" SET DEFAULT 'PENDING';

CREATE TABLE "Content" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "Name" TEXT NOT NULL,
    "Quantity" INTEGER NOT NULL,
    CONSTRAINT "Content_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Content_orderId_fkey" FOREIGN KEY ("orderId")
        REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Copy the complete original text before removing the superseded column.
INSERT INTO "Content" ("id", "orderId", "Name", "Quantity")
SELECT 'legacy-' || "id", "id", "Contents", 1 FROM "Order";

ALTER TABLE "Order" DROP COLUMN "Contents";
CREATE UNIQUE INDEX "Order_tracking_number_key" ON "Order"("tracking_number");

COMMIT;
