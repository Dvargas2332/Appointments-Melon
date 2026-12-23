// jose is ESM-only; mock it so ts-jest can load the module.
jest.mock("jose", () => ({ createRemoteJWKSet: jest.fn(), jwtVerify: jest.fn() }));

import * as bcryptjs from "bcryptjs";
import { AccountSecurityService } from "./account-security.service";
import { AuthService } from "./auth.service";
import { PrismaService } from "./prisma.service";
import { AuthPayload } from "../types/auth-user";

const actor: AuthPayload = {
  id: "client-1", email: "old@melon.com", kind: "client",
  role: null, tokenVersion: 0, sessionId: "session-1",
};

const makePrisma = () => ({
  userClient: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
  userBusiness: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
  appointment: { findMany: jest.fn().mockResolvedValue([{ id: "apt-1" }]), deleteMany: jest.fn() },
  activity: { deleteMany: jest.fn() },
  notification: { deleteMany: jest.fn() },
  authSession: { deleteMany: jest.fn() },
  deletionFeedback: { create: jest.fn() },
  $transaction: jest.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
}) as unknown as PrismaService;

const makeAuth = () => ({ revokeOtherSessions: jest.fn() }) as unknown as AuthService;
const existingUser = async () => ({
  id: actor.id,
  email: "old@melon.com",
  password: await bcryptjs.hash("Current123!", 10),
});

describe("AccountSecurityService.updateProfile", () => {
  it("does not require reauthentication when the submitted email is unchanged", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(await existingUser());
    (prisma.userClient.update as jest.Mock).mockResolvedValue({ id: actor.id, email: actor.email });
    const auth = makeAuth();
    await new AccountSecurityService(prisma, auth).updateProfile(actor, { name: "New name", email: actor.email });
    expect(prisma.userClient.update).toHaveBeenCalled();
    expect(auth.revokeOtherSessions).not.toHaveBeenCalled();
  });

  it("requires the current password for an email change", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(await existingUser());
    const service = new AccountSecurityService(prisma, makeAuth());
    await expect(service.updateProfile(actor, { email: "new@melon.com" })).rejects.toThrow("Contraseña actual requerida");
    expect(prisma.userClient.update).not.toHaveBeenCalled();
  });

  it("normalizes a new email and revokes other sessions after verification", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(await existingUser());
    (prisma.userClient.update as jest.Mock).mockResolvedValue({ id: actor.id, email: "new@melon.com" });
    const auth = makeAuth();
    await new AccountSecurityService(prisma, auth).updateProfile(actor, {
      email: " NEW@MELON.COM ", currentPassword: "Current123!",
    });
    expect(prisma.userClient.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: "new@melon.com" }),
    }));
    expect(auth.revokeOtherSessions).toHaveBeenCalledWith(actor);
  });

  it("hashes a new password and revokes other sessions", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(await existingUser());
    (prisma.userClient.update as jest.Mock).mockResolvedValue({ id: actor.id, email: actor.email });
    const auth = makeAuth();
    await new AccountSecurityService(prisma, auth).updateProfile(actor, {
      currentPassword: "Current123!", newPassword: "NewPassword123!",
    });
    const data = (prisma.userClient.update as jest.Mock).mock.calls[0][0].data;
    expect(data.password).not.toBe("NewPassword123!");
    expect(await bcryptjs.compare("NewPassword123!", data.password)).toBe(true);
    expect(auth.revokeOtherSessions).toHaveBeenCalled();
  });
});

describe("AccountSecurityService.deleteAccount", () => {
  it("erases residuals and stores only anonymous feedback", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue(await existingUser());
    await new AccountSecurityService(prisma, makeAuth()).deleteAccount(actor, "Current123!", {
      reason: "privacy", comment: "No necesito la app",
    });
    expect(prisma.deletionFeedback.create).toHaveBeenCalledWith({
      data: {
        userId: null, email: null, kind: "client", reason: "privacy", comment: "No necesito la app",
      },
    });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ userId: actor.id, kind: "client" }, { relatedId: { in: ["apt-1"] } }] },
    });
    expect(prisma.authSession.deleteMany).toHaveBeenCalledWith({ where: { userId: actor.id, kind: "client" } });
    expect(prisma.activity.deleteMany).toHaveBeenCalled();
    expect(prisma.appointment.deleteMany).toHaveBeenCalled();
    expect(prisma.userClient.delete).toHaveBeenCalled();
  });
});
