import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Invalidate cached dev Prisma client if newer models (auditLog, notification, submissionTag) are missing
if (
  globalForPrisma.prisma &&
  (
    !(globalForPrisma.prisma as unknown as Record<string, unknown>).submissionTag ||
    !(globalForPrisma.prisma as unknown as Record<string, unknown>).auditLog ||
    !(globalForPrisma.prisma as unknown as Record<string, unknown>).notification
  )
) {
  try {
    globalForPrisma.prisma.$disconnect?.().catch(() => {});
  } catch {
    // ignore disconnect errors during hot reload
  }
  globalForPrisma.prisma = undefined;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export default prisma;
