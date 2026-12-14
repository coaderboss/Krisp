"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { broadcastToRole } from "@/lib/push";
import { enforceActionRateLimit } from "@/lib/ratelimit";
import { recordAuditLog, requireAdminAccess } from "@/lib/guards";

export async function createAttendanceSession(data: {
  title: string;
  date: Date;
  type: "MANUAL" | "TIMER";
  mode: "QR" | "CODE";
  durationMins?: number;
}) {
  let ctx;
  try {
    ctx = await requireAdminAccess();
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Unauthorized" };
  }

  if (ctx.user.role === "EXECUTIVE" && !ctx.user.attendanceCleared) {
    return { error: "Clearance Required: Request Live Attendance clearance from Supreme Admin first." };
  }

  const cleanTitle = (data.title || "").trim();
  if (!cleanTitle) {
    return { error: "Session title is required." };
  }

  // Cryptographically Secure Randomization (CWE-330)
  const secretCode = data.mode === "CODE" ? crypto.randomBytes(4).toString("hex").toUpperCase() : null;
  const qrPayload = data.mode === "QR" ? `AUTH_${crypto.randomBytes(16).toString("hex")}_${Date.now()}` : null;

  let deadline: Date | null = null;
  if (data.type === "TIMER") {
    const mins = Number(data.durationMins);
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) {
      return { error: "Timer duration must be between 1 and 1440 minutes." };
    }
    deadline = new Date(Date.now() + mins * 60000);
  }

  try {
    await prisma.attendanceSession.updateMany({ where: { isActive: true }, data: { isActive: false } });

    const session = await prisma.attendanceSession.create({
      data: {
        title: cleanTitle.slice(0, 140),
        date: data.date,
        type: data.type,
        mode: data.mode,
        deadline,
        secretCode,
        qrPayload,
        isActive: true,
      },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "ATTENDANCE_SESSION_STARTED",
      targetType: "AttendanceSession",
      targetId: session.id,
      metadata: { title: session.title, mode: session.mode, type: session.type },
    });

    broadcastToRole("STUDENT", {
      title: "⚡ Live Attendance Terminal Active!",
      body: `Attendance is now live for '${cleanTitle}'. Open your portal to scan QR or enter code.`,
      url: "/dashboard",
    }).catch((err) => console.error("[Push] Attendance launch broadcast failed:", err));

    revalidatePath("/admin");
    return { success: true, data: session };
  } catch {
    return { error: "Failed to create session." };
  }
}

export async function getLiveAdminSession() {
  await requireAdminAccess();
  const session = await prisma.attendanceSession.findFirst({
    where: { isActive: true },
    select: {
      id: true,
      title: true,
      type: true,
      mode: true,
      deadline: true,
      secretCode: true,
      qrPayload: true,
      isActive: true,
      _count: { select: { records: true } },
    },
  });

  const formattedSession = session ? { ...session, records: { length: session._count.records } } : null;

  if (formattedSession && formattedSession.type === "TIMER" && formattedSession.deadline && new Date() > formattedSession.deadline) {
    await prisma.attendanceSession.update({ where: { id: formattedSession.id }, data: { isActive: false } });
    return { success: true, data: null };
  }

  return { success: true, data: formattedSession };
}

export async function stopSession(id: string) {
  const ctx = await requireAdminAccess();
  if (ctx.user.role === "EXECUTIVE" && !ctx.user.attendanceCleared) {
    return { error: "Clearance Required: Unauthorized to stop attendance session." };
  }
  await prisma.attendanceSession.update({ where: { id }, data: { isActive: false } });
  await recordAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    action: "ATTENDANCE_SESSION_STOPPED",
    targetType: "AttendanceSession",
    targetId: id,
  });
  revalidatePath("/admin");
  return { success: true };
}

export async function getActiveSessionForStudent() {
  const session = await prisma.attendanceSession.findFirst({
    where: { isActive: true },
    select: { id: true, title: true, mode: true, type: true, deadline: true },
  });

  if (session && session.type === "TIMER" && session.deadline && new Date() > session.deadline) {
    await prisma.attendanceSession.update({ where: { id: session.id }, data: { isActive: false } });
    return { error: "Session expired." };
  }

  return { success: true, data: session };
}

// In-Memory short cache for high-concurrency check-ins
interface CachedAttSession {
  id: string;
  isActive: boolean;
  type: "MANUAL" | "TIMER";
  mode: "QR" | "CODE";
  deadline: Date | null;
  secretCode: string | null;
  qrPayload: string | null;
}
let cachedSession: CachedAttSession | null = null;
let sessionCacheTime = 0;

