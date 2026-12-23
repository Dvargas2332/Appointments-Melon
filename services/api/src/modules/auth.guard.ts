import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { AuthService } from "../services/auth.service";
import { AuthPayload } from "../types/auth-user";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const authHeader: string | undefined = req.headers.authorization || req.headers.Authorization;
    if (!authHeader || typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedException("Falta token Bearer");
    }
    const token = authHeader.slice(7).trim();
    if (!token || token.length > 4096) throw new UnauthorizedException("Token invalido");
    (req as { user?: AuthPayload }).user = await this.auth.validateAccessToken(token);
    return true;
  }
}

export type RequestWithUser = {
  user: AuthPayload;
};
