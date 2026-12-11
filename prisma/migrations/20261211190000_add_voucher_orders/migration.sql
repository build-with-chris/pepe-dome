-- CreateEnum
CREATE TYPE "VoucherOrderStatus" AS ENUM ('BESTELLT', 'BEZAHLT', 'EINGELOEST', 'STORNIERT');

-- CreateTable
CREATE TABLE "voucher_orders" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "status" "VoucherOrderStatus" NOT NULL DEFAULT 'BESTELLT',
    "tickets" INTEGER NOT NULL,
    "price_cent" INTEGER NOT NULL,
    "buyer_name" TEXT NOT NULL,
    "buyer_email" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'de',
    "recipient_name" TEXT,
    "greeting" TEXT,
    "giver_name" TEXT,
    "valid_until" DATE,
    "paid_at" TIMESTAMP(3),
    "paid_by" TEXT,
    "voucher_sent_at" TIMESTAMP(3),
    "redeemed_at" TIMESTAMP(3),
    "redeemed_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voucher_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "voucher_orders_number_key" ON "voucher_orders"("number");

-- CreateIndex
CREATE INDEX "voucher_orders_status_created_at_idx" ON "voucher_orders"("status", "created_at");
