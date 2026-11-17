import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// 🟢 FIX: Invalidate cached Prisma instance if newer models (like submissionTag) are missing
if (globalForPrisma.prisma && !(globalForPrisma.prisma as any).submissionTag) {
  try {
    (globalForPrisma.prisma as any).$disconnect?.().catch(() => {});
  } catch (e) {}
  globalForPrisma.prisma = undefined;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export default prisma;

