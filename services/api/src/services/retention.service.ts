import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RetentionService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    void this.cleanup();
    this.timer = setInterval(() => void this.cleanup(), DAY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async cleanup() {
    const now = Date.now();
    try {
      const [appointments, notifications, feedback, sessions] = await this.prisma.$transaction([
        this.prisma.appointment.deleteMany({
          where: { startAt: { lt: new Date(now - 730 * DAY_MS) } },
        }),
        this.prisma.notification.deleteMany({
          where: { createdAt: { lt: new Date(now - 90 * DAY_MS) } },
        }),
        this.prisma.deletionFeedback.deleteMany({
          where: { createdAt: { lt: new Date(now - 730 * DAY_MS) } },
        }),
        this.prisma.authSession.deleteMany({
          where: {
            OR: [
              { expiresAt: { lt: new Date(now - 7 * DAY_MS) } },
              { revokedAt: { lt: new Date(now - 7 * DAY_MS) } },
            ],
          },
        }),
      ]);
      this.logger.log(
        `Retencion aplicada: citas=${appointments.count}, notificaciones=${notifications.count}, bajas=${feedback.count}, sesiones=${sessions.count}`,
      );
    } catch {
      this.logger.error("No se pudo aplicar la retencion de datos");
    }
  }
}
