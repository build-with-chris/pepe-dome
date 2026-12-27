-- Kursbuchung (docs/specs/kursbuchung.md). Rein additiv: nur neue Typen und
-- Tabellen, an bestehenden Tabellen ändert sich nichts.

-- CreateEnum
CREATE TYPE "course_area" AS ENUM ('KINDER', 'AKROBATIK', 'CAPOEIRA');

-- CreateEnum
CREATE TYPE "session_status" AS ENUM ('GEPLANT', 'ABGESAGT');

-- CreateEnum
CREATE TYPE "booking_source" AS ENUM ('WEBSITE', 'TEAM', 'URBAN_SPORTS', 'WELLPASS');

-- CreateEnum
CREATE TYPE "booking_status" AS ENUM ('RESERVIERT', 'BESTAETIGT', 'STORNIERT', 'ABGELAUFEN');

-- CreateEnum
CREATE TYPE "booking_tariff" AS ENUM ('VOR_ORT', 'ONLINE', 'KARTE', 'ABO', 'KOSTENLOS', 'PARTNER');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('OFFEN', 'BEZAHLT', 'ERSTATTET', 'NICHT_NOETIG');

-- CreateEnum
CREATE TYPE "attendance" AS ENUM ('OFFEN', 'ANWESEND', 'NICHT_ERSCHIENEN');

-- CreateEnum
CREATE TYPE "partner_status" AS ENUM ('AUSSTEHEND', 'BILDSCHIRM_GESEHEN', 'VOM_PARTNER_BESTAETIGT', 'FEHLGESCHLAGEN');

-- CreateEnum
CREATE TYPE "product_type" AS ENUM ('SCHNUPPER', 'EINZEL', 'KARTE', 'ABO');

-- CreateEnum
CREATE TYPE "purchase_status" AS ENUM ('OFFEN', 'BEZAHLT', 'ABGEBROCHEN', 'FEHLGESCHLAGEN', 'TEILERSTATTET', 'ERSTATTET');

-- CreateEnum
CREATE TYPE "purchase_method" AS ENUM ('STRIPE', 'BAR', 'UEBERWEISUNG');

-- CreateEnum
CREATE TYPE "pass_entry_type" AS ENUM ('KAUF', 'RESERVIERUNG', 'FREIGABE', 'ENTWERTUNG', 'RUECKNAHME', 'KORREKTUR', 'ERSTATTUNG', 'ABLAUF');

-- CreateEnum
CREATE TYPE "membership_status" AS ENUM ('ZAHLUNG_AUSSTEHEND', 'AKTIV', 'ZAHLUNG_FEHLGESCHLAGEN', 'PAUSIERT', 'BEENDET');

-- CreateEnum
CREATE TYPE "contract_request_type" AS ENUM ('KUENDIGUNG', 'KUENDIGUNG_WICHTIGER_GRUND', 'WIDERRUF');

-- CreateEnum
CREATE TYPE "waitlist_status" AS ENUM ('WARTET', 'ANGEBOTEN', 'ANGENOMMEN', 'ABGELAUFEN', 'ZURUECKGEZOGEN');

-- CreateEnum
CREATE TYPE "mail_status" AS ENUM ('OFFEN', 'GESENDET', 'VERWORFEN', 'FEHLGESCHLAGEN', 'UNZUSTELLBAR');

-- CreateTable
CREATE TABLE "trainers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trainers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_offers" (
    "course_id" TEXT NOT NULL,
    "bookable" BOOLEAN NOT NULL DEFAULT false,
    "area" "course_area" NOT NULL,
    "capacity" INTEGER NOT NULL,
    "for_children" BOOLEAN NOT NULL DEFAULT false,
    "urban_sports" BOOLEAN NOT NULL DEFAULT false,
    "wellpass" BOOLEAN NOT NULL DEFAULT false,
    "trainer_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_offers_pkey" PRIMARY KEY ("course_id")
);

