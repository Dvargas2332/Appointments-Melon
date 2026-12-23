import { BadRequestException, Injectable, UnauthorizedException } from "@nestjs/common";
import { compare, hash } from "bcryptjs";
import { createRemoteJWKSet, jwtVerify, JWTPayload } from "jose";
import jwt, { SignOptions } from "jsonwebtoken";
import { createHash, randomUUID } from "node:crypto";
import { UserBusiness, UserClient, UserRole } from "@prisma/client";
import { AuthPayload } from "../types/auth-user";
import { PrismaService } from "./prisma.service";

const REFRESH_TOKEN_EXPIRY_SECONDS = 30 * 24 * 60 * 60;
const ACCESS_TOKEN_EXPIRY_DEFAULT = "15m";

type LoginInput = { email: string; password: string; kind?: "client" | "business" };
type ProviderKey = "kazehana" | "google" | "apple" | "line" | "x" | "facebook";
type SessionIdentity = Omit<AuthPayload, "sessionId">;

type OAuthExchangeInput = {
  accessToken?: string;
  idToken?: string;
  provider?: ProviderKey;
  kind?: "client" | "business";
  email?: string;
  name?: string;
  acceptedTerms?: boolean;
};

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
    const email = input.email.trim().toLowerCase();
    try {
      if (input.kind) {
        const resolved = await this.findUserByEmail(email, input.kind);
        if (!resolved || !(await compare(input.password, resolved.user.password))) {
          throw new UnauthorizedException("Credenciales invalidas");
        }
        return this.sessionForResolvedUser(resolved);
      }

      const [clientUser, businessUser] = await Promise.all([
        this.prisma.userClient.findUnique({ where: { email } }),
        this.prisma.userBusiness.findUnique({ where: { email } }),
      ]);
      const clientOk = clientUser ? await compare(input.password, clientUser.password) : false;
      const businessOk = businessUser ? await compare(input.password, businessUser.password) : false;

      if (clientOk && !businessOk && clientUser) {
        return this.sessionForResolvedUser({ kind: "client", user: clientUser });
      }
      if (businessOk && !clientOk && businessUser) {
        return this.sessionForResolvedUser({ kind: "business", user: businessUser });
      }
      if (clientOk && businessOk) {
        throw new UnauthorizedException("Cuenta ambigua: indica si quieres entrar como cliente o empresa.");
      }
      throw new UnauthorizedException("Credenciales invalidas");
    } catch (err) {
      if (err instanceof UnauthorizedException || err instanceof BadRequestException) throw err;
      throw new UnauthorizedException("No se pudo iniciar sesion");
    }
  }

  async exchangeOAuth(input: OAuthExchangeInput) {
    const rawToken = input.idToken || input.accessToken;
    if (!rawToken) throw new BadRequestException("Debes enviar idToken o accessToken");

    const providerKey = input.provider || "kazehana";
    let email: string | undefined;
    let name: string | undefined;
    if (providerKey === "facebook") {
      const profile = await this.verifyFacebookProfile(rawToken);
      email = profile.email;
      name = profile.name;
    } else {
      const claims = await this.verifyOAuthToken(rawToken, providerKey);
      email = this.requireVerifiedEmail(claims);
      name = this.resolveStringClaim(claims.name);
    }
    if (!email) throw new UnauthorizedException("El proveedor OAuth no devolvio un email utilizable");

    const resolved = await this.findOrProvisionOAuthUser({
      email,
      name,
      requestedKind: input.kind,
      acceptedTerms: input.acceptedTerms,
    });
    return this.sessionForResolvedUser(resolved);
  }

  async exchangeOAuthCode(input: {
    provider: ProviderKey;
    code: string;
    redirectUri: string;
    codeVerifier?: string;
    kind?: "client" | "business";
    acceptedTerms?: boolean;
  }) {
    if (input.provider !== "google") {
      throw new BadRequestException("El intercambio de código en el servidor está disponible solo para Google");
    }
    const clientId = this.getRequiredEnv("OAUTH_GOOGLE_CLIENT_ID");
    const clientSecret = this.getRequiredEnv("OAUTH_GOOGLE_CLIENT_SECRET");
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
      signal: AbortSignal.timeout(10_000),
    });
    const tokenData = (await tokenRes.json()) as {
      id_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenRes.ok || !tokenData.id_token) {
      throw new UnauthorizedException(tokenData.error_description || tokenData.error || "Google no devolvió un id_token");
    }
    const claims = await this.verifyOAuthToken(tokenData.id_token, "google");
    const resolved = await this.findOrProvisionOAuthUser({
      email: this.requireVerifiedEmail(claims),
      name: this.resolveStringClaim(claims.name),
      requestedKind: input.kind,
      acceptedTerms: input.acceptedTerms,
    });
    return this.sessionForResolvedUser(resolved);
  }

  private sessionForResolvedUser(resolved: ResolvedUser) {
    return this.issueSession({
      id: resolved.user.id,
      email: resolved.user.email,
      kind: resolved.kind,
      role: resolved.kind === "business" ? resolved.user.role : null,
      tokenVersion: resolved.user.tokenVersion,
    });
  }

  async forgotPassword(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    await Promise.all([
      this.prisma.userClient.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
      this.prisma.userBusiness.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
    ]);
    return { ok: true, message: "Si el correo existe, se enviaran instrucciones de recuperacion." };
  }

  verify(token: string): AuthPayload {
    try {
      const decoded = jwt.verify(token, this.getSecret(), {
        algorithms: ["HS256"],
      }) as AuthPayload & { type?: string };
      if (
        decoded.type !== "access" ||
        !decoded.sessionId ||
        !Number.isInteger(decoded.tokenVersion) ||
        (decoded.kind !== "client" && decoded.kind !== "business")
      ) {
        throw new Error("Invalid access token");
      }
      return {
        id: decoded.id,
        email: decoded.email,
        kind: decoded.kind,
        role: decoded.role,
        tokenVersion: decoded.tokenVersion,
        sessionId: decoded.sessionId,
      };
    } catch {
      throw new UnauthorizedException("Token invalido");
    }
  }

  async validateAccessToken(token: string): Promise<AuthPayload> {
    const payload = this.verify(token);
    const [session, resolved] = await Promise.all([
      this.prisma.authSession.findUnique({ where: { id: payload.sessionId } }),
      this.findUserById(payload.id, payload.kind),
    ]);
    if (
      !session ||
      !resolved ||
      session.userId !== payload.id ||
      session.kind !== payload.kind ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now() ||
      resolved.user.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException("Sesion revocada o expirada");
    }
    return payload;
  }

  async refreshAccessToken(refreshToken: string) {
    const payload = this.verifyRefreshToken(refreshToken);
    const oldHash = this.hashRefreshToken(refreshToken);
    const session = await this.prisma.authSession.findUnique({ where: { id: payload.sessionId } });
    if (!session || session.userId !== payload.id || session.kind !== payload.kind) {
      throw new UnauthorizedException("Refresh token inválido o expirado");
    }
    if (session.revokedAt || session.expiresAt.getTime() <= Date.now() || session.tokenHash !== oldHash) {
      if (!session.revokedAt && session.tokenHash !== oldHash) {
        await this.revokeAllSessions(payload.id, payload.kind);
      }
      throw new UnauthorizedException("Refresh token reutilizado, revocado o expirado");
    }

    const resolved = await this.findUserById(payload.id, payload.kind);
    if (!resolved || resolved.user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException("Sesion invalida");
    }
    const identity: SessionIdentity = {
      id: resolved.user.id,
      email: resolved.user.email,
      kind: resolved.kind,
      role: resolved.kind === "business" ? resolved.user.role : null,
      tokenVersion: resolved.user.tokenVersion,
    };
    const nextRefresh = this.signRefreshToken(identity, session.id);
    const rotated = await this.prisma.authSession.updateMany({
      where: { id: session.id, tokenHash: oldHash, revokedAt: null },
      data: {
        tokenHash: this.hashRefreshToken(nextRefresh),
        expiresAt: this.refreshExpiry(),
      },
    });
    if (rotated.count !== 1) {
      await this.revokeAllSessions(payload.id, payload.kind);
      throw new UnauthorizedException("Conflicto de rotacion; sesiones revocadas");
    }
    return this.tokenResponse(identity, session.id, nextRefresh);
  }

  async logout(payload: AuthPayload) {
    await this.prisma.authSession.updateMany({
      where: { id: payload.sessionId, userId: payload.id, kind: payload.kind, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeOtherSessions(payload: AuthPayload) {
    await this.prisma.authSession.updateMany({
      where: {
        userId: payload.id,
        kind: payload.kind,
        id: { not: payload.sessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllSessions(userId: string, kind: "client" | "business") {
    const data = { tokenVersion: { increment: 1 } };
    if (kind === "client") {
      await this.prisma.userClient.update({ where: { id: userId }, data });
    } else {
      await this.prisma.userBusiness.update({ where: { id: userId }, data });
    }
    await this.prisma.authSession.updateMany({
      where: { userId, kind, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueSession(identity: SessionIdentity) {
    const sessionId = randomUUID();
    const refreshToken = this.signRefreshToken(identity, sessionId);
    await this.prisma.authSession.create({
      data: {
        id: sessionId,
        userId: identity.id,
        kind: identity.kind,
        tokenHash: this.hashRefreshToken(refreshToken),
        expiresAt: this.refreshExpiry(),
      },
    });
    return this.tokenResponse(identity, sessionId, refreshToken);
  }

  private tokenResponse(identity: SessionIdentity, sessionId: string, refreshToken: string) {
    return {
      token: this.signAccessToken(identity, sessionId),
      refreshToken,
      user: {
        id: identity.id,
        email: identity.email,
        kind: identity.kind,
        role: identity.role ?? null,
      },
    };
  }

  private signAccessToken(identity: SessionIdentity, sessionId: string) {
    const options: SignOptions = {
      algorithm: "HS256",
      expiresIn: this.getJwtExpiresIn() as SignOptions["expiresIn"],
    };
    return jwt.sign({ ...identity, sessionId, type: "access" }, this.getSecret(), options);
  }

  private signRefreshToken(identity: SessionIdentity, sessionId: string) {
    const options: SignOptions = {
      algorithm: "HS256",
      expiresIn: REFRESH_TOKEN_EXPIRY_SECONDS,
      jwtid: sessionId,
    };
    return jwt.sign({ ...identity, sessionId, type: "refresh" }, this.getSecret(), options);
  }

  private verifyRefreshToken(token: string): AuthPayload {
    try {
      const decoded = jwt.verify(token, this.getSecret(), {
        algorithms: ["HS256"],
      }) as AuthPayload & { type?: string };
      if (decoded.type !== "refresh" || !decoded.sessionId || !Number.isInteger(decoded.tokenVersion)) {
        throw new Error("Invalid refresh token");
      }
      return decoded;
    } catch {
      throw new UnauthorizedException("Refresh token inválido o expirado");
    }
  }

  private hashRefreshToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }

  private refreshExpiry() {
    return new Date(Date.now() + REFRESH_TOKEN_EXPIRY_SECONDS * 1000);
  }

  private async findUserByEmail(email: string, kind: "client" | "business"): Promise<ResolvedUser | null> {
    if (kind === "client") {
      const user = await this.prisma.userClient.findUnique({ where: { email } });
      return user ? { kind, user } : null;
    }
    const user = await this.prisma.userBusiness.findUnique({ where: { email } });
    return user ? { kind, user } : null;
  }

  private async findUserById(id: string, kind: "client" | "business"): Promise<ResolvedUser | null> {
    if (kind === "client") {
      const user = await this.prisma.userClient.findUnique({ where: { id } });
      return user ? { kind, user } : null;
    }
    const user = await this.prisma.userBusiness.findUnique({ where: { id } });
    return user ? { kind, user } : null;
  }

  private async findOrProvisionOAuthUser(input: {
    email: string;
    name?: string;
    requestedKind?: "client" | "business";
    acceptedTerms?: boolean;
  }): Promise<ResolvedUser> {
    const email = input.email.trim().toLowerCase();
    const [clientUser, businessUser] = await Promise.all([
      this.prisma.userClient.findUnique({ where: { email } }),
      this.prisma.userBusiness.findUnique({ where: { email } }),
    ]);
    if (clientUser && businessUser && !input.requestedKind) {
      throw new UnauthorizedException("Cuenta ambigua: debes indicar kind.");
    }
    const kind = input.requestedKind || (businessUser && !clientUser ? "business" : "client");
    if ((kind === "client" && businessUser && !clientUser) || (kind === "business" && clientUser && !businessUser)) {
      throw new UnauthorizedException(`Ese correo ya pertenece a una cuenta de ${kind === "client" ? "empresa" : "cliente"}`);
    }
    const existing = kind === "client" ? clientUser : businessUser;
    if (existing && !existing.termsAcceptedAt) {
      if (!input.acceptedTerms) throw new UnauthorizedException("Debes aceptar los términos y la política de privacidad");
      const data = { termsAcceptedAt: new Date() };
      if (kind === "client") {
        return { kind, user: await this.prisma.userClient.update({ where: { id: existing.id }, data }) };
      }
      return { kind, user: await this.prisma.userBusiness.update({ where: { id: existing.id }, data }) };
    }
    if (existing) return { kind, user: existing } as ResolvedUser;
    if (!input.acceptedTerms) throw new BadRequestException("Debes aceptar los términos para crear una cuenta");

    const data = {
      email,
      name: input.name || null,
      password: await this.generateOauthPassword(),
      termsAcceptedAt: new Date(),
    };
    if (kind === "client") return { kind, user: await this.prisma.userClient.create({ data }) };
    return {
      kind,
      user: await this.prisma.userBusiness.create({
        data: { ...data, role: UserRole.BUSINESS_OWNER },
      }),
    };
  }

  private async verifyOAuthToken(token: string, providerKey: ProviderKey) {
    const provider = this.getOAuthProviderConfig(providerKey);
    if (!provider.issuer) throw new BadRequestException(`Falta issuer OAuth para ${providerKey}`);
    const jwksUri = provider.jwksUri || `${provider.issuer.replace(/\/+$/, "")}/.well-known/jwks.json`;
    const jwks = createRemoteJWKSet(new URL(jwksUri));
    const { payload } = await jwtVerify(token, jwks, {
      issuer: provider.issuer,
      audience: provider.audiences.length === 1 ? provider.audiences[0] : provider.audiences,
    });
    return payload;
  }

  private async verifyFacebookProfile(token: string) {
    const appId = this.getRequiredEnv("OAUTH_FACEBOOK_CLIENT_ID");
    const appSecret = this.getRequiredEnv("OAUTH_FACEBOOK_CLIENT_SECRET");
    const appToken = `${appId}|${appSecret}`;
    const debugRes = await fetch(
      `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appToken)}`,
      { signal: AbortSignal.timeout(10_000) },
    );
    const debug = (await debugRes.json()) as { data?: { is_valid?: boolean; app_id?: string } };
    if (!debugRes.ok || !debug.data?.is_valid || String(debug.data.app_id) !== String(appId)) {
      throw new UnauthorizedException("Token de Facebook invalido");
    }
    const meRes = await fetch(
      `https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(10_000) },
    );
    if (!meRes.ok) throw new UnauthorizedException("No se pudo leer el perfil de Facebook");
    const profile = (await meRes.json()) as { email?: string; name?: string };
    return { email: profile.email?.trim().toLowerCase(), name: profile.name?.trim() };
  }

  private async generateOauthPassword() {
    return hash(`oauth:${randomUUID()}`, 12);
  }

  private getSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new BadRequestException("Falta JWT_SECRET en las variables de entorno");
    if (process.env.NODE_ENV === "production" && secret.length < 32) {
      throw new BadRequestException("JWT_SECRET debe tener al menos 32 caracteres en produccion");
    }
    return secret;
  }

  private getJwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN || ACCESS_TOKEN_EXPIRY_DEFAULT;
  }

  private getRequiredEnv(key: string) {
    const value = process.env[key];
    if (!value) throw new BadRequestException(`Falta ${key} en las variables de entorno`);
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
        jwksUri: process.env.OAUTH_GOOGLE_JWKS_URI || "https://www.googleapis.com/oauth2/v3/certs",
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
        audienceRaw: process.env.OAUTH_FACEBOOK_ALLOWED_AUDIENCES || process.env.OAUTH_FACEBOOK_AUDIENCE || process.env.OAUTH_FACEBOOK_CLIENT_ID,
      },
    };
    const cfg = map[providerKey];
    return { key: providerKey, issuer: cfg.issuer, jwksUri: cfg.jwksUri, audiences: this.parseAudiences(cfg.audienceRaw, providerKey) };
  }

  private parseAudiences(raw: string | undefined, providerKey: ProviderKey) {
    if (!raw) throw new BadRequestException(`Falta audiencia OAuth para ${providerKey}`);
    return raw.split(",").map((value) => value.trim()).filter(Boolean);
  }

  private requireVerifiedEmail(claims: JWTPayload) {
    const email = this.resolveStringClaim(claims.email);
    const verified = claims.email_verified;
    if (!email || (verified !== true && verified !== "true")) {
      throw new UnauthorizedException("El proveedor OAuth no devolvio un email verificado");
    }
    return email.trim().toLowerCase();
  }

  private resolveStringClaim(value: JWTPayload[keyof JWTPayload]) {
    return typeof value === "string" && value.trim().length ? value.trim() : undefined;
  }
}
