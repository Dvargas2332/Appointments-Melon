-- Registro de aceptación de términos y condiciones.
ALTER TABLE "user_clients" ADD COLUMN "termsAcceptedAt" TIMESTAMP(3);
ALTER TABLE "user_businesses" ADD COLUMN "termsAcceptedAt" TIMESTAMP(3);
