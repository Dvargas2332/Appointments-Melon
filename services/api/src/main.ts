import "dotenv/config";
import "reflect-metadata";
import { join } from "node:path";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./modules/app.module";
import { ZodExceptionFilter } from "./common/zod-exception.filter";

const bodyParser = require("body-parser");

function buildCorsOptions() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) return { origin: true, credentials: true };

  const allowed = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (!allowed.length) throw new Error("CORS_ORIGINS must be set in production");

  return {
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || allowed.includes(origin)) return cb(null, true);
      cb(new Error("CORS origin not allowed"));
    },
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  };
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const express = app.getHttpAdapter().getInstance();
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? (process.env.NODE_ENV === "production" ? 1 : 0));
  if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 3) {
    throw new Error("TRUST_PROXY_HOPS must be an integer between 0 and 3");
  }
  express.set("trust proxy", trustProxyHops);

  app.use(bodyParser.json({ limit: "256kb", strict: true }));
  app.use(bodyParser.urlencoded({ extended: false, limit: "64kb", parameterLimit: 100 }));
  app.useGlobalFilters(new ZodExceptionFilter());
  app.enableCors(buildCorsOptions());
  express.use(
    "/legal",
    require("express").static(join(__dirname, "..", "nginx", "legal"), {
      extensions: ["html"],
      redirect: false,
    }),
  );
  app.enableShutdownHooks();

  const port = Number(process.env.PORT || 3000);
  await app.listen(port, "0.0.0.0");
  console.log(`API running on port ${port} [${process.env.NODE_ENV ?? "development"}]`);
}

bootstrap().catch((err) => {
  console.error(err instanceof Error ? err.message : "API bootstrap failed");
  process.exit(1);
});
