import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

const GOOGLE_PLAY_PACKAGE = process.env.GOOGLE_PLAY_PACKAGE ?? "com.melon.miapp";
const GOOGLE_SERVICE_ACCOUNT = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;

type GooglePlaySubscriptionResponse = {
  kind: string;
  expiryTimeMillis: string;
  autoRenewing: boolean;
  orderId: string;
  acknowledgementState: number; // 0 = not acknowledged, 1 = acknowledged
  paymentState?: number; // 0 = pending, 1 = received
  cancelReason?: number;
};

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Obtiene un access token de Google usando Service Account
  private async getGoogleAccessToken(): Promise<string> {
    if (!GOOGLE_SERVICE_ACCOUNT) {
      throw new BadRequestException("Google service account no configurado");
    }

    const serviceAccount = JSON.parse(GOOGLE_SERVICE_ACCOUNT) as {
      client_email: string;
      private_key: string;
    };

    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: serviceAccount.client_email,
      scope: "https://www.googleapis.com/auth/androidpublisher",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    };

    // Crear JWT firmado con RS256
    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signingInput = `${header}.${body}`;

    const { createSign } = await import("node:crypto");
    const sign = createSign("RSA-SHA256");
    sign.update(signingInput);
    const signature = sign.sign(serviceAccount.private_key, "base64url");

    const jwt = `${signingInput}.${signature}`;

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      this.logger.error("Google token error", err);
      throw new BadRequestException("No se pudo autenticar con Google Play");
    }

    const data = (await res.json()) as { access_token: string };
    return data.access_token;
  }

  // Verifica el token de compra contra Google Play Developer API
  private async verifyWithGoogle(
    productId: string,
    purchaseToken: string,
  ): Promise<GooglePlaySubscriptionResponse> {
    const accessToken = await this.getGoogleAccessToken();
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${GOOGLE_PLAY_PACKAGE}/purchases/subscriptions/${productId}/tokens/${purchaseToken}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const err = await res.text();
      this.logger.error("Google Play verify error", err);
      throw new BadRequestException("Token de compra inválido o expirado");
    }

    return res.json() as Promise<GooglePlaySubscriptionResponse>;
  }

  // Reconoce la compra en Google Play (obligatorio dentro de 3 días)
  private async acknowledgeWithGoogle(productId: string, purchaseToken: string): Promise<void> {
    const accessToken = await this.getGoogleAccessToken();
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${GOOGLE_PLAY_PACKAGE}/purchases/subscriptions/${productId}/tokens/${purchaseToken}:acknowledge`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    if (!res.ok && res.status !== 204) {
      this.logger.warn("Acknowledge failed", await res.text());
    }
  }

  async activateSubscription(userId: string, input: { productId: string; purchaseToken: string }) {
    const { productId, purchaseToken } = input;

    const googleData = await this.verifyWithGoogle(productId, purchaseToken);

    const expiresAt = new Date(Number(googleData.expiryTimeMillis));
    const isActive = expiresAt > new Date() && googleData.paymentState === 1;

    if (!isActive) {
      throw new BadRequestException("La suscripción no está activa o el pago no fue recibido");
    }

    // Reconocer si no fue reconocida aún
    if (googleData.acknowledgementState === 0) {
      await this.acknowledgeWithGoogle(productId, purchaseToken);
    }

    const subscription = await this.prisma.subscription.upsert({
      where: { userId },
      create: {
        userId,
        plan: "monthly",
        status: "ACTIVE",
        purchaseToken,
        orderId: googleData.orderId,
        productId,
        expiresAt,
        acknowledgedAt: googleData.acknowledgementState === 1 ? new Date() : undefined,
      },
      update: {
        status: "ACTIVE",
        purchaseToken,
        orderId: googleData.orderId,
        productId,
        expiresAt,
        acknowledgedAt: new Date(),
      },
    });

    return { ok: true, subscription };
  }

  async getSubscription(userId: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { userId } });

    if (!sub) return { active: false, subscription: null };

    // Si expiró, actualizamos el estado
    if (sub.status === "ACTIVE" && sub.expiresAt && sub.expiresAt < new Date()) {
      const updated = await this.prisma.subscription.update({
        where: { userId },
        data: { status: "EXPIRED" },
      });
      return { active: false, subscription: updated };
    }

    return { active: sub.status === "ACTIVE", subscription: sub };
  }

  async refreshSubscription(userId: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { userId } });
    if (!sub?.purchaseToken || !sub.productId) {
      throw new BadRequestException("No hay suscripción activa para renovar");
    }

    const googleData = await this.verifyWithGoogle(sub.productId, sub.purchaseToken);
    const expiresAt = new Date(Number(googleData.expiryTimeMillis));
    const isActive = expiresAt > new Date() && googleData.paymentState === 1;

    const updated = await this.prisma.subscription.update({
      where: { userId },
      data: {
        status: isActive ? "ACTIVE" : "EXPIRED",
        expiresAt,
        orderId: googleData.orderId,
      },
    });

    return { active: updated.status === "ACTIVE", subscription: updated };
  }

  async cancelSubscription(userId: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { userId } });
    if (!sub) throw new BadRequestException("No hay suscripción activa");

    const updated = await this.prisma.subscription.update({
      where: { userId },
      data: { status: "CANCELLED" },
    });

    return { ok: true, subscription: updated };
  }

  async isActive(userId: string): Promise<boolean> {
    const sub = await this.prisma.subscription.findUnique({ where: { userId } });
    if (!sub) return false;
    if (sub.status !== "ACTIVE") return false;
    if (sub.expiresAt && sub.expiresAt < new Date()) return false;
    return true;
  }
}
