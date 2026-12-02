import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { hash } from "bcryptjs";
import { BookingService } from "./booking.service";
import { PrismaService } from "./prisma.service";

const makePrisma = (): PrismaService =>
  ({
    business: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    service: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    userClient: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    userBusiness: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    staffMembership: { findFirst: jest.fn() },
    availabilityRule: { findMany: jest.fn(), deleteMany: jest.fn(), createMany: jest.fn() },
    availabilityException: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    appointment: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    activity: { deleteMany: jest.fn() },
    deletionFeedback: { create: jest.fn() },
    subscription: { findUnique: jest.fn(), update: jest.fn(), upsert: jest.fn() },
    $transaction: jest.fn(),
  } as unknown as PrismaService);

describe("BookingService.cancelAppointment", () => {
  it("does not cancel an appointment that already happened", async () => {
    const prisma = makePrisma();
    (prisma.appointment.findUnique as jest.Mock).mockResolvedValue({
      id: "a1",
      businessId: "b1",
      customerId: "c1",
      status: "COMPLETED",
    });

    const service = new BookingService(prisma);
    await expect(
      service.cancelAppointment("a1", { id: "c1", kind: "client" }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.appointment.update).not.toHaveBeenCalled();
  });
});

describe("BookingService.getProfile", () => {
  it("adds the account kind and asks Prisma for public columns only", async () => {
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue({ id: "c1", email: "c@melon.test" });

    const service = new BookingService(prisma);
    const profile = await service.getProfile("c1", "client");

    expect(profile).toEqual({ id: "c1", email: "c@melon.test", kind: "client" });
    expect(prisma.userClient.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ select: expect.any(Object) }),
    );
  });
});

