import { Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { BookingService } from "../services/booking.service";
import { AuthGuard, RequestWithUser } from "./auth.guard";

@Controller("notifications")
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(private readonly booking: BookingService) {}

  @Get()
  list(@Req() req: RequestWithUser) {
    return this.booking.listNotifications(req.user.id, req.user.kind);
  }

  @Get("unread-count")
  unreadCount(@Req() req: RequestWithUser) {
    return this.booking.unreadNotificationCount(req.user.id, req.user.kind);
  }

  @Post("read")
  markRead(@Req() req: RequestWithUser) {
    return this.booking.markNotificationsRead(req.user.id, req.user.kind);
  }
}
