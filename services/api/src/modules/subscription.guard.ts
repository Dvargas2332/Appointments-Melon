import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { SubscriptionService } from "../services/subscription.service";
import { AuthPayload } from "../types/auth-user";

/**
 * Requiere membresía activa para cuentas de negocio.
 * Siempre usar después de AuthGuard.
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly subscriptions: SubscriptionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthPayload | undefined;

    // Clientes no necesitan membresía
    if (!user || user.kind !== "business") return true;

    const isActive = await this.subscriptions.isActive(user.id);
    if (!isActive) {
      throw new ForbiddenException("Se requiere membresía activa para acceder a esta función");
    }
    return true;
  }
}
