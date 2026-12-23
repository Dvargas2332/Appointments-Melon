import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, UseGuards, Req } from "@nestjs/common";
import { z } from "zod";
import { BookingService } from "../services/booking.service";
import { AuthGuard, RequestWithUser } from "./auth.guard";

const idSchema = z.string().min(1).max(64);
const createAppointmentSchema = z.object({
  businessId: idSchema,
  serviceId: idSchema,
  startAt: z.string().datetime({ offset: true }),
  staffId: idSchema.optional(),
  customerNote: z.string().trim().max(1000).optional(),
}).strict();
const updateStatusSchema = z.object({ status: z.enum(["CONFIRMED", "COMPLETED", "CANCELLED"]) }).strict();
const listAppointmentsSchema = z.object({
  businessId: idSchema.optional(),
  customerId: idSchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
}).strict();

@Controller("appointments")
export class AppointmentsController {
  constructor(private readonly booking: BookingService) {}

  @Post()
  @UseGuards(AuthGuard)
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "client") throw new ForbiddenException("Solo clientes pueden agendar");
    return this.booking.createAppointment(createAppointmentSchema.parse(body), req.user.id);
  }

  @Get()
  @UseGuards(AuthGuard)
  list(@Req() req: RequestWithUser, @Query() query: unknown) {
    const params = listAppointmentsSchema.parse(query);
    if (req.user.kind === "client") {
      return this.booking.listAppointments({
        businessId: params.businessId,
        customerId: req.user.id,
        limit: params.limit,
      });
    }
    if (!params.businessId) throw new ForbiddenException("Debe indicar businessId");
    return this.booking.listAppointments({ businessId: params.businessId, ownerId: req.user.id, limit: params.limit });
  }

  @Post(":id/cancel")
  @UseGuards(AuthGuard)
  cancel(@Req() req: RequestWithUser, @Param("id") id: string) {
    idSchema.parse(id);
    return this.booking.cancelAppointment(id, req.user);
  }

  @Patch(":id/status")
  @UseGuards(AuthGuard)
  updateStatus(@Req() req: RequestWithUser, @Param("id") id: string, @Body() body: unknown) {
    idSchema.parse(id);
    const input = updateStatusSchema.parse(body);
    return this.booking.setAppointmentStatus(id, req.user, input.status);
  }
}
