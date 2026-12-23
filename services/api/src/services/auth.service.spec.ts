// jose is ESM-only; mock it so ts-jest can load the module.
jest.mock("jose", () => ({ createRemoteJWKSet: jest.fn(), jwtVerify: jest.fn() }));

import { UnauthorizedException } from "@nestjs/common";
import { jwtVerify } from "jose";
import * as bcryptjs from "bcryptjs";
import { AuthService } from "./auth.service";
import { PrismaService } from "./prisma.service";

const makePrisma = (): PrismaService =>
  ({
    userClient: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    userBusiness: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    authSession: {
      create: jest.fn(({ data }: { data: unknown }) => Promise.resolve(data)),
      findUnique: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  }) as unknown as PrismaService;

const client = async (password = "Password123!") => ({
  id: "client-1",
  email: "person@melon.com",
  name: "Person",
  password: await bcryptjs.hash(password, 10),
  tokenVersion: 0,
  termsAcceptedAt: new Date(),
});

beforeAll(() => {
  process.env.JWT_SECRET = "test_secret_for_jest_with_enough_entropy";
  process.env.JWT_EXPIRES_IN = "15m";
  process.env.OAUTH_GOOGLE_CLIENT_ID = "test-google-client-id";
  process.env.OAUTH_GOOGLE_ALLOWED_AUDIENCES = "test-google-client-id";
});

beforeEach(() => jest.clearAllMocks());

const mockOAuthClaims = (payload: Record<string, unknown>) => {
  (jwtVerify as jest.Mock).mockResolvedValue({ payload });
};

describe("AuthService login and token types", () => {
  it("creates a persisted session and separate access/refresh tokens", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(await client());
    const result = await new AuthService(prisma).login({
      email: " PERSON@MELON.COM ", password: "Password123!", kind: "client",
    });
    expect(result.user).toEqual({ id: "client-1", email: "person@melon.com", kind: "client", role: null });
    expect(prisma.userClient.findUnique).toHaveBeenCalledWith({ where: { email: "person@melon.com" } });
    expect(prisma.authSession.create).toHaveBeenCalledTimes(1);
    expect(result.token).not.toBe(result.refreshToken);
    expect(() => new AuthService(prisma).verify(result.refreshToken)).toThrow(UnauthorizedException);
    expect(new AuthService(prisma).verify(result.token).sessionId).toBeDefined();
  });

  it("rejects invalid credentials", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(await client());
    await expect(
      new AuthService(prisma).login({ email: "person@melon.com", password: "wrong", kind: "client" }),
    ).rejects.toThrow(UnauthorizedException);
  });
});

describe("AuthService OAuth identity and consent", () => {
  it("rejects a provider token without email even if the request supplies one", async () => {
    mockOAuthClaims({ sub: "provider-user", email_verified: true });
    const prisma = makePrisma();
    await expect(new AuthService(prisma).exchangeOAuth({
      provider: "google", idToken: "provider-token", kind: "client", email: "victim@melon.com",
    })).rejects.toThrow(UnauthorizedException);
    expect(prisma.userClient.findUnique).not.toHaveBeenCalled();
  });

  it("rejects an unverified provider email", async () => {
    mockOAuthClaims({ sub: "provider-user", email: "person@melon.com", email_verified: false });
    await expect(new AuthService(makePrisma()).exchangeOAuth({
      provider: "google", idToken: "provider-token", kind: "client",
    })).rejects.toThrow(UnauthorizedException);
  });

  it("uses only the verified provider identity", async () => {
    mockOAuthClaims({ sub: "provider-user", email: "verified@melon.com", email_verified: true, name: "Verified User" });
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue({ ...(await client()), email: "verified@melon.com" });
    (prisma.userBusiness.findUnique as jest.Mock).mockResolvedValue(null);
    const result = await new AuthService(prisma).exchangeOAuth({
      provider: "google", idToken: "provider-token", kind: "client", email: "attacker@melon.com", name: "Attacker",
    });
    expect(result.user.email).toBe("verified@melon.com");
    expect(prisma.userClient.findUnique).toHaveBeenCalledWith({ where: { email: "verified@melon.com" } });
  });

  it("requires explicit consent before provisioning a new OAuth account", async () => {
    mockOAuthClaims({ sub: "provider-user", email: "new@melon.com", email_verified: true });
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.userBusiness.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(new AuthService(prisma).exchangeOAuth({
      provider: "google", idToken: "provider-token", kind: "client",
    })).rejects.toThrow("Debes aceptar");
    expect(prisma.userClient.create).not.toHaveBeenCalled();
  });
});