-- CreateTable
CREATE TABLE "course_sessions" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "planned_start" TIMESTAMP(3) NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "trainer_id" TEXT,
    "status" "session_status" NOT NULL DEFAULT 'GEPLANT',
    "note" TEXT,
    "manual" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "auth_user_id" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "emergency_phone" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'de',
    "reminders" BOOLEAN NOT NULL DEFAULT true,
    "stripe_customer_id" TEXT,
    "internal_note" TEXT,
    "anonymized_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participants" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "birth_year" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "customer_id" TEXT,
    "participant_id" TEXT,
    "guest_name" TEXT,
    "source" "booking_source" NOT NULL DEFAULT 'WEBSITE',
    "status" "booking_status" NOT NULL,
    "held_until" TIMESTAMP(3),
    "tariff" "booking_tariff" NOT NULL,
    "payment_status" "payment_status" NOT NULL DEFAULT 'OFFEN',
    "price_cent" INTEGER,
    "trial" BOOLEAN NOT NULL DEFAULT false,
    "attendance" "attendance" NOT NULL DEFAULT 'OFFEN',
    "attendance_seq" INTEGER NOT NULL DEFAULT 0,
    "attendance_at" TIMESTAMP(3),
    "attendance_by" TEXT,
    "partner_status" "partner_status",
    "partner_ref" TEXT,
    "pass_id" TEXT,
    "membership_id" TEXT,
    "purchase_id" TEXT,
    "terms_accepted_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by" TEXT,
    "late_cancel" BOOLEAN NOT NULL DEFAULT false,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "type" "product_type" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price_cent" INTEGER NOT NULL,
    "area" "course_area",
    "units" INTEGER,
    "validity_months" INTEGER,
    "bookings_per_month" INTEGER,
    "min_months" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchases" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "product_id" TEXT,
    "product_name" TEXT NOT NULL,
    "amount_cent" INTEGER NOT NULL,
    "refunded_cent" INTEGER NOT NULL DEFAULT 0,
    "status" "purchase_status" NOT NULL DEFAULT 'OFFEN',
    "method" "purchase_method" NOT NULL,
    "stripe_session_id" TEXT,
    "stripe_payment_intent_id" TEXT,
    "stripe_invoice_id" TEXT,
    "terms_accepted_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "passes" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "product_id" TEXT,
    "purchase_id" TEXT,
    "name" TEXT NOT NULL,
    "area" "course_area",
    "valid_until" TIMESTAMP(3) NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass_entries" (
    "id" TEXT NOT NULL,
    "pass_id" TEXT NOT NULL,
    "type" "pass_entry_type" NOT NULL,
    "units" INTEGER NOT NULL,
    "reserved" INTEGER NOT NULL,
    "booking_id" TEXT,
    "key" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pass_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "participant_id" TEXT,
    "product_id" TEXT,
    "name" TEXT NOT NULL,
    "area" "course_area",
    "price_cent" INTEGER NOT NULL,
    "bookings_per_month" INTEGER,
    "status" "membership_status" NOT NULL,
    "stripe_subscription_id" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL,
    "min_term_end" TIMESTAMP(3),
    "paid_until" TIMESTAMP(3),
    "cancel_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_requests" (
    "id" TEXT NOT NULL,
    "type" "contract_request_type" NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "contract" TEXT NOT NULL,
    "reason" TEXT,
    "wanted_date" TEXT,
    "customer_id" TEXT,
    "handled_at" TIMESTAMP(3),
    "handled_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waitlist_entries" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "participant_id" TEXT,
    "status" "waitlist_status" NOT NULL DEFAULT 'WARTET',
    "offer_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "waitlist_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_jobs" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "booking_id" TEXT,
    "session_id" TEXT,
    "status" "mail_status" NOT NULL DEFAULT 'OFFEN',
    "send_after" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "last_error" TEXT,
    "resend_id" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stripe_events" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "processed_at" TIMESTAMP(3),
    "error" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stripe_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_entries" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "login_attempts" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trainers_email_key" ON "trainers"("email");

-- CreateIndex
CREATE INDEX "course_sessions_starts_at_idx" ON "course_sessions"("starts_at");

-- CreateIndex
CREATE INDEX "course_sessions_trainer_id_starts_at_idx" ON "course_sessions"("trainer_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "course_sessions_course_id_planned_start_key" ON "course_sessions"("course_id", "planned_start");

-- CreateIndex
CREATE UNIQUE INDEX "customers_auth_user_id_key" ON "customers"("auth_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_stripe_customer_id_key" ON "customers"("stripe_customer_id");

-- CreateIndex
CREATE INDEX "participants_customer_id_idx" ON "participants"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_purchase_id_key" ON "bookings"("purchase_id");

-- CreateIndex
CREATE INDEX "bookings_session_id_status_idx" ON "bookings"("session_id", "status");

-- CreateIndex
CREATE INDEX "bookings_customer_id_created_at_idx" ON "bookings"("customer_id", "created_at");

-- CreateIndex
CREATE INDEX "bookings_membership_id_idx" ON "bookings"("membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_source_partner_ref_key" ON "bookings"("source", "partner_ref");

-- CreateIndex
CREATE UNIQUE INDEX "purchases_stripe_session_id_key" ON "purchases"("stripe_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchases_stripe_payment_intent_id_key" ON "purchases"("stripe_payment_intent_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchases_stripe_invoice_id_key" ON "purchases"("stripe_invoice_id");

-- CreateIndex
CREATE INDEX "purchases_customer_id_created_at_idx" ON "purchases"("customer_id", "created_at");

-- CreateIndex
CREATE INDEX "purchases_status_paid_at_idx" ON "purchases"("status", "paid_at");

-- CreateIndex
CREATE UNIQUE INDEX "passes_purchase_id_key" ON "passes"("purchase_id");

-- CreateIndex
CREATE INDEX "passes_customer_id_idx" ON "passes"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "pass_entries_key_key" ON "pass_entries"("key");

-- CreateIndex
CREATE INDEX "pass_entries_pass_id_created_at_idx" ON "pass_entries"("pass_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_stripe_subscription_id_key" ON "memberships"("stripe_subscription_id");

-- CreateIndex
CREATE INDEX "memberships_customer_id_idx" ON "memberships"("customer_id");

-- CreateIndex
CREATE INDEX "memberships_status_idx" ON "memberships"("status");

-- CreateIndex
CREATE INDEX "contract_requests_handled_at_created_at_idx" ON "contract_requests"("handled_at", "created_at");

-- CreateIndex
CREATE INDEX "waitlist_entries_session_id_status_created_at_idx" ON "waitlist_entries"("session_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "waitlist_entries_customer_id_idx" ON "waitlist_entries"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "mail_jobs_key_key" ON "mail_jobs"("key");

-- CreateIndex
CREATE UNIQUE INDEX "mail_jobs_resend_id_key" ON "mail_jobs"("resend_id");

-- CreateIndex
CREATE INDEX "mail_jobs_status_send_after_idx" ON "mail_jobs"("status", "send_after");

-- CreateIndex
CREATE INDEX "mail_jobs_created_at_idx" ON "mail_jobs"("created_at");

-- CreateIndex
CREATE INDEX "stripe_events_processed_at_idx" ON "stripe_events"("processed_at");

-- CreateIndex
CREATE INDEX "audit_entries_entity_entity_id_idx" ON "audit_entries"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "audit_entries_created_at_idx" ON "audit_entries"("created_at");

-- CreateIndex
CREATE INDEX "login_attempts_kind_hash_created_at_idx" ON "login_attempts"("kind", "hash", "created_at");

-- AddForeignKey
ALTER TABLE "course_offers" ADD CONSTRAINT "course_offers_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offers" ADD CONSTRAINT "course_offers_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_sessions" ADD CONSTRAINT "course_sessions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_sessions" ADD CONSTRAINT "course_sessions_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "course_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passes" ADD CONSTRAINT "passes_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passes" ADD CONSTRAINT "passes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passes" ADD CONSTRAINT "passes_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass_entries" ADD CONSTRAINT "pass_entries_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "passes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_requests" ADD CONSTRAINT "contract_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "course_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Eine Person steht höchstens einmal aktiv in einem Termin.
CREATE UNIQUE INDEX "bookings_active_person_key" ON "bookings" ("session_id", "customer_id", COALESCE("participant_id", ''))
  WHERE "customer_id" IS NOT NULL AND "status" IN ('RESERVIERT', 'BESTAETIGT');
CREATE UNIQUE INDEX "waitlist_active_person_key" ON "waitlist_entries" ("session_id", "customer_id", COALESCE("participant_id", ''))
  WHERE "status" IN ('WARTET', 'ANGEBOTEN');

-- Unsinnige Werte hält schon die Datenbank ab.
ALTER TABLE "course_offers" ADD CONSTRAINT "course_offers_capacity_check" CHECK ("capacity" BETWEEN 1 AND 500);
ALTER TABLE "course_sessions" ADD CONSTRAINT "course_sessions_capacity_check" CHECK ("capacity" BETWEEN 0 AND 500);
ALTER TABLE "course_sessions" ADD CONSTRAINT "course_sessions_zeit_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "products" ADD CONSTRAINT "products_preis_check" CHECK ("price_cent" >= 0);
ALTER TABLE "products" ADD CONSTRAINT "products_karte_check" CHECK ("type" <> 'KARTE' OR COALESCE("units", 0) > 0);
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_betrag_check" CHECK ("amount_cent" >= 0 AND "refunded_cent" BETWEEN 0 AND "amount_cent");

-- Karten-Journal und Protokoll sind nur zum Anfügen da.
CREATE FUNCTION "nur_anfuegen"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'In % wird nur angefuegt, nicht geaendert oder geloescht', TG_TABLE_NAME;
END;
$$;
CREATE TRIGGER "pass_entries_nur_anfuegen" BEFORE UPDATE OR DELETE ON "pass_entries"
  FOR EACH ROW EXECUTE FUNCTION "nur_anfuegen"();
CREATE TRIGGER "audit_entries_nur_anfuegen" BEFORE UPDATE OR DELETE ON "audit_entries"
  FOR EACH ROW EXECUTE FUNCTION "nur_anfuegen"();

-- Supabase stellt das Schema public über eine eigene API bereit. RLS ohne
-- Regel sperrt sie für diese Tabellen, der Server verbindet sich als postgres.
ALTER TABLE "trainers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "course_offers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "course_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "participants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "passes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pass_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contract_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "waitlist_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mail_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stripe_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "booking_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;
