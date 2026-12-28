-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "suggestions" (
    "id" UUID NOT NULL,
    "form_name" TEXT NOT NULL,
    "institution" TEXT,
    "pdf_url" TEXT NOT NULL,
    "email" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "suggestions_created_at_idx" ON "suggestions"("created_at");


-- Supabase publishes every table in "public" through its Data API, to anyone with the project's public key.
-- Row level security with no policies closes that door. The API connects as the table's owner, which RLS does not apply to.
ALTER TABLE "suggestions" ENABLE ROW LEVEL SECURITY;