describe("AuthService session validation, rotation and revocation", () => {
  const setupSession = async () => {
    const prisma = makePrisma();
    const user = await client();
    let session: {
      id: string; userId: string; kind: string; tokenHash: string; expiresAt: Date; revokedAt: Date | null;
    } | null = null;
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(user);
    (prisma.authSession.create as jest.Mock).mockImplementation(({ data }) => {
      session = { ...data, revokedAt: null };
      return Promise.resolve(session);
    });
    (prisma.authSession.findUnique as jest.Mock).mockImplementation(() => Promise.resolve(session));
    (prisma.authSession.updateMany as jest.Mock).mockImplementation(({ data }) => {
      if (session) session = { ...session, ...data };
      return Promise.resolve({ count: 1 });
    });
    const service = new AuthService(prisma);
    const initial = await service.login({ email: user.email, password: "Password123!", kind: "client" });
    return { prisma, service, initial, getSession: () => session };
  };

  it("validates an active persisted session", async () => {
    const { service, initial } = await setupSession();
    const payload = await service.validateAccessToken(initial.token);
    expect(payload.id).toBe("client-1");
    expect(payload.tokenVersion).toBe(0);
  });

  it("rejects an access token after logout", async () => {
    const { prisma, service, initial } = await setupSession();
    await service.logout(service.verify(initial.token));
    expect(prisma.authSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { revokedAt: expect.any(Date) } }));
    await expect(service.validateAccessToken(initial.token)).rejects.toThrow(UnauthorizedException);
  });

  it("rotates the refresh token and persists only its new hash", async () => {
    const { prisma, service, initial, getSession } = await setupSession();
    const oldHash = getSession()!.tokenHash;
    const refreshed = await service.refreshAccessToken(initial.refreshToken);
    expect(refreshed.refreshToken).not.toBe(initial.refreshToken);
    expect(getSession()!.tokenHash).not.toBe(oldHash);
    expect(getSession()!.tokenHash).not.toBe(refreshed.refreshToken);
    expect(prisma.authSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tokenHash: oldHash }),
    }));
  });

  it("detects refresh-token reuse and revokes all account sessions", async () => {
    const { prisma, service, initial } = await setupSession();
    await service.refreshAccessToken(initial.refreshToken);
    await expect(service.refreshAccessToken(initial.refreshToken)).rejects.toThrow(UnauthorizedException);
    expect(prisma.userClient.update).toHaveBeenCalledWith({
      where: { id: "client-1" }, data: { tokenVersion: { increment: 1 } },
    });
    expect(prisma.authSession.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { userId: "client-1", kind: "client", revokedAt: null }, data: { revokedAt: expect.any(Date) },
    }));
  });

  it("rejects an access token used as a refresh token", async () => {
    const { service, initial } = await setupSession();
    await expect(service.refreshAccessToken(initial.token)).rejects.toThrow(UnauthorizedException);
  });
});

describe("AuthService forgotPassword", () => {
  it("does not reveal whether an email exists", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.userBusiness.findUnique as jest.Mock).mockResolvedValue(null);
    const result = await new AuthService(prisma).forgotPassword("noone@melon.com");
    expect(result).toEqual({ ok: true, message: "Si el correo existe, se enviaran instrucciones de recuperacion." });
  });
});
