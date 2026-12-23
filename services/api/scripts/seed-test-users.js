// Crea usuarios demo únicamente para entornos temporales.
// Nunca ejecutar contra una base de producción.
const { PrismaClient } = require("@prisma/client");
const { hash } = require("bcryptjs");
require("dotenv").config();

function validateDemoDatabaseTarget() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("El seed demo no puede ejecutarse en producción");
  }
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) throw new Error("DATABASE_URL es obligatoria para el seed demo");

  let databaseUrl;
  try {
    databaseUrl = new URL(rawUrl);
  } catch {
    throw new Error("DATABASE_URL debe ser una URL absoluta válida");
  }
  if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
    throw new Error("El seed demo solo admite conexiones PostgreSQL");
  }

  const hostname = databaseUrl.hostname.toLowerCase();
  const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  const remoteConfirmed =
    process.env.ALLOW_REMOTE_DEMO_SEED === "true" &&
    process.env.DEMO_SEED_DATABASE_HOST === hostname;
  if (!isLoopback && !remoteConfirmed) {
    throw new Error(
      "Confirma explícitamente la base demo remota con ALLOW_REMOTE_DEMO_SEED=true y DEMO_SEED_DATABASE_HOST igual al host de DATABASE_URL",
    );
  }
}

validateDemoDatabaseTarget();

const prisma = new PrismaClient();
const DEMO_PASSWORD = "Demo1234!";

async function upsertBusinessUser(passwordHash) {
  return prisma.userBusiness.upsert({
    where: { email: "admin@melon.test" },
    update: {
      name: "admin",
      password: passwordHash,
      role: "BUSINESS_OWNER",
      termsAcceptedAt: new Date(),
    },
    create: {
      name: "admin",
      email: "admin@melon.test",
      password: passwordHash,
      role: "BUSINESS_OWNER",
      termsAcceptedAt: new Date(),
    },
  });
}

async function upsertClientUser(passwordHash) {
  return prisma.userClient.upsert({
    where: { email: "cliente@melon.test" },
    update: {
      name: "cliente",
      password: passwordHash,
      termsAcceptedAt: new Date(),
    },
    create: {
      name: "cliente",
      email: "cliente@melon.test",
      password: passwordHash,
      termsAcceptedAt: new Date(),
    },
  });
}

async function main() {
  const passwordHash = await hash(DEMO_PASSWORD, 12);
  const admin = await upsertBusinessUser(passwordHash);
  const client = await upsertClientUser(passwordHash);
  console.log("Usuarios demo listos:");
  console.log({
    admin: { id: admin.id, email: admin.email, role: admin.role },
    client: { id: client.id, email: client.email },
    password: DEMO_PASSWORD,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => prisma.$disconnect());
