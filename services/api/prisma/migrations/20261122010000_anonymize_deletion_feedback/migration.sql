-- Remove direct identifiers from deletion feedback and retain only anonymous feedback.
UPDATE "DeletionFeedback" SET "userId" = NULL, "email" = '' WHERE "userId" IS NOT NULL OR "email" <> '';
ALTER TABLE "DeletionFeedback" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "DeletionFeedback" ALTER COLUMN "email" DROP DEFAULT;
UPDATE "DeletionFeedback" SET "email" = NULL WHERE "email" = '';
