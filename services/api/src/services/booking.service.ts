import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { AppointmentStatus, Prisma, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import { compare, hash } from "bcryptjs";
import { PrismaService } from "./prisma.service";
import { resolveCurrency } from "../common/currency";

type CreateBusinessInput = {
  ownerId: string;
  name: string;
  category: string;
  phone?: string;
  address?: string;
  country?: string;
  region?: string;
  logoUrl?: string;
  currency?: string;
  timezone?: string;
};

type UpdateBusinessInput = {
  name?: string;
  category?: string;
  phone?: string | null;
  address?: string | null;
  country?: string | null;
  region?: string | null;
  logoUrl?: string | null;
  currency?: string;
  timezone?: string;
};

type CreateServiceInput = {
  name: string;
  durationMin: number;
  price: number;
  isActive?: boolean;
};

type AvailabilityRequest = {
  date: string;
  serviceId: string;
  stepMinutes?: number;
  staffId?: string;
};

type AvailabilityRuleInput = {
  dayOfWeek: number; // 0-6 (domingo = 0)
  startTime: string; // "09:00"
  endTime: string; // "18:00"
};

type AvailabilityExceptionInput = {
  date: string; // YYYY-MM-DD
  isClosed?: boolean;
  startTime?: string;
  endTime?: string;
};

type CreateAppointmentInput = {
  businessId: string;
  serviceId: string;
  startAt: string;
  staffId?: string;
  customerNote?: string;
};

type ListAppointmentsInput = {
  businessId?: string;
  customerId?: string;
  ownerId?: string;
  limit?: number;
};

type CreateClientInput = {
  name?: string | null;
  email: string;
  password: string;
  phone?: string | null;
  acceptedTerms?: boolean;
};

type CreateBusinessUserInput = {
  name?: string | null;
  email: string;
  password: string;
  phone?: string | null;
  role?: UserRole;
  acceptedTerms?: boolean;
};

type UpdateProfileInput = {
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

type PushNotificationInput = {
  userId: string;
  kind: "client" | "business";
  type: string;
  title: string;
  body: string;
  relatedId?: string;
};

type CreateActivityInput = {
  title: string;
  note?: string | null;
  kind: string;
  startAt: string;
  importance?: string;
};

const DEFAULT_STEP_MINUTES = 15;

/**
 * Columnas seguras de usuario: nunca se devuelve el hash de la contraseña.
 */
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

const APPOINTMENT_CUSTOMER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  avatarUrl: true,
} satisfies Prisma.UserClientSelect;

type DbClient = Pick<
  PrismaService,
  "business" | "availabilityRule" | "availabilityException" | "appointment"
>;

type AppointmentStatusInput = "CONFIRMED" | "COMPLETED" | "CANCELLED";

type DeletionFeedbackInput = {
  reason: string;
  comment?: string;
};

@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createClient(input: CreateClientInput) {
    const hashed = await this.hashPassword(input.password);
    try {
      return await this.prisma.userClient.create({
        data: {
          name: input.name,
          email: input.email,
          password: hashed,
          phone: input.phone,
          termsAcceptedAt: input.acceptedTerms ? new Date() : null,
        },
        select: PUBLIC_CLIENT_SELECT,
      });
    } catch (error) {
      this.rethrowPrismaConflict(error, "Cliente ya existe con el mismo email o teléfono");
      throw error;
    }
  }

  async createBusinessUser(input: CreateBusinessUserInput) {
    const hashed = await this.hashPassword(input.password);
    try {
      return await this.prisma.userBusiness.create({
        data: {
          name: input.name,
          email: input.email,
          password: hashed,
          phone: input.phone,
          role: input.role ?? UserRole.BUSINESS_OWNER,
          termsAcceptedAt: input.acceptedTerms ? new Date() : null,
        },
        select: PUBLIC_BUSINESS_USER_SELECT,
      });
    } catch (error) {
      this.rethrowPrismaConflict(error, "Usuario de negocio ya existe con el mismo email o teléfono");
      throw error;
    }
  }

  async deleteAccount(
    userId: string,
    kind: "client" | "business",
    password: string,
    feedback?: DeletionFeedbackInput,
  ) {
    const reason = feedback?.reason || "unspecified";
    const comment = feedback?.comment?.trim() || null;

    if (kind === "client") {
      const user = await this.prisma.userClient.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException("Usuario no encontrado");
      const ok = await compare(password, user.password);
      if (!ok) throw new BadRequestException("Contraseña incorrecta");
      // El motivo se guarda sin clave foránea para que sobreviva al borrado.
      // Activities and appointments reference the client without ON DELETE CASCADE,
      // so they must be removed first or the database rejects the delete.
      await this.prisma.$transaction([
        this.prisma.deletionFeedback.create({
          data: { userId, email: user.email, kind, reason, comment },
        }),
        this.prisma.activity.deleteMany({ where: { userId } }),
        this.prisma.appointment.deleteMany({ where: { customerId: userId } }),
        this.prisma.userClient.delete({ where: { id: userId } }),
      ]);
    } else {
      const user = await this.prisma.userBusiness.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException("Usuario no encontrado");
      const ok = await compare(password, user.password);
      if (!ok) throw new BadRequestException("Contraseña incorrecta");
      await this.prisma.$transaction([
        this.prisma.deletionFeedback.create({
          data: { userId, email: user.email, kind, reason, comment },
        }),
        this.prisma.userBusiness.delete({ where: { id: userId } }),
      ]);
    }

    this.logger.log(`Cuenta eliminada (${kind}) motivo=${reason}${comment ? ` comentario="${comment}"` : ""}`);
    return { ok: true };
  }

  async getProfile(userId: string, kind: "client" | "business") {
    if (kind === "client") {
      const user = await this.prisma.userClient.findUnique({
        where: { id: userId },
        select: PUBLIC_CLIENT_SELECT,
      });
      return user ? { ...user, kind: "client" as const } : null;
    }
    const user = await this.prisma.userBusiness.findUnique({
      where: { id: userId },
      select: PUBLIC_BUSINESS_USER_SELECT,
    });
    return user ? { ...user, kind: "business" as const } : null;
  }

  async updateProfile(userId: string, kind: "client" | "business", data: UpdateProfileInput) {
    const updateCommon: Prisma.UserClientUpdateInput = {
      name: data.name === null ? null : data.name ?? undefined,
      phone: data.phone === null ? null : data.phone ?? undefined,
      status: data.status === null ? null : data.status ?? undefined,
      avatarUrl: data.avatarUrl === null ? null : data.avatarUrl ?? undefined,
      visibility: data.visibility ?? undefined,
      notifyApp: data.notifyApp ?? undefined,
      notifyEmail: data.notifyEmail ?? undefined,
      notifySms: data.notifySms ?? undefined,
    };

    const handlePassword = async (currentPassword?: string, newPassword?: string, record?: { password: string }) => {
      if (!newPassword) return undefined;
      if (!currentPassword || !record) throw new BadRequestException("Contraseña actual requerida");
      const ok = await compare(currentPassword, record.password);
      if (!ok) throw new BadRequestException("Contraseña actual incorrecta");
      if (newPassword.length < 8) throw new BadRequestException("La contraseña debe tener al menos 8 caracteres");
      if (!/[A-Z]/.test(newPassword)) throw new BadRequestException("La contraseña debe tener al menos una mayúscula");
      if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)) throw new BadRequestException("La contraseña debe tener al menos un símbolo");
      return hash(newPassword, 10);
    };

    if (kind === "client") {
      const existing = await this.prisma.userClient.findUnique({ where: { id: userId } });
      if (!existing) throw new NotFoundException("Cliente no encontrado");
      const newHash = await handlePassword(data.currentPassword, data.newPassword, existing);
      try {
        return this.prisma.userClient.update({
          where: { id: userId },
          data: {
            ...updateCommon,
            email: data.email ?? undefined,
            password: newHash ?? undefined,
          },
          select: PUBLIC_CLIENT_SELECT,
        });
      } catch (error) {
        this.rethrowPrismaConflict(error, "Cliente ya existe con el mismo email o teléfono");
        throw error;
      }
    }
    const existing = await this.prisma.userBusiness.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundException("Usuario negocio no encontrado");
    const newHash = await handlePassword(data.currentPassword, data.newPassword, existing);
    try {
      return this.prisma.userBusiness.update({
        where: { id: userId },
        data: {
          ...updateCommon,
          email: data.email ?? undefined,
          password: newHash ?? undefined,
        },
        select: PUBLIC_BUSINESS_USER_SELECT,
      });
    } catch (error) {
      this.rethrowPrismaConflict(error, "Usuario de negocio ya existe con el mismo email o teléfono");
      throw error;
    }
  }

  async createActivity(userId: string, input: CreateActivityInput) {
    const start = DateTime.fromISO(input.startAt);
    if (!start.isValid) throw new BadRequestException("Fecha de actividad inválida");
    return this.prisma.activity.create({
      data: {
        userId,
        title: input.title,
        note: input.note,
        kind: input.kind,
        importance: input.importance || "medium",
        startAt: start.toJSDate(),
      },
    });
  }

  async listActivities(userId: string) {
    return this.prisma.activity.findMany({
      where: { userId },
      orderBy: { startAt: "asc" },
    });
  }

  async updateActivity(userId: string, activityId: string, input: Partial<CreateActivityInput>) {
    const activity = await this.prisma.activity.findUnique({ where: { id: activityId } });
    if (!activity || activity.userId !== userId) throw new NotFoundException("Actividad no encontrada");
    const start = input.startAt ? DateTime.fromISO(input.startAt) : null;
    if (input.startAt && !start?.isValid) throw new BadRequestException("Fecha de actividad inválida");
    return this.prisma.activity.update({
      where: { id: activityId },
      data: {
        title: input.title ?? undefined,
        note: input.note ?? undefined,
        kind: input.kind ?? undefined,
        importance: input.importance ?? undefined,
        startAt: start ? start.toJSDate() : undefined,
      },
    });
  }

  async createBusiness(input: CreateBusinessInput) {
    const owner = await this.prisma.userBusiness.findUnique({ where: { id: input.ownerId } });
    if (!owner) throw new NotFoundException("Propietario de negocio no encontrado");
    if (owner.role !== UserRole.BUSINESS_OWNER) {
      throw new ForbiddenException("Solo un propietario puede crear negocios");
    }

    return this.prisma.business.create({
      data: {
        ownerId: input.ownerId,
        name: input.name,
        category: input.category,
        phone: input.phone,
        address: input.address,
        country: input.country,
        region: input.region,
        logoUrl: input.logoUrl,
        currency: input.currency ?? resolveCurrency(input.country),
        timezone: input.timezone || "Asia/Tokyo",
      },
    });
  }

  async updateBusiness(businessId: string, input: UpdateBusinessInput, actorId?: string) {
    const current = await this.assertBusinessAccess(businessId, actorId);
    return this.prisma.business.update({
      where: { id: businessId },
      data: {
        name: input.name,
        category: input.category,
        phone: input.phone,
        address: input.address,
        country: input.country,
        region: input.region,
        logoUrl: input.logoUrl,
        // La moneda explícita manda; si cambian el país sin moneda, se sugiere la del país.
        currency:
          input.currency ??
          (input.country ? resolveCurrency(input.country, current.currency) : undefined),
        timezone: input.timezone,
      },
    });
  }

  listBusinesses(ownerId?: string) {
    return this.prisma.business.findMany({
      // El catálogo público solo muestra negocios activos; el panel del dueño ve todos los suyos.
      where: ownerId ? { ownerId } : { status: "ACTIVE" },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
          },
        },
        services: {
          where: { isActive: true },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async createService(businessId: string, input: CreateServiceInput, actorId?: string) {
    await this.assertBusinessAccess(businessId, actorId);
    return this.prisma.service.create({
      data: {
        businessId,
        name: input.name,
        durationMin: input.durationMin,
        price: input.price,
        isActive: input.isActive ?? true,
      },
    });
  }

  async updateService(
    businessId: string,
    serviceId: string,
    input: Partial<CreateServiceInput>,
    actorId?: string,
  ) {
    await this.assertBusinessAccess(businessId, actorId);
    const service = await this.prisma.service.findUnique({ where: { id: serviceId } });
    if (!service || service.businessId !== businessId) {
      throw new NotFoundException("Servicio no encontrado");
    }
    if (Object.keys(input).length === 0) {
      throw new BadRequestException("Debe enviar al menos un campo");
    }
    return this.prisma.service.update({
      where: { id: serviceId },
      data: {
        name: input.name,
        durationMin: input.durationMin,
        price: input.price,
        isActive: input.isActive,
      },
    });
  }

  listServices(businessId: string, includeInactive = false) {
    return this.prisma.service.findMany({
      where: includeInactive ? { businessId } : { businessId, isActive: true },
      orderBy: { createdAt: "asc" },
    });
  }

  async addAvailabilityRule(businessId: string, input: AvailabilityRuleInput, actorId?: string) {
    await this.assertBusinessAccess(businessId, actorId);
    if (input.dayOfWeek < 0 || input.dayOfWeek > 6) {
      throw new BadRequestException("dayOfWeek debe estar entre 0 (domingo) y 6 (sábado)");
    }
    this.assertValidTimeRange(input.startTime, input.endTime);

    return this.prisma.availabilityRule.create({
      data: {
        businessId,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
      },
    });
  }

  listAvailabilityRules(businessId: string) {
    return this.prisma.availabilityRule.findMany({
      where: { businessId },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });
  }

  async addAvailabilityException(businessId: string, input: AvailabilityExceptionInput, actorId?: string) {
    const business = await this.assertBusinessAccess(businessId, actorId);

    const timezone = business.timezone || "UTC";
    const day = DateTime.fromISO(input.date, { zone: timezone }).startOf("day");
    if (!day.isValid) throw new BadRequestException("Fecha inválida");

    if (!input.isClosed) {
      if (!input.startTime || !input.endTime) {
        throw new BadRequestException("startTime y endTime son requeridos cuando isClosed es false");
      }
      this.assertValidTimeRange(input.startTime, input.endTime);
    }

    return this.prisma.availabilityException.create({
      data: {
        businessId,
        date: day.toUTC().toJSDate(),
        isClosed: input.isClosed ?? true,
        startTime: input.startTime,
        endTime: input.endTime,
      },
    });
  }

  listAvailabilityExceptions(businessId: string) {
    return this.prisma.availabilityException.findMany({
      where: { businessId },
      orderBy: { date: "asc" },
    });
  }

  /**
   * Replaces the whole weekly schedule in one call: the dashboard sends the
   * days the business works, and anything missing is removed.
   */
  async replaceAvailabilityRules(
    businessId: string,
    rules: AvailabilityRuleInput[],
    actorId?: string,
  ) {
    await this.assertBusinessAccess(businessId, actorId);

    const uniqueDays = new Set<number>();
    for (const rule of rules) {
      if (rule.dayOfWeek < 0 || rule.dayOfWeek > 6) {
        throw new BadRequestException("dayOfWeek debe estar entre 0 (domingo) y 6 (sábado)");
      }
      if (uniqueDays.has(rule.dayOfWeek)) {
        throw new BadRequestException(`El día ${rule.dayOfWeek} está repetido`);
      }
      uniqueDays.add(rule.dayOfWeek);
      this.assertValidTimeRange(rule.startTime, rule.endTime);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.availabilityRule.deleteMany({ where: { businessId } });
      if (rules.length) {
        await tx.availabilityRule.createMany({
          data: rules.map((rule) => ({
            businessId,
            dayOfWeek: rule.dayOfWeek,
            startTime: rule.startTime,
            endTime: rule.endTime,
          })),
        });
      }
    });

    return this.listAvailabilityRules(businessId);
  }

  async deleteAvailabilityException(businessId: string, exceptionId: string, actorId?: string) {
    await this.assertBusinessAccess(businessId, actorId);
    const exception = await this.prisma.availabilityException.findUnique({ where: { id: exceptionId } });
    if (!exception || exception.businessId !== businessId) {
      throw new NotFoundException("Excepción no encontrada");
    }
    await this.prisma.availabilityException.delete({ where: { id: exceptionId } });
    return { ok: true };
  }

  async getAvailability(businessId: string, params: AvailabilityRequest) {
    const context = await this.getDailyContext(businessId, params.date);
    const service = await this.prisma.service.findUnique({ where: { id: params.serviceId } });
    if (!service) throw new NotFoundException("Servicio no encontrado");
    if (service.businessId !== businessId) {
      throw new BadRequestException("El servicio no pertenece al negocio");
    }

    const serviceDuration = service.durationMin;
    const stepMinutes = params.stepMinutes || DEFAULT_STEP_MINUTES;
    const now = DateTime.now().setZone(context.timezone);

    const slots: { startAt: string; endAt: string }[] = [];

    for (const interval of context.intervals) {
      let cursor = interval.start;
      while (cursor.plus({ minutes: serviceDuration }) <= interval.end) {
        const candidateStart = cursor;
        const candidateEnd = cursor.plus({ minutes: serviceDuration });
        const isPast = candidateStart <= now.minus({ minutes: 1 });
        const hasConflict = context.appointments.some((appt) =>
          this.overlaps(candidateStart, candidateEnd, appt.startAt, appt.endAt, context.timezone, params.staffId, appt.staffId),
        );

        if (!isPast && !hasConflict) {
          const startIso = candidateStart.toISO();
          const endIso = candidateEnd.toISO();
          if (startIso && endIso) {
            slots.push({ startAt: startIso, endAt: endIso });
          }
        }

        cursor = cursor.plus({ minutes: stepMinutes });
      }
    }

    return {
      date: context.day.toISODate() || params.date,
      timezone: context.timezone,
      serviceDurationMin: serviceDuration,
      stepMinutes,
      slots,
    };
  }

  async createAppointment(input: CreateAppointmentInput, customerId: string) {
    const [business, service, customer] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: input.businessId } }),
      this.prisma.service.findUnique({ where: { id: input.serviceId } }),
      this.prisma.userClient.findUnique({ where: { id: customerId } }),
    ]);

    if (!business) throw new NotFoundException("Negocio no encontrado");
    if (!service) throw new NotFoundException("Servicio no encontrado");
    if (service.businessId !== input.businessId) {
      throw new BadRequestException("El servicio no pertenece al negocio indicado");
    }
    if (!service.isActive) throw new BadRequestException("Ese servicio ya no está disponible");
    if (!customer) throw new NotFoundException("Cliente no encontrado");
    if (business.status !== "ACTIVE") {
      throw new BadRequestException("Este negocio no está aceptando reservas en este momento");
    }

    const timezone = business.timezone || "UTC";
    const start = DateTime.fromISO(input.startAt, { zone: timezone });
    if (!start.isValid) throw new BadRequestException("Fecha de inicio inválida");

    const now = DateTime.now().setZone(timezone);
    if (start < now.minus({ minutes: 1 })) {
      throw new BadRequestException("No puedes agendar en un horario que ya pasó");
    }

    if (input.staffId) {
      const [owner, membership] = await Promise.all([
        this.prisma.business.findFirst({
          where: { id: input.businessId, ownerId: input.staffId },
          select: { id: true },
        }),
        this.prisma.staffMembership.findFirst({
          where: { businessId: input.businessId, userId: input.staffId, isActive: true },
          select: { id: true },
        }),
      ]);
      if (!owner && !membership) {
        throw new BadRequestException("El profesional indicado no pertenece a este negocio");
      }
    }

    const end = start.plus({ minutes: service.durationMin });
    const dateIso = start.toISODate();
    if (!dateIso) throw new BadRequestException("Fecha de inicio inválida");

    // The availability check and the insert run in the same serializable
    // transaction so two clients cannot book the same slot at once.
    const attempt = () =>
      this.prisma.$transaction(
        async (tx) => {
          const context = await this.getDailyContext(input.businessId, dateIso, tx);

          const fitsAvailability = context.intervals.some(
            (interval) => start >= interval.start && end <= interval.end,
          );
          if (!fitsAvailability) {
            throw new BadRequestException("Horario fuera de la disponibilidad del negocio");
          }

          const conflict = context.appointments.some((appt) =>
            this.overlaps(start, end, appt.startAt, appt.endAt, context.timezone, input.staffId, appt.staffId),
          );
          if (conflict) throw new BadRequestException("Ese horario ya fue reservado por otra persona");

          return tx.appointment.create({
            data: {
              businessId: input.businessId,
              serviceId: input.serviceId,
              customerId,
              staffId: input.staffId,
              startAt: start.toUTC().toJSDate(),
              endAt: end.toUTC().toJSDate(),
              customerNote: input.customerNote,
              status: AppointmentStatus.BOOKED,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

    let created;
    try {
      created = await attempt();
    } catch (error) {
      // P2034: write conflict between concurrent transactions — retry once,
      // the second attempt re-validates and will report the taken slot.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        created = await attempt();
      } else {
        throw error;
      }
    }

    await this.pushNotification({
      userId: business.ownerId,
      kind: "business",
      type: "appointment_booked",
      title: "Nueva reserva",
      body: `${customer.name?.trim() || customer.email} reservó ${service.name} para el ${start
        .setLocale("es")
        .toFormat("ccc d LLL · HH:mm")}.`,
      relatedId: created.id,
    });

    return created;
  }

  async setAppointmentStatus(
    id: string,
    actor: { id: string; kind: "client" | "business" },
    status: AppointmentStatusInput,
  ) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        service: { select: { name: true } },
        customer: { select: { name: true, email: true } },
        business: { select: { name: true, timezone: true } },
      },
    });
    if (!appointment) throw new NotFoundException("Cita no encontrada");

    if (actor.kind === "business") {
      await this.assertBusinessAccess(appointment.businessId, actor.id);
    } else {
      if (appointment.customerId !== actor.id) {
        throw new ForbiddenException("Solo el cliente que reservó puede cambiar esta cita");
      }
      if (status !== "CANCELLED") {
        throw new ForbiddenException("El cliente solo puede cancelar su cita");
      }
    }

    const allowed: Record<AppointmentStatus, AppointmentStatusInput[]> = {
      BOOKED: ["CONFIRMED", "CANCELLED"],
      CONFIRMED: ["COMPLETED", "CANCELLED"],
      CANCELLED: [],
      COMPLETED: [],
    };

    if (appointment.status === status) return appointment;
    if (!allowed[appointment.status].includes(status)) {
      throw new BadRequestException(
        `No se puede pasar de ${appointment.status} a ${status}`,
      );
    }

    return this.prisma.appointment
      .update({ where: { id }, data: { status } })
      .then(async (updated) => {
        if (actor.kind === "business") {
          const moment = this.formatAppointmentMoment(
            appointment.startAt,
            appointment.business?.timezone,
          );
          const businessName = appointment.business?.name ?? "El negocio";
          const serviceName = appointment.service?.name ?? "tu cita";
          if (status === "CONFIRMED") {
            await this.pushNotification({
              userId: appointment.customerId,
              kind: "client",
              type: "appointment_confirmed",
              title: "Cita confirmada",
              body: `${businessName} confirmó tu ${serviceName} para el ${moment}.`,
              relatedId: appointment.id,
            });
          } else if (status === "CANCELLED") {
            await this.pushNotification({
              userId: appointment.customerId,
              kind: "client",
              type: "appointment_cancelled",
              title: "Cita cancelada",
              body: `${businessName} canceló tu ${serviceName} del ${moment}.`,
              relatedId: appointment.id,
            });
          }
        }
        return updated;
      });
  }

  async cancelAppointment(id: string, actor: { id: string; kind: "client" | "business" }) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        service: { select: { name: true } },
        customer: { select: { name: true, email: true } },
        business: { select: { name: true, ownerId: true, timezone: true } },
      },
    });
    if (!appointment) throw new NotFoundException("Cita no encontrada");
    if (appointment.status === AppointmentStatus.COMPLETED) {
      throw new BadRequestException("Una cita completada ya no se puede cancelar");
    }
    if (appointment.status === AppointmentStatus.CANCELLED) return appointment;

    if (actor.kind === "client" && appointment.customerId !== actor.id) {
      throw new ForbiddenException("Solo el cliente que reservó puede cancelar");
    }
    if (actor.kind === "business") {
      await this.assertBusinessAccess(appointment.businessId, actor.id);
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.CANCELLED },
    });

    const moment = this.formatAppointmentMoment(
      appointment.startAt,
      appointment.business?.timezone,
    );
    const serviceName = appointment.service?.name ?? "la cita";
    if (actor.kind === "client") {
      const ownerId = appointment.business?.ownerId;
      if (ownerId) {
        await this.pushNotification({
          userId: ownerId,
          kind: "business",
          type: "appointment_cancelled",
          title: "Reserva cancelada",
          body: `${
            appointment.customer?.name?.trim() || appointment.customer?.email || "Un cliente"
          } canceló ${serviceName} del ${moment}.`,
          relatedId: appointment.id,
        });
      }
    } else {
      await this.pushNotification({
        userId: appointment.customerId,
        kind: "client",
        type: "appointment_cancelled",
        title: "Cita cancelada",
        body: `${appointment.business?.name ?? "El negocio"} canceló tu ${serviceName} del ${moment}.`,
        relatedId: appointment.id,
      });
    }

    return updated;
  }

  async listNotifications(userId: string, kind: "client" | "business", limit = 50) {
    return this.prisma.notification.findMany({
      where: { userId, kind },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }

  async unreadNotificationCount(userId: string, kind: "client" | "business") {
    const count = await this.prisma.notification.count({
      where: { userId, kind, readAt: null },
    });
    return { count };
  }

  async markNotificationsRead(userId: string, kind: "client" | "business") {
    const result = await this.prisma.notification.updateMany({
      where: { userId, kind, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  private async pushNotification(input: PushNotificationInput) {
    try {
      const recipient =
        input.kind === "business"
          ? await this.prisma.userBusiness.findUnique({
              where: { id: input.userId },
              select: { notifyApp: true },
            })
          : await this.prisma.userClient.findUnique({
              where: { id: input.userId },
              select: { notifyApp: true },
            });

      if (recipient?.notifyApp === false) return null;

      return await this.prisma.notification.create({
        data: {
          userId: input.userId,
          kind: input.kind,
          type: input.type,
          title: input.title,
          body: input.body,
          relatedId: input.relatedId,
        },
      });
    } catch (error) {
      this.logger.warn(`No se pudo registrar la notificación: ${(error as Error).message}`);
      return null;
    }
  }

  private formatAppointmentMoment(date?: Date | string | null, timezone?: string | null) {
    if (!date) return "la fecha acordada";
    const parsed = typeof date === "string" ? DateTime.fromISO(date) : DateTime.fromJSDate(date);
    const dt = parsed.setZone(timezone || "UTC").setLocale("es");
    return dt.isValid ? dt.toFormat("ccc d LLL · HH:mm") : "la fecha acordada";
  }

  async listAppointments(params: ListAppointmentsInput) {
    const where: Prisma.AppointmentWhereInput = {
      status: { not: AppointmentStatus.CANCELLED },
    };

    if (params.customerId) where.customerId = params.customerId;

    if (params.ownerId && !params.businessId) {
      throw new ForbiddenException("Debes indicar el negocio para listar como propietario");
    }

    if (params.businessId) {
      if (params.ownerId) await this.assertBusinessAccess(params.businessId, params.ownerId);
      else await this.assertBusinessExists(params.businessId);
      where.businessId = params.businessId;
    }

    return this.prisma.appointment.findMany({
      where,
      orderBy: { startAt: "asc" },
      take: params.limit ?? 50,
      include: {
        service: true,
        customer: { select: APPOINTMENT_CUSTOMER_SELECT },
        business: {
          select: {
            id: true,
            name: true,
            category: true,
            timezone: true,
            currency: true,
            logoUrl: true,
            phone: true,
            address: true,
          },
        },
      },
    });
  }

  private async getDailyContext(businessId: string, date: string, db: DbClient = this.prisma) {
    const business = await db.business.findUnique({ where: { id: businessId } });
    if (!business) throw new NotFoundException("Negocio no encontrado");

    const timezone = business.timezone || "UTC";
    const day = DateTime.fromISO(date, { zone: timezone }).startOf("day");
    if (!day.isValid) throw new BadRequestException("Fecha inválida");

    const dayOfWeek = day.weekday === 7 ? 0 : day.weekday;

    const [rules, exception, appointments] = await Promise.all([
      db.availabilityRule.findMany({
        where: { businessId, dayOfWeek },
        orderBy: { startTime: "asc" },
      }),
      db.availabilityException.findFirst({
        where: {
          businessId,
          date: {
            gte: day.toUTC().toJSDate(),
            lt: day.plus({ days: 1 }).toUTC().toJSDate(),
          },
        },
      }),
      db.appointment.findMany({
        where: {
          businessId,
          startAt: { gte: day.toUTC().toJSDate(), lt: day.plus({ days: 1 }).toUTC().toJSDate() },
          status: { not: AppointmentStatus.CANCELLED },
        },
        select: { startAt: true, endAt: true, staffId: true },
      }),
    ]);

    let intervals = rules
      .map((rule) => this.intervalFromStrings(day, timezone, rule.startTime, rule.endTime))
      .filter((interval): interval is { start: DateTime; end: DateTime } => !!interval);

    if (exception) {
      if (exception.isClosed) {
        intervals = [];
      } else if (exception.startTime && exception.endTime) {
        const override = this.intervalFromStrings(day, timezone, exception.startTime, exception.endTime);
        intervals = override ? [override] : [];
      }
    }

    return { business, intervals, appointments, day, timezone };
  }

  private intervalFromStrings(day: DateTime, timezone: string, startTime: string, endTime: string) {
    const [startHour, startMinute] = startTime.split(":").map((v) => Number(v));
    const [endHour, endMinute] = endTime.split(":").map((v) => Number(v));

    if (
      Number.isNaN(startHour) ||
      Number.isNaN(startMinute) ||
      Number.isNaN(endHour) ||
      Number.isNaN(endMinute)
    ) {
      return null;
    }

    const start = day.set({ hour: startHour, minute: startMinute, second: 0, millisecond: 0 }).setZone(timezone);
    const end = day.set({ hour: endHour, minute: endMinute, second: 0, millisecond: 0 }).setZone(timezone);

    if (!start.isValid || !end.isValid || end <= start) return null;

    return { start, end };
  }

  private assertValidTimeRange(startTime: string, endTime: string) {
    const fakeDay = DateTime.fromISO("2020-01-01");
    const interval = this.intervalFromStrings(fakeDay, "UTC", startTime, endTime);
    if (!interval) throw new BadRequestException("Rango de horario inválido");
  }

  private overlaps(
    start: DateTime,
    end: DateTime,
    existingStart: Date | string,
    existingEnd: Date | string,
    timezone: string,
    targetStaffId?: string,
    existingStaffId?: string | null,
  ) {
    if (targetStaffId) {
      if (existingStaffId && existingStaffId !== targetStaffId) return false;
    }

    const exStart = DateTime.fromJSDate(existingStart instanceof Date ? existingStart : new Date(existingStart)).setZone(
      timezone,
    );
    const exEnd = DateTime.fromJSDate(existingEnd instanceof Date ? existingEnd : new Date(existingEnd)).setZone(timezone);

    return start < exEnd && end > exStart;
  }

  private async assertBusinessExists(id: string) {
    const exists = await this.prisma.business.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException("Negocio no encontrado");
  }

  private async assertBusinessAccess(businessId: string, actorId?: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId } });
    if (!business) throw new NotFoundException("Negocio no encontrado");
    if (actorId && business.ownerId !== actorId) {
      throw new ForbiddenException("Solo el propietario puede modificar el negocio");
    }
    return business;
  }

  private async hashPassword(raw: string) {
    const { hash } = await import("bcryptjs");
    return hash(raw, 10);
  }

  private rethrowPrismaConflict(error: unknown, message: string) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new BadRequestException(message);
    }
  }
}
