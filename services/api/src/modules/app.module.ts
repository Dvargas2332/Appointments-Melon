import { Module } from "@nestjs/common";
import { AppointmentsController } from "./appointments.controller";
import { AuthController } from "./auth.controller";
import { BusinessController } from "./business.controller";
import { HealthController } from "./health.controller";
import { NotificationsController } from "./notifications.controller";
import { PrismaModule } from "./prisma.module";
import { UsersController } from "./users.controller";
import { AuthService } from "../services/auth.service";
import { BookingService } from "../services/booking.service";

// SubscriptionController/SubscriptionService stay in the repo but are not
// registered: the paid plan is parked until the agenda itself is solid.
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
  providers: [BookingService, AuthService],
})
export class AppModule {}