describe("BookingService.deleteAccount", () => {
  it("removes activities and appointments before deleting a client and keeps the reason", async () => {
    const passwordHash = await hash("Secret1!", 4);
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue({
      id: "c1",
      email: "c1@melon.test",
      password: passwordHash,
    });

    const service = new BookingService(prisma);
    const result = await service.deleteAccount("c1", "client", "Secret1!", {
      reason: "too_expensive",
      comment: "Muy caro para mi negocio",
    });

    expect(result).toEqual({ ok: true });
    expect(prisma.deletionFeedback.create).toHaveBeenCalledWith({
      data: {
        userId: "c1",
        email: "c1@melon.test",
        kind: "client",
        reason: "too_expensive",
        comment: "Muy caro para mi negocio",
      },
    });
    expect(prisma.activity.deleteMany).toHaveBeenCalledWith({ where: { userId: "c1" } });
    expect(prisma.appointment.deleteMany).toHaveBeenCalledWith({ where: { customerId: "c1" } });
    expect(prisma.userClient.delete).toHaveBeenCalledWith({ where: { id: "c1" } });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("records an unspecified reason when none is sent", async () => {
    const passwordHash = await hash("Secret1!", 4);
    const prisma = makePrisma();
    (prisma.userBusiness.findUnique as jest.Mock).mockResolvedValue({
      id: "b1",
      email: "b1@melon.test",
      password: passwordHash,
    });

    const service = new BookingService(prisma);
    await service.deleteAccount("b1", "business", "Secret1!");

    expect(prisma.deletionFeedback.create).toHaveBeenCalledWith({
      data: {
        userId: "b1",
        email: "b1@melon.test",
        kind: "business",
        reason: "unspecified",
        comment: null,
      },
    });
  });

  it("rejects a wrong password", async () => {
    const passwordHash = await hash("Secret1!", 4);
    const prisma = makePrisma();
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue({ id: "c1", password: passwordHash });

    const service = new BookingService(prisma);
    await expect(service.deleteAccount("c1", "client", "nope")).rejects.toThrow(BadRequestException);
    expect(prisma.userClient.delete).not.toHaveBeenCalled();
  });
});

describe("BookingService.setAppointmentStatus", () => {
  const appointment = {
    id: "a1",
    businessId: "b1",
    customerId: "c1",
    status: "BOOKED" as const,
  };

  it("lets the business confirm a booked appointment", async () => {
    const prisma = makePrisma();
    (prisma.appointment.findUnique as jest.Mock).mockResolvedValue(appointment);
    (prisma.business.findUnique as jest.Mock).mockResolvedValue({ id: "b1", ownerId: "owner1" });
    (prisma.appointment.update as jest.Mock).mockResolvedValue({ ...appointment, status: "CONFIRMED" });

    const service = new BookingService(prisma);
    await service.setAppointmentStatus("a1", { id: "owner1", kind: "business" }, "CONFIRMED");

    expect(prisma.appointment.update).toHaveBeenCalledWith({
      where: { id: "a1" },
      data: { status: "CONFIRMED" },
    });
  });

  it("lets the client cancel their own appointment", async () => {
    const prisma = makePrisma();
    (prisma.appointment.findUnique as jest.Mock).mockResolvedValue(appointment);
    (prisma.appointment.update as jest.Mock).mockResolvedValue({ ...appointment, status: "CANCELLED" });

    const service = new BookingService(prisma);
    await service.setAppointmentStatus("a1", { id: "c1", kind: "client" }, "CANCELLED");

    expect(prisma.appointment.update).toHaveBeenCalled();
  });

  it("does not let a client confirm an appointment", async () => {
    const prisma = makePrisma();
    (prisma.appointment.findUnique as jest.Mock).mockResolvedValue(appointment);

    const service = new BookingService(prisma);
    await expect(
      service.setAppointmentStatus("a1", { id: "c1", kind: "client" }, "CONFIRMED"),
    ).rejects.toThrow(ForbiddenException);
  });

  it("rejects an invalid transition", async () => {
    const prisma = makePrisma();
    (prisma.appointment.findUnique as jest.Mock).mockResolvedValue({ ...appointment, status: "COMPLETED" });
    (prisma.business.findUnique as jest.Mock).mockResolvedValue({ id: "b1", ownerId: "owner1" });

    const service = new BookingService(prisma);
    await expect(
      service.setAppointmentStatus("a1", { id: "owner1", kind: "business" }, "CONFIRMED"),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects a business that does not own the appointment", async () => {
    const prisma = makePrisma();
    (prisma.appointment.findUnique as jest.Mock).mockResolvedValue(appointment);
    (prisma.business.findUnique as jest.Mock).mockResolvedValue({ id: "b1", ownerId: "someone-else" });

    const service = new BookingService(prisma);
    await expect(
      service.setAppointmentStatus("a1", { id: "owner2", kind: "business" }, "CONFIRMED"),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe("BookingService.createAppointment", () => {
  const setup = () => {
    const prisma = makePrisma();
    (prisma.business.findUnique as jest.Mock).mockResolvedValue({
      id: "b1",
      timezone: "UTC",
      status: "ACTIVE",
    });
    (prisma.service.findUnique as jest.Mock).mockResolvedValue({
      id: "s1",
      businessId: "b1",
      durationMin: 30,
      isActive: true,
    });
    (prisma.userClient.findUnique as jest.Mock).mockResolvedValue({ id: "c1" });
    return prisma;
  };

  it("rejects a start time in the past", async () => {
    const prisma = setup();
    const service = new BookingService(prisma);

    await expect(
      service.createAppointment(
        { businessId: "b1", serviceId: "s1", startAt: "2020-01-01T10:00:00Z" },
        "c1",
      ),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a business that is not accepting bookings", async () => {
    const prisma = setup();
    (prisma.business.findUnique as jest.Mock).mockResolvedValue({
      id: "b1",
      timezone: "UTC",
      status: "PAUSED",
    });

    const service = new BookingService(prisma);
    await expect(
      service.createAppointment(
        { businessId: "b1", serviceId: "s1", startAt: "2099-01-01T10:00:00Z" },
        "c1",
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects an inactive service", async () => {
    const prisma = setup();
    (prisma.service.findUnique as jest.Mock).mockResolvedValue({
      id: "s1",
      businessId: "b1",
      durationMin: 30,
      isActive: false,
    });

    const service = new BookingService(prisma);
    await expect(
      service.createAppointment(
        { businessId: "b1", serviceId: "s1", startAt: "2099-01-01T10:00:00Z" },
        "c1",
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

describe("BookingService.replaceAvailabilityRules", () => {
  it("rejects a repeated weekday", async () => {
    const prisma = makePrisma();
    (prisma.business.findUnique as jest.Mock).mockResolvedValue({ id: "b1", ownerId: "owner1" });

    const service = new BookingService(prisma);
    await expect(
      service.replaceAvailabilityRules(
        "b1",
        [
          { dayOfWeek: 1, startTime: "09:00", endTime: "13:00" },
          { dayOfWeek: 1, startTime: "14:00", endTime: "18:00" },
        ],
        "owner1",
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects an inverted time range", async () => {
    const prisma = makePrisma();
    (prisma.business.findUnique as jest.Mock).mockResolvedValue({ id: "b1", ownerId: "owner1" });

    const service = new BookingService(prisma);
    await expect(
      service.replaceAvailabilityRules(
        "b1",
        [{ dayOfWeek: 2, startTime: "18:00", endTime: "09:00" }],
        "owner1",
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

describe("BookingService.updateService", () => {
  it("rejects a service from another business", async () => {
    const prisma = makePrisma();
    (prisma.business.findUnique as jest.Mock).mockResolvedValue({ id: "b1", ownerId: "owner1" });
    (prisma.service.findUnique as jest.Mock).mockResolvedValue({ id: "s1", businessId: "b2" });

    const service = new BookingService(prisma);
    await expect(
      service.updateService("b1", "s1", { name: "Corte" }, "owner1"),
    ).rejects.toThrow(NotFoundException);
  });
});
