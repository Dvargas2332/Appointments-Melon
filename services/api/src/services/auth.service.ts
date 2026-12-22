import { BadRequestException, Injectable, UnauthorizedException } from "@nestjs/common";
import { compare, hash } from "bcryptjs";
import { createRemoteJWKSet, jwtVerify, JWTPayload } from "jose";
import jwt, { SignOptions } from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { UserBusiness, UserClient, UserRole } from "@prisma/client";
import { AuthPayload } from "../types/auth-user";
import { PrismaService } from "./prisma.service";

const REFRESH_TOKEN_EXPIRY = "30d";
const ACCESS_TOKEN_EXPIRY_DEFAULT = "7d";

type LoginInput = { email: string; password: string; kind?: "client" | "business" };

type OAuthExchangeInput = {
  accessToken?: string;
  idToken?: string;
  provider?: ProviderKey;
  kind?: "client" | "business";
  // Kept for request compatibility, but never used to establish identity.
  email?: string;
  name?: string;
  acceptedTerms?: boolean;
};

type ProviderKey = "kazehana" | "google" | "apple" | "line" | "x" | "facebook";

type OAuthProviderRuntimeConfig = {
  key: ProviderKey;
  issuer?: string;
  jwksUri?: string;
  audiences: string[];
};

type ResolvedUser =
  | { kind: "client"; user: UserClient }
  | { kind: "business"; user: UserBusiness };

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(input: LoginInput) {
    try {
      if (input.kind) {
        if (input.kind === "client") {
          const user = await this.prisma.userClient.findUnique({ where: { email: input.email } });
          if (!user) throw new UnauthorizedException("Credenciales invalidas");
          const ok = await compare(input.password, user.password);
          if (!ok) throw new UnauthorizedException("Credenciales invalidas");
          return this.issueSession({ id: user.id, email: user.email, kind: "client" });
        }

        const user = await this.prisma.userBusiness.findUnique({ where: { email: input.email } });
        if (!user) throw new UnauthorizedException("Credenciales invalidas");
        const ok = await compare(input.password, user.password);
        if (!ok) throw new UnauthorizedException("Credenciales invalidas");
        return this.issueSession({ id: user.id, email: user.email, kind: "business", role: user.role });
      }

      const [clientUser, businessUser] = await Promise.all([
        this.prisma.userClient.findUnique({ where: { email: input.email } }),
        this.prisma.userBusiness.findUnique({ where: { email: input.email } }),
      ]);

      const clientOk = clientUser ? await compare(input.password, clientUser.password) : false;
      const businessOk = businessUser ? await compare(input.password, businessUser.password) : false;

      if (clientOk && !businessOk) {
        return this.issueSession({ id: clientUser!.id, email: clientUser!.email, kind: "client" });
      }
      if (businessOk && !clientOk) {
        return this.issueSession({
          id: businessUser!.id,
          email: businessUser!.email,
          kind: "business",
          role: businessUser!.role,
        });
      }
      if (clientOk && businessOk) {
        throw new UnauthorizedException("Cuenta ambigua: existe como cliente y como empresa. Contacta soporte.");
      }

      throw new UnauthorizedException("Credenciales invalidas");
    } catch (err) {
      if (err instanceof UnauthorizedException || err instanceof BadRequestException) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : "No se pudo iniciar sesion";
      throw new UnauthorizedException(msg);
    }
  }

  async exchangeOAuth(input: OAuthExchangeInput) {
    const rawToken = input.idToken || input.accessToken;
    if (!rawToken) {
      throw new BadRequestException("Debes enviar idToken o accessToken");
    }

    const providerKey = input.provider || "kazehana";
    let email: string | undefined;
    let name: string | undefined;

    if (providerKey === "facebook") {
      // Facebook no expone JWKS: se valida el token contra Graph API.
      const profile = await this.verifyFacebookProfile(rawToken);
      email = profile.email;
      name = profile.name;
    } else {
      const claims = await this.verifyOAuthToken(rawToken, providerKey);
      email = this.requireVerifiedEmail(claims);
      name = this.resolveStringClaim(claims.name);
    }

    if (!email) {
      throw new UnauthorizedException("El proveedor OAuth no devolvio un email utilizable");
    }

    const resolved = await this.findOrProvisionOAuthUser({
      email,
      name,
      requestedKind: input.kind,
      acceptedTerms: input.acceptedTerms,
    });

    return this.sessionForResolvedUser(resolved);
  }

  /**
   * Canjea el código de autorización en el servidor. La web (y cualquier
   * cliente confidencial) necesita el client_secret, que nunca viaja a la app.
   */
  async exchangeOAuthCode(input: {
    provider: ProviderKey;
    code: string;
    redirectUri: string;
    codeVerifier?: string;
    kind?: "client" | "business";
    acceptedTerms?: boolean;
  }) {
    if (input.provider !== "google") {
      throw new BadRequestException(
        "El intercambio de código en el servidor está disponible solo para Google por ahora",
      );
    }

    const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID;
    const clientSecret = process.env.OAUTH_GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new BadRequestException("Falta configurar Google OAuth en el servidor");
    }

    const body = new URLSearchParams({
      code: input.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: input.redirectUri,
      grant_type: "authorization_code",
    });
    if (input.codeVerifier) body.set("code_verifier", input.codeVerifier);

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const tokenData = (await tokenRes.json()) as {
      id_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenRes.ok || !tokenData.id_token) {
      throw new UnauthorizedException(
        tokenData.error_description || tokenData.error || "Google no devolvió un id_token",
      );
    }

    const claims = await this.verifyOAuthToken(tokenData.id_token, "google");
    const email = this.requireVerifiedEmail(claims);
    const name = this.resolveStringClaim(claims.name);

    const resolved = await this.findOrProvisionOAuthUser({
      email,
      name,
      requestedKind: input.kind,
      acceptedTerms: input.acceptedTerms,
    });
    return this.sessionForResolvedUser(resolved);
  }

  private sessionForResolvedUser(resolved: ResolvedUser) {
    if (resolved.kind === "client") {
      return this.issueSession({ id: resolved.user.id, email: resolved.user.email, kind: "client" });
    }

    return this.issueSession({
      id: resolved.user.id,
      email: resolved.user.email,
      kind: "business",
      role: resolved.user.role,
    });
  }

  async forgotPassword(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    // Se consulta para no revelar por tiempo de respuesta si el correo existe.
    await Promise.all([
      this.prisma.userClient.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
      this.prisma.userBusiness.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
    ]);

    return {
      ok: true,
      message: "Si el correo existe, se enviaran instrucciones de recuperacion.",
    };
  }

  verify(token: string): AuthPayload {
    const secret = this.getSecret();
    try {
      const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] }) as AuthPayload & { type?: string };
      if (decoded.type !== "access") throw new Error("Not an access token");
      return { id: decoded.id, email: decoded.email, kind: decoded.kind, role: decoded.role };
    } catch {
      throw new UnauthorizedException("Token invalido");
    }
  }

  private async verifyOAuthToken(token: string, providerKey: ProviderKey) {
    const provider = this.getOAuthProviderConfig(providerKey);
    const issuer = provider.issuer;
    if (!issuer) {
      throw new BadRequestException(`Falta issuer OAuth para ${providerKey}`);
    }
    const audiences = provider.audiences;
    const jwksUri = provider.jwksUri || `${issuer.replace(/\/+$/, "")}/.well-known/jwks.json`;
    const jwks = createRemoteJWKSet(new URL(jwksUri));
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: audiences.length === 1 ? audiences[0] : audiences,
    });
    return payload;
  }

  /**
   * Facebook no ofrece un id_token verificable con JWKS: se comprueba el
   * access_token contra la Graph API y se lee el perfil autorizado.
   */
  private async verifyFacebookProfile(token: string) {
    const appId = process.env.OAUTH_FACEBOOK_CLIENT_ID;
    const appSecret = process.env.OAUTH_FACEBOOK_CLIENT_SECRET;
    if (!appId || !appSecret) {
      throw new BadRequestException("Falta configurar Facebook OAuth en el servidor");
    }

    const appToken = `${appId}|${appSecret}`;
    const debugRes = await fetch(
      `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appToken)}`,
    );
    const debug = (await debugRes.json()) as { data?: { is_valid?: boolean; app_id?: string } };
    if (!debugRes.ok || !debug.data?.is_valid || String(debug.data.app_id) !== String(appId)) {
      throw new UnauthorizedException("Token de Facebook invalido");
    }

    const meRes = await fetch(
      `https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(token)}`,
    );
    if (!meRes.ok) {
      throw new UnauthorizedException("No se pudo leer el perfil de Facebook");
    }
    const profile = (await meRes.json()) as { email?: string; name?: string };
    return {
      email: profile.email?.trim().toLowerCase(),
      name: profile.name?.trim(),
    };
  }

  private async findOrProvisionOAuthUser(input: {
    email: string;
    name?: string;
    requestedKind?: "client" | "business";
    acceptedTerms?: boolean;
  }): Promise<ResolvedUser> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const [clientUser, businessUser] = await Promise.all([
      this.prisma.userClient.findUnique({ where: { email: normalizedEmail } }),
      this.prisma.userBusiness.findUnique({ where: { email: normalizedEmail } }),
    ]);

    if (input.requestedKind === "client") {
      if (businessUser && !clientUser) {
        throw new UnauthorizedException("Ese correo ya pertenece a una cuenta de empresa");
      }
      if (clientUser) {
        if (input.acceptedTerms && !clientUser.termsAcceptedAt) {
          const updated = await this.prisma.userClient.update({
            where: { id: clientUser.id },
            data: { termsAcceptedAt: new Date() },
          });
          return { kind: "client", user: updated };
        }
        return { kind: "client", user: clientUser };
      }
      return {
        kind: "client",
        user: await this.prisma.userClient.create({
          data: {
            email: normalizedEmail,
            name: input.name || null,
            password: await this.generateOauthPassword(),
            termsAcceptedAt: input.acceptedTerms ? new Date() : null,
          },
        }),
      };
    }

    if (input.requestedKind === "business") {
      if (clientUser && !businessUser) {
        throw new UnauthorizedException("Ese correo ya pertenece a una cuenta de cliente");
      }
      if (businessUser) {
        if (input.acceptedTerms && !businessUser.termsAcceptedAt) {
          const updated = await this.prisma.userBusiness.update({
            where: { id: businessUser.id },
            data: { termsAcceptedAt: new Date() },
          });
          return { kind: "business", user: updated };
        }
        return { kind: "business", user: businessUser };
      }
      return {
        kind: "business",
        user: await this.prisma.userBusiness.create({
          data: {
            email: normalizedEmail,
            name: input.name || null,
            password: await this.generateOauthPassword(),
            role: UserRole.BUSINESS_OWNER,
            termsAcceptedAt: input.acceptedTerms ? new Date() : null,
          },
        }),
      };
    }

    if (clientUser && businessUser) {
      throw new UnauthorizedException("Cuenta ambigua: existe como cliente y como empresa. Debes indicar kind.");
    }
    if (clientUser) {
      if (input.acceptedTerms && !clientUser.termsAcceptedAt) {
        const updated = await this.prisma.userClient.update({
          where: { id: clientUser.id },
          data: { termsAcceptedAt: new Date() },
        });
        return { kind: "client", user: updated };
      }
      return { kind: "client", user: clientUser };
    }
    if (businessUser) {
      if (input.acceptedTerms && !businessUser.termsAcceptedAt) {
        const updated = await this.prisma.userBusiness.update({
          where: { id: businessUser.id },
          data: { termsAcceptedAt: new Date() },
        });
        return { kind: "business", user: updated };
      }
      return { kind: "business", user: businessUser };
    }

    return {
      kind: "client",
      user: await this.prisma.userClient.create({
        data: {
          email: normalizedEmail,
          name: input.name || null,
          password: await this.generateOauthPassword(),
          termsAcceptedAt: input.acceptedTerms ? new Date() : null,
        },
      }),
    };
  }

  async refreshAccessToken(refreshToken: string) {
    const secret = this.getSecret();
    let payload: AuthPayload;
    try {
      const decoded = jwt.verify(refreshToken, secret, { algorithms: ["HS256"] }) as AuthPayload & { type?: string };
      if (decoded.type !== "refresh") throw new Error("Not a refresh token");
      payload = { id: decoded.id, email: decoded.email, kind: decoded.kind, role: decoded.role };
    } catch {
      throw new UnauthorizedException("Refresh token inválido o expirado");
    }
    return this.issueSession(payload);
  }

  private issueSession(payload: AuthPayload) {
    const secret = this.getSecret();
    const accessOptions: SignOptions = {
      algorithm: "HS256",
      expiresIn: this.getJwtExpiresIn() as SignOptions["expiresIn"],
    };
    const refreshOptions: SignOptions = { algorithm: "HS256", expiresIn: REFRESH_TOKEN_EXPIRY as SignOptions["expiresIn"] };
    const accessPayload = { ...payload, type: "access" };
    const refreshPayload = { ...payload, type: "refresh" };
    return {
      token: jwt.sign(accessPayload, secret, accessOptions),
      refreshToken: jwt.sign(refreshPayload, secret, refreshOptions),
      user: payload,
    };
  }

  private async generateOauthPassword() {
    return hash(`oauth:${randomUUID()}`, 10);
  }

  private getSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new BadRequestException("Falta JWT_SECRET en las variables de entorno");
    }
    return secret;
  }

  private getJwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN || ACCESS_TOKEN_EXPIRY_DEFAULT;
  }

  private getRequiredEnv(key: string) {
    const value = process.env[key];
    if (!value) {
      throw new BadRequestException(`Falta ${key} en las variables de entorno`);
    }
    return value;
  }

  private getOAuthProviderConfig(providerKey: ProviderKey): OAuthProviderRuntimeConfig {
    const map: Record<ProviderKey, { issuer?: string; jwksUri?: string; audienceRaw?: string }> = {
      kazehana: {
        issuer: process.env.OAUTH_ISSUER,
        jwksUri: process.env.OAUTH_JWKS_URI,
        audienceRaw: process.env.OAUTH_ALLOWED_AUDIENCES || process.env.OAUTH_AUDIENCE || process.env.OAUTH_CLIENT_ID,
      },
      google: {
        issuer: process.env.OAUTH_GOOGLE_ISSUER || "https://accounts.google.com",
        jwksUri:
          process.env.OAUTH_GOOGLE_JWKS_URI || "https://www.googleapis.com/oauth2/v3/certs",
        audienceRaw: process.env.OAUTH_GOOGLE_ALLOWED_AUDIENCES || process.env.OAUTH_GOOGLE_AUDIENCE || process.env.OAUTH_GOOGLE_CLIENT_ID,
      },
      apple: {
        issuer: process.env.OAUTH_APPLE_ISSUER || "https://appleid.apple.com",
        jwksUri: process.env.OAUTH_APPLE_JWKS_URI || "https://appleid.apple.com/auth/keys",
        audienceRaw: process.env.OAUTH_APPLE_ALLOWED_AUDIENCES || process.env.OAUTH_APPLE_AUDIENCE || process.env.OAUTH_APPLE_CLIENT_ID,
      },
      line: {
        issuer: process.env.OAUTH_LINE_ISSUER || "https://access.line.me",
        jwksUri: process.env.OAUTH_LINE_JWKS_URI || "https://api.line.me/oauth2/v2.1/certs",
        audienceRaw: process.env.OAUTH_LINE_ALLOWED_AUDIENCES || process.env.OAUTH_LINE_AUDIENCE || process.env.OAUTH_LINE_CLIENT_ID,
      },
      x: {
        issuer: process.env.OAUTH_X_ISSUER,
        jwksUri: process.env.OAUTH_X_JWKS_URI,
        audienceRaw: process.env.OAUTH_X_ALLOWED_AUDIENCES || process.env.OAUTH_X_AUDIENCE || process.env.OAUTH_X_CLIENT_ID,
      },
      facebook: {
        issuer: process.env.OAUTH_FACEBOOK_ISSUER,
        jwksUri: process.env.OAUTH_FACEBOOK_JWKS_URI,
        audienceRaw:
          process.env.OAUTH_FACEBOOK_ALLOWED_AUDIENCES ||
          process.env.OAUTH_FACEBOOK_AUDIENCE ||
          process.env.OAUTH_FACEBOOK_CLIENT_ID,
      },
    };

    const cfg = map[providerKey];
    return {
      key: providerKey,
      issuer: cfg.issuer,
      jwksUri: cfg.jwksUri,
      audiences: this.parseAudiences(cfg.audienceRaw, providerKey),
    };
  }

  private parseAudiences(raw: string | undefined, providerKey: ProviderKey) {
    if (!raw) {
      throw new BadRequestException(`Falta audiencia OAuth para ${providerKey}`);
    }
    return raw
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
  }

  private requireVerifiedEmail(claims: JWTPayload) {
    const email = this.resolveStringClaim(claims.email);
    const verified = claims.email_verified;
    if (!email || (verified !== true && verified !== "true")) {
      throw new UnauthorizedException("El proveedor OAuth no devolvio un email verificado");
    }
    return email;
  }

  private resolveStringClaim(value: JWTPayload[keyof JWTPayload]) {
    return typeof value === "string" && value.trim().length ? value.trim() : undefined;
  }
}
