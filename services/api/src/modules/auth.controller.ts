import { Body, Controller, Post, BadRequestException, Req, UseGuards } from "@nestjs/common";
import { z, ZodError } from "zod";
import { AuthService } from "../services/auth.service";
import { AuthGuard, RequestWithUser } from "./auth.guard";

const emailSchema = z.string().trim().toLowerCase().email().max(254);
const passwordSchema = z.string().min(4).max(128);
const tokenSchema = z.string().min(1).max(4096);

const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  kind: z.enum(["client", "business"]).optional(),
}).strict();

const oauthExchangeSchema = z.object({
  accessToken: tokenSchema.optional(),
  idToken: tokenSchema.optional(),
  provider: z.enum(["kazehana", "google", "apple", "line", "x", "facebook"]).optional(),
  kind: z.enum(["client", "business"]).optional(),
  email: emailSchema.optional(),
  name: z.string().trim().min(1).max(120).optional(),
  acceptedTerms: z.boolean().optional(),
}).strict();

const oauthCodeSchema = z.object({
  provider: z.enum(["google", "apple", "x", "facebook"]),
  code: z.string().min(1).max(4096),
  redirectUri: z.string().url().max(2048),
  codeVerifier: z.string().min(43).max(128).optional(),
  kind: z.enum(["client", "business"]).optional(),
  acceptedTerms: z.boolean().optional(),
}).strict();

const forgotPasswordSchema = z.object({ email: emailSchema }).strict();
const refreshSchema = z.object({ refreshToken: tokenSchema }).strict();

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("login")
  login(@Body() body: unknown) {
    try {
      return this.auth.login(loginSchema.parse(body));
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }

  @Post("oauth/exchange")
  exchange(@Body() body: unknown) {
    try {
      return this.auth.exchangeOAuth(oauthExchangeSchema.parse(body));
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }

  @Post("oauth/code")
  exchangeCode(@Body() body: unknown) {
    try {
      return this.auth.exchangeOAuthCode(oauthCodeSchema.parse(body));
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }

  @Post("refresh")
  refresh(@Body() body: unknown) {
    try {
      const input = refreshSchema.parse(body);
      return this.auth.refreshAccessToken(input.refreshToken);
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }

  @UseGuards(AuthGuard)
  @Post("logout")
  async logout(@Req() req: RequestWithUser) {
    await this.auth.logout(req.user);
    return { ok: true };
  }

  @Post("forgot-password")
  forgotPassword(@Body() body: unknown) {
    try {
      const input = forgotPasswordSchema.parse(body);
      return this.auth.forgotPassword(input.email);
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }
}
