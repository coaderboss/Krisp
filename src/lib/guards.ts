import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { Role, Prisma } from "@prisma/client";
import { normalizeEmail } from "@/lib/security";

export interface PortalSessionContext {
  user: {
    id: string;
    email: string;
    name: string;
    role: Role;
    isApproved: boolean;
    attendanceCleared: boolean;
  };
}

/**
 * Centralized Zero-Trust Server Action & Route Guard.
 * Always verifies live DB role, approval, blacklist, and ACTIVE accountStatus.
 */
export async function requirePortalAccess(
  allowedRoles: readonly Role[] = ["CLUB_ADMIN", "EXECUTIVE"]
): Promise<PortalSessionContext> {
  const session = await auth();
  if (!session?.user?.email) {
    throw new Error("Unauthorized: Authentication required.");
  }

  const normalizedSessionEmail = normalizeEmail(session.user.email);
  const envAdminEmail = process.env.ADMIN_EMAIL ? normalizeEmail(process.env.ADMIN_EMAIL) : null;

  let dbUser = null;
  if (session.user.id && session.user.id !== "admin") {
    dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isApproved: true,
        isBlacklisted: true,
        accountStatus: true,
        attendanceCleared: true,
      },
    });
  }

  if (!dbUser) {
    dbUser = await prisma.user.findUnique({
      where: { email: normalizedSessionEmail },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isApproved: true,
        isBlacklisted: true,
        accountStatus: true,
        attendanceCleared: true,
      },
    });
  }

  // Bootstrap root admin record only if exact ADMIN_EMAIL matches
  if (!dbUser && envAdminEmail && normalizedSessionEmail === envAdminEmail) {
    dbUser = await prisma.user.upsert({
      where: { email: envAdminEmail },
      update: { role: "CLUB_ADMIN", isApproved: true, accountStatus: "ACTIVE", isBlacklisted: false },
      create: {
        email: envAdminEmail,
        name: session.user.name || "Supreme Admin",
        role: "CLUB_ADMIN",
        isApproved: true,
        isProfileComplete: true,
        emailVerified: new Date(),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isApproved: true,
        isBlacklisted: true,
        accountStatus: true,
        attendanceCleared: true,
      },
    });
  }

  if (!dbUser || dbUser.isBlacklisted || dbUser.accountStatus !== "ACTIVE") {
    throw new Error("Security Alert: Your account is suspended or deactivated.");
  }

  if (!allowedRoles.includes(dbUser.role)) {
    throw new Error("Security Alert: Insufficient privileges for this operation.");
  }

  if (dbUser.role === "EXECUTIVE" && !dbUser.isApproved) {
    throw new Error("Security Alert: Executive clearance is pending Supreme Admin approval.");
  }

  return {
    user: {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      isApproved: dbUser.isApproved,
      attendanceCleared: dbUser.attendanceCleared,
    },
  };
}

export async function requireAdminAccess(): Promise<PortalSessionContext> {
  return requirePortalAccess(["CLUB_ADMIN", "EXECUTIVE"]);
}

export async function requireSupremeAdminAccess(): Promise<PortalSessionContext> {
  return requirePortalAccess(["CLUB_ADMIN"]);
}

/**
 * Immutable Audit Logger — safely persists security/governance actions without breaking mutations on failure.
 */
export async function recordAuditLog(params: {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        actorEmail: params.actorEmail ?? null,
        actorRole: params.actorRole ?? null,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? null,
        metadata: params.metadata ? (params.metadata as Prisma.InputJsonValue) : undefined,
      },
    });
  } catch (err) {
    console.error("[AuditLog] Failed to record entry:", err);
  }
}
