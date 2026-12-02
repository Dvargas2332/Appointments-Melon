import { BadRequestException, Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { z, ZodError } from "zod";
import { SubscriptionService } from "../services/subscription.service";
import { AuthGuard, RequestWithUser } from "./auth.guard";

const activateSchema = z.object({
  productId: z.string().min(1),
  purchaseToken: z.string().min(1),
});

@Controller("subscriptions")
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  // GET /subscriptions/me — estado actual de la membresía
  @UseGuards(AuthGuard)
  @Get("me")
  getMySubscription(@Req() req: RequestWithUser) {
    if (req.user.kind !== "business") {
      throw new BadRequestException("Solo cuentas de negocio tienen membresía");
    }
    return this.subscriptionService.getSubscription(req.user.id);
  }

  // POST /subscriptions/activate — activar tras compra en Google Play
  @UseGuards(AuthGuard)
  @Post("activate")
  activate(@Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "business") {
      throw new BadRequestException("Solo cuentas de negocio pueden activar membresía");
    }
    try {
      const input = activateSchema.parse(body);
      return this.subscriptionService.activateSubscription(req.user.id, input);
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }

  // POST /subscriptions/refresh — revalidar contra Google Play
  @UseGuards(AuthGuard)
  @Post("refresh")
  refresh(@Req() req: RequestWithUser) {
    if (req.user.kind !== "business") {
      throw new BadRequestException("Solo cuentas de negocio tienen membresía");
    }
    return this.subscriptionService.refreshSubscription(req.user.id);
  }

  // POST /subscriptions/cancel — marcar como cancelada (cancela acceso local)
  @UseGuards(AuthGuard)
  @Post("cancel")
  cancel(@Req() req: RequestWithUser) {
    if (req.user.kind !== "business") {
      throw new BadRequestException("Solo cuentas de negocio tienen membresía");
    }
    return this.subscriptionService.cancelSubscription(req.user.id);
  }
}
