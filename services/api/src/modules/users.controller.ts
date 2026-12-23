import { BadRequestException, Body, Controller, Delete, Get, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { z, ZodError } from "zod";
import { AccountSecurityService } from "../services/account-security.service";
import { BookingService } from "../services/booking.service";
import { AuthGuard, RequestWithUser } from "./auth.guard";

const emailSchema = z.string().trim().toLowerCase().email().max(254);
const text = (max: number) => z.string().trim().min(1).max(max);
const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres")
  .max(128)
  .regex(/[A-Z]/, "La contraseña debe tener al menos una letra mayúscula")
  .regex(/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/, "La contraseña debe tener al menos un símbolo");

const clientSchema = z.object({
  name: text(120).optional(),
  email: emailSchema,
  password: passwordSchema,
  phone: text(32).optional(),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({ message: "Debes aceptar los términos y la política de privacidad" }),
  }),
}).strict();

const businessUserSchema = clientSchema.extend({
  role: z.enum(["BUSINESS_OWNER", "STAFF"]).default("BUSINESS_OWNER"),
}).strict();

const emptyToNull = (value: unknown) => (value === "" ? null : value);
const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);
const imageValueSchema = z.string().max(250_000).refine((value) => {
  if (/^https:\/\//i.test(value)) return value.length <= 2048;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) return false;
  return Math.floor(match[2].length * 3 / 4) <= 180_000;
}, "La imagen debe ser HTTPS o data URI PNG/JPEG/WebP de máximo 180 KB");

const profileSchema = z.object({
  name: z.preprocess(emptyToNull, text(120).nullable().optional()),
  phone: z.preprocess(emptyToNull, text(32).nullable().optional()),
  status: z.preprocess(emptyToNull, text(80).nullable().optional()),
  avatarUrl: z.preprocess(emptyToNull, imageValueSchema.nullable().optional()),
  visibility: z.boolean().optional(),
  notifyApp: z.boolean().optional(),
  notifyEmail: z.boolean().optional(),
  notifySms: z.boolean().optional(),
  email: z.preprocess(emptyToUndefined, emailSchema.optional()),
  currentPassword: z.preprocess(emptyToUndefined, z.string().min(1).max(128).optional()),
  newPassword: z.preprocess(emptyToUndefined, passwordSchema.optional()),
  nombre: z.preprocess(emptyToNull, text(120).nullable().optional()),
  telefono: z.preprocess(emptyToNull, text(32).nullable().optional()),
  estado: z.preprocess(emptyToNull, text(80).nullable().optional()),
  avatar: z.preprocess(emptyToNull, imageValueSchema.nullable().optional()),
  avatar_url: z.preprocess(emptyToNull, imageValueSchema.nullable().optional()),
  correo: z.preprocess(emptyToUndefined, emailSchema.optional()),
  passwordActual: z.preprocess(emptyToUndefined, z.string().min(1).max(128).optional()),
  contrasenaActual: z.preprocess(emptyToUndefined, z.string().min(1).max(128).optional()),
  passwordNueva: z.preprocess(emptyToUndefined, passwordSchema.optional()),
  contrasenaNueva: z.preprocess(emptyToUndefined, passwordSchema.optional()),
  password: z.preprocess(emptyToUndefined, passwordSchema.optional()),
}).strict();

const activitySchema = z.object({
  title: text(160),
  note: z.string().trim().max(1000).optional(),
  kind: z.enum(["manual", "cita"]),
  startAt: z.string().datetime({ offset: true }),
  importance: z.enum(["low", "medium", "high"]).optional(),
}).strict();

const deleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
  reason: z.string().trim().min(1).max(64),
  comment: z.string().trim().max(500).optional(),
}).strict();

@Controller("users")
export class UsersController {
  constructor(
    private readonly booking: BookingService,
    private readonly accounts: AccountSecurityService,
  ) {}

  @Post("client")
  createClient(@Body() body: unknown) {
    try {
      return this.booking.createClient(clientSchema.parse(body));
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }

  @Post("business")
  createBusinessUser(@Body() body: unknown) {
    try {
      return this.booking.createBusinessUser(businessUserSchema.parse(body));
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }

  @UseGuards(AuthGuard)
  @Get("me")
  getProfile(@Req() req: RequestWithUser) {
    return this.booking.getProfile(req.user.id, req.user.kind);
  }

  @UseGuards(AuthGuard)
  @Patch("me")
  updateProfile(@Req() req: RequestWithUser, @Body() body: unknown) {
    try {
      const input = profileSchema.parse(body);
      return this.accounts.updateProfile(req.user, {
        name: input.name ?? input.nombre,
        phone: input.phone ?? input.telefono,
        status: input.status ?? input.estado,
        avatarUrl: input.avatarUrl ?? input.avatar ?? input.avatar_url,
        visibility: input.visibility,
        notifyApp: input.notifyApp,
        notifyEmail: input.notifyEmail,
        notifySms: input.notifySms,
        email: input.email ?? input.correo,
        currentPassword: input.currentPassword ?? input.passwordActual ?? input.contrasenaActual,
        newPassword: input.newPassword ?? input.passwordNueva ?? input.contrasenaNueva ?? input.password,
      });
    } catch (err) {
      if (err instanceof ZodError) throw new BadRequestException(err.issues);
      throw err;
    }
  }

  @UseGuards(AuthGuard)
  @Delete("me")
  deleteAccount(@Req() req: RequestWithUser, @Body() body: unknown) {
    const input = deleteAccountSchema.parse(body);
    return this.accounts.deleteAccount(req.user, input.password, {
      reason: input.reason,
      comment: input.comment,
    });
  }

  @UseGuards(AuthGuard)
  @Post("activities")
  createActivity(@Req() req: RequestWithUser, @Body() body: unknown) {
    if (req.user.kind !== "client") throw new BadRequestException("Solo clientes pueden crear actividades");
    return this.booking.createActivity(req.user.id, activitySchema.parse(body));
  }

  @UseGuards(AuthGuard)
  @Get("activities")
  listActivities(@Req() req: RequestWithUser) {
    if (req.user.kind !== "client") throw new BadRequestException("Solo clientes pueden ver actividades");
    return this.booking.listActivities(req.user.id);
  }

  @UseGuards(AuthGuard)
  @Patch("activities/:id")
  updateActivity(@Req() req: RequestWithUser & { params: { id: string } }, @Body() body: unknown) {
    if (req.user.kind !== "client") throw new BadRequestException("Solo clientes pueden editar actividades");
    const activityId = req.params?.id;
    if (!activityId) throw new BadRequestException("Falta id de actividad");
    return this.booking.updateActivity(req.user.id, activityId, activitySchema.partial().parse(body));
  }
}
