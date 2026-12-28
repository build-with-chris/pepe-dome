-- CreateTable
CREATE TABLE "welcome_vouchers" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "subscriber_id" TEXT,
    "amount_cent" INTEGER NOT NULL,
    "min_cent" INTEGER NOT NULL,
    "valid_until" DATE NOT NULL,
    "mail_sent_at" TIMESTAMP(3),
    "redeemed_at" TIMESTAMP(3),
    "redeemed_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "welcome_vouchers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "welcome_vouchers_code_key" ON "welcome_vouchers"("code");

-- CreateIndex
CREATE UNIQUE INDEX "welcome_vouchers_subscriber_id_key" ON "welcome_vouchers"("subscriber_id");

-- AddForeignKey
ALTER TABLE "welcome_vouchers" ADD CONSTRAINT "welcome_vouchers_subscriber_id_fkey" FOREIGN KEY ("subscriber_id") REFERENCES "subscribers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Wie bei der Kursbuchung: Zugriff nur über den Server, nicht über die offene Supabase-Schnittstelle.
ALTER TABLE "welcome_vouchers" ENABLE ROW LEVEL SECURITY;
