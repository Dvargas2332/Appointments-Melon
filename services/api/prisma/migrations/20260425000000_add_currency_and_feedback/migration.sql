-- Moneda por negocio, precio con nombre neutro y motivo de baja de cuenta.

-- CreateTable
CREATE TABLE "DeletionFeedback" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeletionFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeletionFeedback_createdAt_idx" ON "DeletionFeedback"("createdAt");

-- CreateIndex
CREATE INDEX "DeletionFeedback_reason_idx" ON "DeletionFeedback"("reason");

-- AlterTable
ALTER TABLE "Business" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'JPY';

-- RenameColumn (el precio ya no es solo en yenes)
ALTER TABLE "Service" RENAME COLUMN "priceYen" TO "price";
