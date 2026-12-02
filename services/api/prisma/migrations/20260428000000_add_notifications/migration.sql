-- Centro de notificaciones para clientes y negocios.
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "relatedId" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- Canal SMS en las preferencias de notificación.
ALTER TABLE "user_clients" ADD COLUMN "notifySms" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user_businesses" ADD COLUMN "notifySms" BOOLEAN NOT NULL DEFAULT false;
