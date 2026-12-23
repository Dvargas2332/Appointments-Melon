import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { compare, hash } from "bcryptjs";
import { AuthPayload } from "../types/auth-user";
import { AuthService } from "./auth.service";
import { PrismaService } from "./prisma.service";

const PUBLIC_CLIENT_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  status: true,
  avatarUrl: true,
  visibility: true,
  notifyApp: true,
  notifyEmail: true,
  notifySms: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserClientSelect;

const PUBLIC_BUSINESS_USER_SELECT = {
  ...PUBLIC_CLIENT_SELECT,
  role: true,
} satisfies Prisma.UserBusinessSelect;

export type SecureProfileUpdate = {
  name?: string | null;
  phone?: string | null;
  status?: string | null;
  avatarUrl?: string | null;
  visibility?: boolean;
  notifyApp?: boolean;
  notifyEmail?: boolean;
  notifySms?: boolean;
  email?: string;
  currentPassword?: string;
  newPassword?: string;
};

@Injectable()
export class AccountSecurityService {
  private readonly logger = new Logger(AccountSecurityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async updateProfile(actor: AuthPayload, input: SecureProfileUpdate) {
    const email = input.email?.trim().toLowerCase();
    const sensitive = Boolean(email || input.newPassword);
    const existing = actor.kind === "client"
      ? await this.prisma.userClient.findUnique({ where: { id: actor.id } })
      : await this.prisma.userBusiness.findUnique({ where: { id: actor.id } });
    if (!existing) throw new NotFoundException("Usuario no encontrado");

    if (sensitive) {
      if (!input.currentPassword) throw new BadRequestException("Contraseña actual requerida");
      if (!(await compare(input.currentPassword, existing.password))) {
        throw new BadRequestException("Contraseña actual incorrecta");
      }
    }

    const common = {
      name: input.name === null ? null : input.name ?? undefined,
      phone: input.phone === null ? null : input.phone ?? undefined,
      status: input.status === null ? null : input.status ?? undefined,
      avatarUrl: input.avatarUrl === null ? null : input.avatarUrl ?? undefined,
      visibility: input.visibility ?? undefined,
      notifyApp: input.notifyApp ?? undefined,
      notifyEmail: input.notifyEmail ?? undefined,
      notifySms: input.notifySms ?? undefined,
      email: email ?? undefined,
      password: input.newPassword ? await hash(input.newPassword, 12) : undefined,
    };

    try {
      const updated = actor.kind === "client"
        ? await this.prisma.userClient.update({
            where: { id: actor.id },
            data: common,
            select: PUBLIC_CLIENT_SELECT,
          })
        : await this.prisma.userBusiness.update({
            where: { id: actor.id },
            data: common,
            select: PUBLIC_BUSINESS_USER_SELECT,
          });
      if (sensitive) await this.auth.revokeOtherSessions(actor);
      return { ...updated, kind: actor.kind };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new BadRequestException("Ya existe una cuenta con el mismo email o teléfono");
      }
      throw error;
    }
  }

  async deleteAccount(
    actor: AuthPayload,
    password: string,
    feedback: { reason: string; comment?: string },
  ) {
    const user = actor.kind === "client"
      ? await this.prisma.userClient.findUnique({ where: { id: actor.id } })
      : await this.prisma.userBusiness.findUnique({ where: { id: actor.id } });
    if (!user) throw new NotFoundException("Usuario no encontrado");
    if (!(await compare(password, user.password))) throw new BadRequestException("Contraseña incorrecta");

    const appointments = actor.kind === "client"
      ? await this.prisma.appointment.findMany({
          where: { customerId: actor.id },
          select: { id: true },
        })
      : await this.prisma.appointment.findMany({
          where: { business: { ownerId: actor.id } },
          select: { id: true },
        });
    const relatedIds = appointments.map((item) => item.id);
    const operations: Prisma.PrismaPromise<unknown>[] = [
      this.prisma.deletionFeedback.create({
        data: {
          userId: null,
          email: null,
          kind: actor.kind,
          reason: feedback.reason,
          comment: feedback.comment?.trim() || null,
        },
      }),
      this.prisma.notification.deleteMany({
        where: {
          OR: [
            { userId: actor.id, kind: actor.kind },
            ...(relatedIds.length ? [{ relatedId: { in: relatedIds } }] : []),
          ],
        },
      }),
      this.prisma.authSession.deleteMany({ where: { userId: actor.id, kind: actor.kind } }),
    ];
    if (actor.kind === "client") {
      operations.push(
        this.prisma.activity.deleteMany({ where: { userId: actor.id } }),
        this.prisma.appointment.deleteMany({ where: { customerId: actor.id } }),
        this.prisma.userClient.delete({ where: { id: actor.id } }),
      );
    } else {
      operations.push(this.prisma.userBusiness.delete({ where: { id: actor.id } }));
    }
    await this.prisma.$transaction(operations);
    this.logger.log(`Cuenta eliminada; tipo=${actor.kind}`);
    return { ok: true };
  }
}
