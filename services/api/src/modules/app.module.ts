import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { AppointmentsController } from "./appointments.controller";
import { AuthController } from "./auth.controller";
import { BusinessController } from "./business.controller";
import { HealthController } from "./health.controller";
import { NotificationsController } from "./notifications.controller";
import { PrismaModule } from "./prisma.module";
import { UsersController } from "./users.controller";
import { AccountSecurityService } from "../services/account-security.service";
import { AuthService } from "../services/auth.service";
import { BookingService } from "../services/booking.service";
import { RetentionService } from "../services/retention.service";
import { SecurityMiddleware } from "../common/security.middleware";

@Module({
  imports: [PrismaModule],
  controllers: [
    HealthController,
    UsersController,
    BusinessController,
    AppointmentsController,
    AuthController,
    NotificationsController,
  ],
  providers: [BookingService, AuthService, AccountSecurityService, RetentionService, SecurityMiddleware],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(SecurityMiddleware).forRoutes("*");
  }
}
