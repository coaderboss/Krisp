"use server";

import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { recordAuditLog, requireSupremeAdminAccess } from "@/lib/guards";
import { normalizeEmail } from "@/lib/security";

// 1A. Fast Team Counts (for AdminDashboardPage nav badges without loading all user rows)
export async function getTeamSummaryCounts() {
  await requireSupremeAdminAccess();
  try {
    const [activeCount, pendingCount, totalCount] = await Promise.all([
      prisma.user.count({
        where: {
          OR: [{ role: "CLUB_ADMIN" }, { role: "EXECUTIVE", isApproved: true }],
        },
      }),
      prisma.user.count({ where: { role: "EXECUTIVE", isApproved: false } }),
      prisma.user.count(),
    ]);
    return { success: true, data: { activeCount, pendingCount, totalCount } };
  } catch {
    return { error: "Failed to compute team counts." };
  }
}

// 1B. Server-Side Paginated Team Directory (Handles 10,000+ users cleanly)
export async function fetchTeamDirectoryPage(options?: {
  page?: number;
  pageSize?: number;
  search?: string;
  tab?: "ACTIVE" | "PENDING" | "ALL";
}) {
  await requireSupremeAdminAccess();
  try {
    const page = Math.max(1, Math.floor(options?.page || 1));
    const pageSize = Math.min(100, Math.max(5, Math.floor(options?.pageSize || 20)));
    const search = (options?.search || "").trim();
    const tab = options?.tab || "ACTIVE";

    const tabWhere: Prisma.UserWhereInput =
      tab === "ACTIVE"
        ? { OR: [{ role: "CLUB_ADMIN" }, { role: "EXECUTIVE", isApproved: true }] }
        : tab === "PENDING"
        ? { role: "EXECUTIVE", isApproved: false }
        : {};

    const searchWhere: Prisma.UserWhereInput = search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { rollNumber: { contains: search, mode: "insensitive" } },
            { department: { contains: search, mode: "insensitive" } },
          ],
        }
      : {};

    const where: Prisma.UserWhereInput =
      Object.keys(tabWhere).length > 0 && Object.keys(searchWhere).length > 0
        ? { AND: [tabWhere, searchWhere] }
        : Object.keys(tabWhere).length > 0
        ? tabWhere
        : searchWhere;

    const [users, filteredCount, activeCount, pendingCount, totalCount] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isApproved: true,
          createdAt: true,
          isBlacklisted: true,
          accountStatus: true,
          rollNumber: true,
          department: true,
        },
      }),
      prisma.user.count({ where }),
      prisma.user.count({
        where: { OR: [{ role: "CLUB_ADMIN" }, { role: "EXECUTIVE", isApproved: true }] },
      }),
      prisma.user.count({ where: { role: "EXECUTIVE", isApproved: false } }),
      prisma.user.count(),
    ]);

    return {
      success: true,
      data: users,
      meta: {
        page,
        pageSize,
        filteredCount,
        totalPages: Math.ceil(filteredCount / pageSize) || 1,
        counts: { activeCount, pendingCount, totalCount },
      },
    };
  } catch {
    return { error: "Failed to fetch paginated directory." };
  }
}

// 1C. Backwards-compatible Team Fetch (bounded to 250 recent records)
export async function fetchTeamData() {
  await requireSupremeAdminAccess();
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 250,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isApproved: true,
        createdAt: true,
        isBlacklisted: true,
        accountStatus: true,
      },
    });
    return { success: true, data: users };
  } catch {
    return { error: "Failed to fetch user database." };
  }
}

// 2. Change User Role & Approval Status
export async function changeUserAccess(
  userId: string,
  newRole: "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN",
  isApproved: boolean
) {
  const ctx = await requireSupremeAdminAccess();
  try {
    if (userId === ctx.user.id && newRole !== "CLUB_ADMIN") {
      return { error: "Security Alert: You cannot remove your own administrator rights." };
    }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, role: true },
    });
    if (!target) {
      return { error: "User record not found." };
    }

    const envAdminEmail = process.env.ADMIN_EMAIL ? normalizeEmail(process.env.ADMIN_EMAIL) : "";
    if (envAdminEmail && normalizeEmail(target.email) === envAdminEmail && newRole !== "CLUB_ADMIN") {
      return { error: "Security Alert: Root administrator role cannot be altered." };
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        role: newRole,
        isApproved,
        ...(newRole === "STUDENT" ? { attendanceCleared: false } : {}),
      },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "USER_ACCESS_UPDATED",
      targetType: "User",
      targetId: userId,
      metadata: {
        targetEmail: target.email,
        previousRole: target.role,
        newRole,
        isApproved,
      },
    });

    revalidatePath("/admin");
    return { success: true, message: "User access updated successfully." };
  } catch {
    return { error: "Failed to update user access." };
  }
}
