// Crea usuarios demo únicamente para entornos temporales.
// Nunca ejecutar contra una base de producción.
const { PrismaClient } = require("@prisma/client");
const { hash } = require("bcryptjs");
require("dotenv").config();

if (process.env.NODE_ENV === "production") {
  throw new Error("El seed demo no puede ejecutarse en producción");
}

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
