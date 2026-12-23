import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Put, Query, UseGuards, Req } from "@nestjs/common";
import { z } from "zod";
import { BookingService } from "../services/booking.service";
import { AuthGuard, RequestWithUser } from "./auth.guard";

const idSchema = z.string().min(1).max(64);
const text = (max: number) => z.string().trim().min(1).max(max);
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const currencySchema = z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase());
const imageSchema = z.string().max(250_000).refine((value) => {
  if (/^https:\/\//i.test(value)) return value.length <= 2048;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  return Boolean(match && Math.floor(match[2].length * 3 / 4) <= 180_000);
}, "La imagen debe ser HTTPS o data URI PNG/JPEG/WebP de máximo 180 KB");

const createBusinessSchema = z.object({
  name: text(160),
  category: text(100),
  phone: text(32).optional(),
  address: text(300).optional(),
  country: text(100).optional(),
  region: text(100).optional(),
  logoUrl: imageSchema.optional(),
  currency: currencySchema.optional(),
  timezone: text(80).optional(),
}).strict();

const updateBusinessSchema = z.object({
  name: text(160).optional(),
  category: text(100).optional(),
  phone: text(32).nullable().optional(),
  address: text(300).nullable().optional(),
  country: text(100).nullable().optional(),
  region: text(100).nullable().optional(),
  logoUrl: imageSchema.nullable().optional(),
  currency: currencySchema.optional(),
  timezone: text(80).optional(),
}).strict().refine((input) => Object.keys(input).length > 0, "Debe enviar al menos un campo");

const createServiceSchema = z.object({
  name: text(160),
  durationMin: z.number().int().min(5).max(480),
  price: z.number().int().min(0).max(100_000_000),
  isActive: z.boolean().optional(),
}).strict();

const availabilitySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  serviceId: idSchema,
  stepMinutes: z.coerce.number().int().min(5).max(60).optional(),
  staffId: idSchema.optional(),
}).strict();

const availabilityRuleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: timeSchema,
  endTime: timeSchema,
}).strict();
const replaceRulesSchema = z.array(availabilityRuleSchema).max(7);
const availabilityExceptionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isClosed: z.boolean().optional(),
  startTime: timeSchema.optional(),
  endTime: timeSchema.optional(),
}).strict();

@Controller("businesses")
export class BusinessController {
  constructor(private readonly booking: BookingService) {}

  @Get()
  list() { return this.booking.listBusinesses(); }

  @Get("mine")
  @UseGuards(AuthGuard)
  listMine(@Req() req: RequestWithUser) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    return this.booking.listBusinesses(req.user.id);
  }

  @Post()
  @UseGuards(AuthGuard)
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    return this.booking.createBusiness({ ...createBusinessSchema.parse(body), ownerId: req.user.id });
  }

  @Patch(":businessId")
  @UseGuards(AuthGuard)
  update(@Param("businessId") businessId: string, @Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    idSchema.parse(businessId);
    return this.booking.updateBusiness(businessId, updateBusinessSchema.parse(body), req.user.id);
  }

  @Post(":businessId/services")
  @UseGuards(AuthGuard)
  createService(@Param("businessId") businessId: string, @Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    return this.booking.createService(businessId, createServiceSchema.parse(body), req.user.id);
  }

  @Patch(":businessId/services/:serviceId")
  @UseGuards(AuthGuard)
  updateService(
    @Param("businessId") businessId: string,
    @Param("serviceId") serviceId: string,
    @Req() req: RequestWithUser,
    @Body() body: unknown,
  ) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    const input = createServiceSchema.partial().refine((value) => Object.keys(value).length > 0).parse(body);
    return this.booking.updateService(businessId, serviceId, input, req.user.id);
  }

  @Get(":businessId/services")
  listServices(@Param("businessId") businessId: string, @Query("all") all?: string) {
    return this.booking.listServices(businessId, all === "1");
  }

  @Post(":businessId/rules")
  @UseGuards(AuthGuard)
  addRule(@Param("businessId") businessId: string, @Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    return this.booking.addAvailabilityRule(businessId, availabilityRuleSchema.parse(body), req.user.id);
  }

  @Put(":businessId/rules")
  @UseGuards(AuthGuard)
  replaceRules(@Param("businessId") businessId: string, @Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    return this.booking.replaceAvailabilityRules(businessId, replaceRulesSchema.parse(body), req.user.id);
  }

  @Get(":businessId/rules")
  listRules(@Param("businessId") businessId: string) { return this.booking.listAvailabilityRules(businessId); }

  @Post(":businessId/exceptions")
  @UseGuards(AuthGuard)
  addException(@Param("businessId") businessId: string, @Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    return this.booking.addAvailabilityException(businessId, availabilityExceptionSchema.parse(body), req.user.id);
  }

  @Get(":businessId/exceptions")
  listExceptions(@Param("businessId") businessId: string) { return this.booking.listAvailabilityExceptions(businessId); }

  @Delete(":businessId/exceptions/:exceptionId")
  @UseGuards(AuthGuard)
  deleteException(
    @Param("businessId") businessId: string,
    @Param("exceptionId") exceptionId: string,
    @Req() req: RequestWithUser,
  ) {
    if (req.user.kind !== "business") throw new ForbiddenException("Solo usuarios de negocio");
    return this.booking.deleteAvailabilityException(businessId, exceptionId, req.user.id);
  }

  @Get(":businessId/availability")
  getAvailability(@Param("businessId") businessId: string, @Query() query: unknown) {
    return this.booking.getAvailability(businessId, availabilitySchema.parse(query));
  }
}
