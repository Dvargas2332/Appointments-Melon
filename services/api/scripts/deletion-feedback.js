/**
 * Lista los motivos que dejaron las personas al eliminar su cuenta.
 *
 * Uso (misma DATABASE_URL que la API):
 *   node scripts/deletion-feedback.js
 *
 * Nota: incluye el correo que tenía la cuenta. No lo compartas fuera del equipo.
 */
const { PrismaClient } = require("@prisma/client");
require("dotenv").config();

const prisma = new PrismaClient();

prisma.deletionFeedback
  .findMany({ orderBy: { createdAt: "desc" }, take: 200 })
  .then((rows) => {
    if (!rows.length) {
      console.log("Todavía no hay motivos de baja registrados.");
      return;
    }
    console.table(
      rows.map((row) => ({
        fecha: row.createdAt.toISOString().slice(0, 10),
        tipo: row.kind,
        correo: row.email,
        motivo: row.reason,
        comentario: row.comment ?? "",
      })),
    );
  })
  .finally(() => prisma.$disconnect());