export async function markStudentAttendance(sessionId: string, payload: string) {
  const authSession = await auth();
  if (!authSession?.user?.id) return { error: "Authentication required." };
  const userId = authSession.user.id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isBlacklisted: true, accountStatus: true },
  });
  if (user?.isBlacklisted || user?.accountStatus !== "ACTIVE") {
    return { error: "Your account is suspended. You cannot mark attendance." };
  }

  const rateLimitCheck = await enforceActionRateLimit(`att_${userId}`, 6, 60);
  if (!rateLimitCheck.success) {
    return { error: rateLimitCheck.error };
  }

  const now = Date.now();
  if (!cachedSession || cachedSession.id !== sessionId || now - sessionCacheTime > 5000) {
    cachedSession = await prisma.attendanceSession.findUnique({ where: { id: sessionId } });
    sessionCacheTime = now;
  }
  const session = cachedSession;

  if (!session) return { error: "Session not found." };
  if (!session.isActive) return { error: "This attendance session has ended." };
  if (session.type === "TIMER" && session.deadline && new Date() > session.deadline) {
    return { error: "Time is up! Attendance is closed." };
  }

  if (session.mode === "CODE" && session.secretCode !== payload.trim().toUpperCase()) {
    return { error: "Invalid attendance code." };
  }
  if (session.mode === "QR" && session.qrPayload !== payload.trim()) {
    return { error: "Invalid or expired QR code." };
  }

  try {
    await prisma.attendanceRecord.create({
      data: { sessionId, userId },
    });
    revalidatePath("/dashboard");
    return { success: true, message: "Attendance Marked Successfully!" };
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code;
    if (code === "P2002") return { error: "Your attendance is already marked for this session." };
    return { error: "Failed to mark attendance." };
  }
}

export async function getPastSessions(options?: { page?: number; pageSize?: number; search?: string }) {
  await requireAdminAccess();
  const page = Math.max(1, Math.floor(options?.page || 1));
  const pageSize = Math.min(50, Math.max(6, Math.floor(options?.pageSize || 12)));
  const search = (options?.search || "").trim();

  const where = search
    ? { isActive: false, title: { contains: search, mode: "insensitive" as const } }
    : { isActive: false };

  const [sessions, totalCount] = await Promise.all([
    prisma.attendanceSession.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        _count: { select: { records: true } },
      },
    }),
    prisma.attendanceSession.count({ where }),
  ]);

  return {
    success: true,
    data: sessions,
    meta: {
      page,
      pageSize,
      totalCount,
      totalPages: Math.ceil(totalCount / pageSize) || 1,
    },
  };
}

export async function getSessionRecords(sessionId: string) {
  await requireAdminAccess();
  const records = await prisma.attendanceRecord.findMany({
    where: { sessionId },
    include: {
      user: { select: { name: true, rollNumber: true, department: true, college: true, email: true } },
    },
    orderBy: { markedAt: "asc" },
  });
  return { success: true, data: records };
}

export async function deleteSession(sessionId: string) {
  const ctx = await requireAdminAccess();
  if (ctx.user.role === "EXECUTIVE" && !ctx.user.attendanceCleared) {
    return { error: "Clearance Required: Unauthorized to delete attendance sessions." };
  }
  try {
    const session = await prisma.attendanceSession.findUnique({
      where: { id: sessionId },
      include: { _count: { select: { records: true } } },
    });

    if (!session) return { error: "Session not found." };
    if (session._count.records > 0) return { error: "Cannot delete a session that has attendance records." };

    await prisma.attendanceSession.delete({
      where: { id: sessionId },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "ATTENDANCE_SESSION_DELETED",
      targetType: "AttendanceSession",
      targetId: sessionId,
    });

    revalidatePath("/admin");
    return { success: true, message: "Empty session deleted permanently." };
  } catch {
    return { error: "Failed to delete session." };
  }
}

export async function reactivateSession(sessionId: string) {
  const ctx = await requireAdminAccess();
  if (ctx.user.role === "EXECUTIVE" && !ctx.user.attendanceCleared) {
    return { error: "Clearance Required: Unauthorized to reactivate sessions." };
  }
  try {
    await prisma.attendanceSession.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    });

    const session = await prisma.attendanceSession.findUnique({ where: { id: sessionId } });
    if (!session) return { error: "Session not found." };

    let newDeadline = session.deadline;
    if (session.type === "TIMER") {
      newDeadline = new Date(Date.now() + 5 * 60000);
    }

    await prisma.attendanceSession.update({
      where: { id: sessionId },
      data: { isActive: true, deadline: newDeadline },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "ATTENDANCE_SESSION_REACTIVATED",
      targetType: "AttendanceSession",
      targetId: sessionId,
    });

    revalidatePath("/admin");
    return { success: true, message: "Session reactivated successfully!" };
  } catch {
    return { error: "Failed to reactivate session." };
  }
}
