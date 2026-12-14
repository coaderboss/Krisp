"use server";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { AppStatus, Prisma, TagColor } from "@prisma/client";
import { randomBytes } from "crypto";
import { sendClubEmail } from "@/lib/mail";
import {
  buildBrandedEmailHtml,
  formatBodyInputToFragment,
  type EmailDispatchStyleOptions,
  type EmailTemplatePreset,
} from "@/lib/emailTemplates";
import { sendPushNotification, broadcastToRole, broadcastToAll } from "@/lib/push";
import { consumeDailyQuota, enforceActionRateLimit, getDailyQuotaUsage } from "@/lib/ratelimit";
import { getDriveStorageUsage } from "@/lib/gdrive";
import { recordAuditLog, requireAdminAccess, requireSupremeAdminAccess } from "@/lib/guards";
import { escapeHtml, isValidEmail, normalizeEmail, sanitizeExternalUrl, sanitizeHtmlContent, verifyResponseIntegrityHash } from "@/lib/security";

function serializeJsonField(val: unknown): string {
  if (typeof val === "string") return val;
  try {
    return JSON.stringify(val ?? {});
  } catch {
    return "{}";
  }
}

// 1. Get or Create Current Active Weekly Slot
export async function getOrCreateCurrentSlot() {
  await requireAdminAccess();
  const now = new Date();

  const slotInclude = {
    selectedTrainees: {
      select: {
        id: true,
        formId: true,
        userId: true,
        topicSummary: true,
        status: true,
        submittedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            rollNumber: true,
            department: true,
            college: true,
          },
        },
      },
    },
  };

  let slot = await prisma.weeklySlot.findFirst({
    where: { isPublished: true },
    include: slotInclude,
    orderBy: { weekStartDate: "desc" },
  });

  if (!slot) {
    slot = await prisma.weeklySlot.findFirst({
      include: slotInclude,
      orderBy: { weekStartDate: "desc" },
    });
  }

  if (!slot) {
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    slot = await prisma.weeklySlot.create({
      data: {
        weekStartDate: now,
        weekEndDate: nextWeek,
        theme: "Cybersecurity Fundamentals & Threat Vectors",
        isPublished: false,
      },
      include: slotInclude,
    });
  }

  return {
    ...slot,
    selectedTrainees: slot.selectedTrainees.map((t) => ({
      ...t,
      topicInterested: t.topicSummary || "Bulletin Core",
    })),
  };
}

// 2. Auto-Queue (Batch O(1) Update & Dynamic Capacity)
export async function runAutoQueue(slotId: string) {
  await requireAdminAccess();

  const slot = await prisma.weeklySlot.findUnique({
    where: { id: slotId },
    select: {
      id: true,
      maxPresenters: true,
      _count: { select: { selectedTrainees: true } },
    },
  });

  if (!slot) return { error: "Weekly slot could not be found." };

  const maxLimit = slot.maxPresenters || 2;
  const currentCount = slot._count.selectedTrainees;
  const needed = maxLimit - currentCount;

  if (needed <= 0) {
    return { error: `This slot has already reached the maximum capacity of ${maxLimit} presenters.` };
  }

  const waitingApps = await prisma.formResponse.findMany({
    where: {
      status: "WAITING",
      form: { isMaster: true },
    },
    orderBy: { submittedAt: "asc" },
    take: needed,
    select: { id: true },
  });

  if (waitingApps.length === 0) {
    return { error: "No waiting applications found in the enrollment queue." };
  }

  const idsToShortlist = waitingApps.map((a) => a.id);
  await prisma.formResponse.updateMany({
    where: { id: { in: idsToShortlist }, status: "WAITING" },
    data: {
      status: "SHORTLISTED",
      weeklySlotId: slotId,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { success: true, count: idsToShortlist.length };
}

// 3. Manual Pick / Remove Student (Transaction Safe & Race Condition Proof)
export async function toggleStudentSelection(applicationId: string, slotId: string) {
  await requireAdminAccess();

  try {
    return await prisma.$transaction(async (tx) => {
      const [app, slot] = await Promise.all([
        tx.formResponse.findUnique({ where: { id: applicationId } }),
        tx.weeklySlot.findUnique({ where: { id: slotId }, select: { id: true, maxPresenters: true } }),
      ]);

      if (!app) throw new Error("Application record could not be found.");
      if (!slot) throw new Error("Active weekly slot could not be found.");

      if (app.weeklySlotId === slotId) {
        const newStatus = (app.status === "COMPLETED" || app.status === "REJECTED") ? app.status : "WAITING";

        await tx.formResponse.update({
          where: { id: applicationId },
          data: { weeklySlotId: null, status: newStatus },
        });
        return { success: true, message: "Slot allocation revoked." };
      } else {
        const maxLimit = slot.maxPresenters || 2;
        const count = await tx.formResponse.count({ where: { weeklySlotId: slotId } });
        if (count >= maxLimit) {
          throw new Error(`This slot is already full (Maximum ${maxLimit} presenters allowed).`);
        }

        await tx.formResponse.update({
          where: { id: applicationId },
          data: { weeklySlotId: slotId, status: "SHORTLISTED" },
        });
        return { success: true, message: "Candidate successfully assigned to slot." };
      }
    }, {
      maxWait: 5000,
      timeout: 10000,
      isolationLevel: "Serializable",
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Toggle Selection Error:", msg);
    return { error: msg || "Database error occurred during slot assignment." };
  } finally {
    revalidatePath("/admin");
    revalidatePath("/executive/dashboard");
  }
}

// 4. Update Status (Automatic slot ejection on Graduation / Rejection)
export async function updateApplicationStatus(applicationId: string, status: AppStatus) {
  const ctx = await requireAdminAccess();

  try {
    const isFinished = status === "COMPLETED" || status === "REJECTED";

    const updated = await prisma.formResponse.update({
      where: { id: applicationId },
      data: {
        status,
        weeklySlotId: isFinished ? null : undefined,
      },
      select: { userId: true },
    });

    // 🟢 PUSH NOTIFICATION TRIGGER: Notify candidate in real time
    if (updated?.userId) {
      let notifTitle = "📋 Application Status Updated";
      let notifBody = `Your application status has been moved to ${status}.`;

      if (status === "SHORTLISTED") {
        notifTitle = "🎉 Application Shortlisted!";
        notifBody = "Congratulations! You have been shortlisted for the Cyber Bulletin editorial round.";
      } else if (status === "SCREENING_DONE") {
        notifTitle = "🎙️ Screening Complete / Slot Assigned!";
        notifBody = "Your editorial interview screening is complete. Check your Student Portal for briefing details.";
      } else if (status === "COMPLETED") {
        notifTitle = "🏆 Bulletin Episode Completed!";
        notifBody = "Your session recording has been finalized and recorded. Thank you for contributing!";
      }

      sendPushNotification(updated.userId, {
        title: notifTitle,
        body: notifBody,
        url: "/dashboard"
      }).catch(err => console.error("[Push] Status push notification failed:", err));
    }

    revalidatePath("/admin");
    revalidatePath("/");

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "SUBMISSION_STATUS_CHANGED",
      targetType: "FormResponse",
      targetId: applicationId,
      metadata: { status },
    });

    return { success: true };
  } catch {
    return { success: false, error: "Failed to update status." };
  }
}

// 4b. Global Media Engine (SPA Integration)
export async function getGlobalMedia() {
  await requireAdminAccess();
  const settings = await prisma.clubSettings.findUnique({ where: { id: "global" } });
  return {
    success: true,
    data: {
      title: settings?.mediaTitle || "Featured Cyber Bulletin Episode",
      limit: settings?.mediaLimit || 1,
      urls: settings?.mediaUrls || "[]",
    },
  };
}

export async function updateGlobalMedia(mediaTitle: string, mediaLimit: number, mediaUrls: string) {
  const ctx = await requireAdminAccess();
  try {
    let validatedUrlsJson = "[]";
    try {
      const parsed = JSON.parse(mediaUrls);
      if (!Array.isArray(parsed)) return { error: "Media URLs payload must be a JSON array." };
      const cleaned = parsed
        .map((item: unknown) => {
          const obj = item && typeof item === "object" ? (item as { url?: unknown; title?: unknown }) : null;
          const rawUrl = typeof item === "string" ? item : typeof obj?.url === "string" ? obj.url : "";
          const safeUrl = sanitizeExternalUrl(rawUrl, {
            allowedHostSuffixes: ["instagram.com", "youtube.com", "youtu.be"],
          });
          if (!safeUrl) return null;
          return typeof item === "string"
            ? safeUrl
            : { ...(obj || {}), url: safeUrl, title: String(obj?.title || "").slice(0, 120) };
        })
        .filter(Boolean);
      validatedUrlsJson = JSON.stringify(cleaned);
    } catch {
      return { error: "Invalid Media URLs JSON format." };
    }

    await prisma.clubSettings.upsert({
      where: { id: "global" },
      update: { mediaTitle: mediaTitle.trim().slice(0, 140), mediaLimit, mediaUrls: validatedUrlsJson },
      create: { id: "global", mediaTitle: mediaTitle.trim().slice(0, 140), mediaLimit, mediaUrls: validatedUrlsJson },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "GLOBAL_MEDIA_UPDATED",
      targetType: "ClubSettings",
      targetId: "global",
    });

    revalidatePath("/");
    return { success: true, message: "Homepage Media Engine updated & published successfully!" };
  } catch {
    return { error: "Failed to publish media settings." };
  }
}

// 5. Toggle Publish
export async function toggleSlotPublish(slotId: string, isPublished: boolean) {
  const ctx = await requireSupremeAdminAccess();

  await prisma.weeklySlot.update({
    where: { id: slotId },
    data: { isPublished },
  });

  await recordAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    action: isPublished ? "SLOT_PUBLISHED" : "SLOT_UNPUBLISHED",
    targetType: "WeeklySlot",
    targetId: slotId,
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { success: true };
}

// 6. Update Slot Theme
export async function updateSlotTheme(slotId: string, theme: string) {
  const ctx = await requireSupremeAdminAccess();

  await prisma.weeklySlot.update({
    where: { id: slotId },
    data: { theme: theme.trim().slice(0, 200) },
  });

  await recordAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    action: "SLOT_THEME_UPDATED",
    targetType: "WeeklySlot",
    targetId: slotId,
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { success: true };
}

function composeStyledClubEmail(opts: {
  title: string;
  rawBody: string;
  styleOpts?: EmailDispatchStyleOptions;
  defaultPreset: EmailTemplatePreset;
  defaultBadge: string;
  highlightRows?: { label: string; value: string }[];
  fallbackCtaUrl?: string;
}): string {
  const formattedFragment = formatBodyInputToFragment(opts.rawBody);
  const sanitizedInner = sanitizeHtmlContent(formattedFragment);
  const customCta = opts.styleOpts?.ctaUrl ? sanitizeExternalUrl(opts.styleOpts.ctaUrl) : "";
  const resolvedCtaUrl = customCta || opts.fallbackCtaUrl || "";
  const resolvedCtaLabel = opts.styleOpts?.ctaLabel?.trim() || (resolvedCtaUrl ? "Open Club Portal" : undefined);

  return buildBrandedEmailHtml({
    preset: opts.styleOpts?.preset || opts.defaultPreset,
    badgeText: opts.styleOpts?.badgeText?.trim() || opts.defaultBadge,
    title: opts.title,
    subtitle: opts.styleOpts?.subtitle?.trim() || undefined,
    preheader: opts.title,
    bodyHtml: sanitizedInner,
    highlightRows: opts.highlightRows,
    ctaLabel: resolvedCtaLabel,
    ctaUrl: resolvedCtaUrl || undefined,
  });
}

// 7. Dispatch Editable Screening Invites (Sanitized + Pooled + Branded)
export async function sendInvitesToShortlisted(
  slotId: string,
  customHtmlTemplate: string,
  customSubject?: string,
  styleOpts?: EmailDispatchStyleOptions
) {
  const ctx = await requireAdminAccess();

  const rl = await enforceActionRateLimit(`mail_invites_${ctx.user.id}`, 10, 60);
  if (!rl.success) return { error: rl.error };

  const slot = await prisma.weeklySlot.findUnique({
    where: { id: slotId },
    include: {
      selectedTrainees: {
        select: {
          topicSummary: true,
          user: { select: { email: true, name: true } },
        },
      },
    },
  });

  if (!slot || slot.selectedTrainees.length === 0) {
    return { error: "No shortlisted presenters found in the active slot." };
  }

  const validTrainees = slot.selectedTrainees.filter((t) => isValidEmail(t.user.email));
  if (validTrainees.length === 0) {
    return { error: "No valid student email addresses found in the active slot." };
  }

  const quota = await consumeDailyQuota("gmail_daily", validTrainees.length, 480);
  if (!quota.allowed) {
    return {
      error: `Daily Gmail SMTP Quota Alert: ${quota.used}/${quota.limit} sent today (${quota.remaining} remaining). Wait until UTC midnight reset.`,
    };
  }

  const emailsSent: string[] = [];
  const failedEmails: string[] = [];
  const portalUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/dashboard`;
  const formattedDate = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const mailSubject = (customSubject?.trim() || "Cyber Bulletin Screening Invitation — Shortlisted Presenter").slice(0, 200);

  for (const trainee of validTrainees) {
    const studentEmail = trainee.user.email;
    const studentName = escapeHtml(trainee.user.name);
    const topic = escapeHtml(trainee.topicSummary || "Bulletin Core");

    const interpolated = customHtmlTemplate
      .replace(/{{name}}/g, studentName)
      .replace(/{{topic}}/g, topic)
      .replace(/{{date}}/g, escapeHtml(formattedDate))
      .replace(/{{portal_url}}/g, portalUrl);

    const brandedHtml = composeStyledClubEmail({
      title: mailSubject,
      rawBody: interpolated,
      styleOpts,
      defaultPreset: "OFFICIAL_INVITE",
      defaultBadge: "Official Invitation",
      highlightRows: [
        { label: "Presenter", value: trainee.user.name },
        { label: "Topic", value: trainee.topicSummary || "Bulletin Core" },
        { label: "Issued On", value: formattedDate },
      ],
      fallbackCtaUrl: portalUrl,
    });

    try {
      await sendClubEmail({
        to: normalizeEmail(studentEmail),
        subject: mailSubject,
        html: brandedHtml,
      });
      emailsSent.push(studentEmail);
    } catch (err) {
      failedEmails.push(studentEmail);
      console.error("Nodemailer delivery failed for:", studentEmail, err);
    }
  }

  await recordAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    action: "SCREENING_INVITES_SENT",
    targetType: "WeeklySlot",
    targetId: slotId,
    metadata: { count: emailsSent.length, failedCount: failedEmails.length },
  });

  return {
    success: true,
    count: emailsSent.length,
    failedCount: failedEmails.length,
    message: failedEmails.length > 0
      ? `Dispatched ${emailsSent.length} invitation(s); ${failedEmails.length} delivery failure(s) logged.`
      : `Personalized screening invitations successfully dispatched to ${emailsSent.length} candidate(s).`,
  };
}

// 8. Dispatch Mass Emails (Strict Email Validation, Capped, Quota-Guarded, Sanitized & Branded)
export async function sendMassEmails(
  recipients: { name: string; email: string }[],
  subject: string,
  customHtmlTemplate: string,
  styleOpts?: EmailDispatchStyleOptions
) {
  const ctx = await requireAdminAccess();

  const rl = await enforceActionRateLimit(`mail_mass_${ctx.user.id}`, 5, 120);
  if (!rl.success) return { error: rl.error };

  if (!recipients || recipients.length === 0) return { error: "No recipients provided." };
  if (recipients.length > 200) return { error: "Batch limit exceeded: Maximum 200 recipients per broadcast." };

  const cleanSubject = (subject || "").trim().slice(0, 200);
  if (!cleanSubject) return { error: "Email subject is required." };

  const validRecipients = recipients.filter((p) => p.email && p.name && isValidEmail(p.email));
  if (validRecipients.length === 0) {
    return { error: "No valid recipient email + name pairs provided." };
  }

  const quota = await consumeDailyQuota("gmail_daily", validRecipients.length, 480);
  if (!quota.allowed) {
    return {
      error: `Daily Gmail SMTP Quota Guard: ${quota.used}/${quota.limit} used today (${quota.remaining} remaining). Reduce batch size or wait for daily reset.`,
    };
  }

  const portalUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/dashboard`;
  const formattedDate = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  let successCount = 0;
  let failedCount = 0;

  for (const person of validRecipients) {
    const safeName = escapeHtml(person.name);
    const interpolated = customHtmlTemplate
      .replace(/{{name}}/g, safeName)
      .replace(/{{date}}/g, escapeHtml(formattedDate))
      .replace(/{{portal_url}}/g, portalUrl);

    const brandedHtml = composeStyledClubEmail({
      title: cleanSubject,
      rawBody: interpolated,
      styleOpts,
      defaultPreset: "ANNOUNCEMENT",
      defaultBadge: "Club Broadcast",
      fallbackCtaUrl: styleOpts?.ctaLabel ? portalUrl : undefined,
    });

    try {
      await sendClubEmail({
        to: normalizeEmail(person.email),
        subject: cleanSubject,
        html: brandedHtml,
      });
      successCount++;
    } catch (err) {
      failedCount++;
      console.error("Mass email failure for:", person.email, err);
    }
  }

  await recordAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    action: "MASS_EMAIL_BROADCAST_SENT",
    targetType: "Email",
    metadata: { recipientCount: successCount, failedCount, subject: cleanSubject },
  });

  return {
    success: true,
    message: failedCount > 0
      ? `Mass email broadcast reached ${successCount} recipient(s); ${failedCount} delivery failure(s) logged.`
      : `Mass email broadcast completed. Successfully reached ${successCount} recipient(s).`,
  };
}

// 9. Dispatch Single Direct Email
export async function sendDirectEmail(
  email: string,
  subject: string,
  htmlBody: string,
  styleOpts?: EmailDispatchStyleOptions
) {
  const ctx = await requireAdminAccess();

  const rl = await enforceActionRateLimit(`mail_direct_${ctx.user.id}`, 15, 60);
  if (!rl.success) return { error: rl.error };

  if (!isValidEmail(email)) {
    return { error: "Invalid recipient email address." };
  }

  const cleanSubject = (subject || "").trim().slice(0, 200);
  if (!cleanSubject) return { error: "Subject is required." };

  const quota = await consumeDailyQuota("gmail_daily", 1, 480);
  if (!quota.allowed) {
    return {
      error: `Daily Gmail SMTP Quota reached (${quota.used}/${quota.limit}). Try again after UTC reset.`,
    };
  }

  const portalUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/dashboard`;
  const brandedHtml = composeStyledClubEmail({
    title: cleanSubject,
    rawBody: htmlBody,
    styleOpts,
    defaultPreset: "EXECUTIVE_NOTE",
    defaultBadge: "Executive Note",
    fallbackCtaUrl: styleOpts?.ctaLabel ? portalUrl : undefined,
  });

  try {
    await sendClubEmail({
      to: normalizeEmail(email),
      subject: cleanSubject,
      html: brandedHtml,
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "DIRECT_EMAIL_SENT",
      targetType: "Email",
      metadata: { to: normalizeEmail(email), subject: cleanSubject },
    });

    return { success: true, message: "Direct communication dispatched successfully." };
  } catch {
    return { error: "Failed to dispatch the email. Please verify the SMTP configuration." };
  }
}

// 10. Fetch ALL Unified Submissions (Zero Dual-Table Joins / Zero Auto-Healing Hacks)
export async function fetchAllApplications() {
  await requireAdminAccess();
  try {
    const responses = await prisma.formResponse.findMany({
      select: {
        id: true,
        userId: true,
        formId: true,
        topicSummary: true,
        answers: true,
        highlightedData: true,
        status: true,
        submittedAt: true,
        weeklySlotId: true,
        form: {
          select: { title: true, isMaster: true },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            rollNumber: true,
            college: true,
            department: true,
          },
        },
      },
      orderBy: { submittedAt: "desc" },
    });

    const unifiedData = responses.map((res) => ({
      id: res.id,
      userId: res.userId,
      formId: res.formId,
      user: res.user,
      topicInterested: res.topicSummary || res.form?.title || "Not Selected",
      dynamicData: serializeJsonField(res.answers),
      highlightedData: res.highlightedData ? serializeJsonField(res.highlightedData) : null,
      status: res.status,
      appliedAt: res.submittedAt,
      weeklySlotId: res.weeklySlotId,
    }));

    return { success: true, data: unifiedData };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Vault Fetch CRASH DETAILS:", msg);
    return { error: "Failed to fetch applications from the data vault." };
  }
}

// ==========================================
// HIGH-SPEED SERVER-PAGINATED VAULT SUBMISSIONS ACTION
// Unified single-table query + Exec Vault Guard + Indexed FK tag aggregation
// ==========================================
export interface VaultQueryOptions {
  page?: number;
  pageSize?: number;
  search?: string;
  tagFilter?: "ALL" | "GREEN" | "YELLOW" | "RED" | "UNTAGGED";
  exportAll?: boolean;
}

export async function getVaultSubmissions(formId?: string, options?: VaultQueryOptions) {
  try {
    const session = await requireAdminAccess();
    const userId = session.user.id;

    // 1. Resolve target form & enforce Executive Vault Access guard
    let targetForm = null;
    if (formId && formId !== "master") {
      targetForm = await prisma.form.findUnique({
        where: { id: formId },
        select: { id: true, title: true, isMaster: true, execVaultAccess: true },
      });
    } else {
      targetForm = await prisma.form.findFirst({
        where: { isMaster: true },
        select: { id: true, title: true, isMaster: true, execVaultAccess: true },
      });
    }

    if (!targetForm) {
      return {
        success: true,
        data: [],
        tags: {},
        meta: {
          page: 1,
          pageSize: 15,
          totalFilteredCount: 0,
          totalPages: 1,
          tagCounts: { ALL: 0, GREEN: 0, YELLOW: 0, RED: 0, UNTAGGED: 0 },
        },
      };
    }

    if (session.user.role === "EXECUTIVE" && !targetForm.execVaultAccess) {
      return { error: "Access Denied: Vault visibility for this form is restricted to Supreme Admin." };
    }

    const page = Math.max(1, Math.floor(options?.page || 1));
    const pageSize = options?.exportAll
      ? 2000
      : Math.min(100, Math.max(5, Math.floor(options?.pageSize || 15)));
    const search = (options?.search || "").trim();
    const tagFilter = options?.tagFilter || "ALL";

    const andConditions: Prisma.FormResponseWhereInput[] = [{ formId: targetForm.id }];

    if (tagFilter === "UNTAGGED") {
      andConditions.push({ tags: { none: { userId } } });
    } else if (tagFilter === "GREEN" || tagFilter === "YELLOW" || tagFilter === "RED") {
      andConditions.push({ tags: { some: { userId, color: tagFilter as TagColor } } });
    }

    if (search) {
      andConditions.push({
        OR: [
          { topicSummary: { contains: search, mode: "insensitive" } },
          { user: { name: { contains: search, mode: "insensitive" } } },
          { user: { email: { contains: search, mode: "insensitive" } } },
          { user: { rollNumber: { contains: search, mode: "insensitive" } } },
          { user: { department: { contains: search, mode: "insensitive" } } },
        ],
      });
    }

    const filteredWhere: Prisma.FormResponseWhereInput =
      andConditions.length === 1 ? andConditions[0] : { AND: andConditions };

    // 2. Fetch paginated rows + counts + DB groupBy tag tallies in PARALLEL
    const [rawRows, filteredCount, totalFormCount, tagGroupCounts] = await Promise.all([
      prisma.formResponse.findMany({
        where: filteredWhere,
        skip: options?.exportAll ? 0 : (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          userId: true,
          formId: true,
          topicSummary: true,
          answers: true,
          highlightedData: true,
          status: true,
          submittedAt: true,
          weeklySlotId: true,
          integrityHash: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              rollNumber: true,
              college: true,
              department: true,
            },
          },
        },
        orderBy: { submittedAt: "desc" },
      }),
      prisma.formResponse.count({ where: filteredWhere }),
      prisma.formResponse.count({ where: { formId: targetForm.id } }),
      prisma.submissionTag.groupBy({
        by: ["color"],
        where: { userId, response: { formId: targetForm.id } },
        _count: { _all: true },
      }),
    ]);

    const rowIds = rawRows.map((r) => r.id);
    const userTags =
      rowIds.length > 0
        ? await prisma.submissionTag.findMany({
            where: { userId, responseId: { in: rowIds } },
            select: { responseId: true, color: true, score: true, note: true },
          })
        : [];

    const tagMap: Record<string, "GREEN" | "YELLOW" | "RED"> = {};
    const reviewMap: Record<string, { score: number | null; note: string }> = {};
    for (const t of userTags) {
      if (t.color === "GREEN" || t.color === "YELLOW" || t.color === "RED") {
        tagMap[t.responseId] = t.color;
      }
      if (t.score !== null || (t.note && t.note.trim().length > 0)) {
        reviewMap[t.responseId] = { score: t.score, note: t.note || "" };
      }
    }

    const tagCounts = { ALL: totalFormCount, GREEN: 0, YELLOW: 0, RED: 0, UNTAGGED: totalFormCount };
    let taggedTotal = 0;
    for (const g of tagGroupCounts) {
      if (!g.color) continue;
      const countVal = g._count._all;
      if (g.color === "GREEN") tagCounts.GREEN = countVal;
      else if (g.color === "YELLOW") tagCounts.YELLOW = countVal;
      else if (g.color === "RED") tagCounts.RED = countVal;
      taggedTotal += countVal;
    }
    tagCounts.UNTAGGED = Math.max(0, totalFormCount - taggedTotal);

    const formattedData = rawRows.map((row) => ({
      id: row.id,
      formId: row.formId,
      name: row.user?.name || "Unknown Applicant",
      email: row.user?.email || "No Email",
      rollNumber: row.user?.rollNumber || "",
      topicInterested: row.topicSummary || targetForm.title || "Event Registration",
      dynamicData: serializeJsonField(row.answers),
      highlightedData: row.highlightedData ? serializeJsonField(row.highlightedData) : null,
      status: row.status,
      appliedAt: row.submittedAt,
      date: new Date(row.submittedAt || Date.now()).toLocaleDateString(),
      hasIntegritySeal: Boolean(row.integrityHash),
      integrityVerified: verifyResponseIntegrityHash(row.formId, row.userId, row.answers, row.integrityHash),
      user: row.user,
    }));

    return {
      success: true,
      data: formattedData,
      tags: tagMap,
      reviews: reviewMap,
      meta: {
        page,
        pageSize,
        totalFilteredCount: filteredCount,
        totalPages: Math.ceil(filteredCount / pageSize) || 1,
        tagCounts,
      },
    };
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : "Failed to fetch vault submissions.";
    console.error("Vault Submissions Fast-Fetch Error:", error);
    return { error: errMsg };
  }
}

// ==========================================
// PHASE 1: VAULT & TEAM SECURITY ACTIONS
// ==========================================

// 11. Permanently Delete Vault Entry (Auto-cascades SubmissionTags via FK)
export async function deleteVaultEntry(id: string, isMaster?: boolean) {
  void isMaster;
  const ctx = await requireSupremeAdminAccess();
  try {
    await prisma.formResponse.delete({ where: { id } });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "VAULT_ENTRY_DELETED",
      targetType: "FormResponse",
      targetId: id,
    });

    revalidatePath("/admin");
    return { success: true, message: "Record permanently purged from database." };
  } catch (error) {
    console.error("Delete Vault Error:", error);
    return { error: "Failed to delete. Record might have already been removed." };
  }
}

// 12. Allow Reattempt (Clears old record & auto-cascades tags)
export async function allowReattempt(id: string, isMaster?: boolean) {
  void isMaster;
  const ctx = await requireSupremeAdminAccess();
  try {
    await prisma.formResponse.delete({ where: { id } });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "SUBMISSION_REATTEMPT_GRANTED",
      targetType: "FormResponse",
      targetId: id,
    });

    revalidatePath("/admin");
    return { success: true, message: "Entry cleared. Student can now resubmit." };
  } catch (error) {
    console.error("Reattempt Vault Error:", error);
    return { error: "Failed to process reattempt. Please try again." };
  }
}

// 13. Blacklist User (Suspends Account)
export async function toggleUserBlacklist(userId: string, isBlacklisted: boolean) {
  const session = await requireSupremeAdminAccess();
  try {
    if (userId === session.user.id && isBlacklisted) {
      return { error: "Security Alert: You cannot suspend your own administrator account." };
    }
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    const envAdminEmail = process.env.ADMIN_EMAIL ? normalizeEmail(process.env.ADMIN_EMAIL) : "";
    if (target && envAdminEmail && normalizeEmail(target.email) === envAdminEmail && isBlacklisted) {
      return { error: "Security Alert: Root administrator account cannot be suspended." };
    }

    await prisma.user.update({
      where: { id: userId },
      data: { isBlacklisted, accountStatus: isBlacklisted ? "SUSPENDED" : "ACTIVE" },
    });

    await recordAuditLog({
      actorId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: isBlacklisted ? "USER_BLACKLISTED" : "USER_UNBLACKLISTED",
      targetType: "User",
      targetId: userId,
      metadata: { targetEmail: target?.email },
    });

    revalidatePath("/admin");
    return { success: true, message: isBlacklisted ? "User completely blocked from system." : "User access restored." };
  } catch {
    return { error: "Failed to update user identity." };
  }
}

// 14. Permanent User Deletion
export async function deleteUser(userId: string) {
  const session = await requireSupremeAdminAccess();
  try {
    if (userId === session.user.id) {
      return { error: "Security Alert: You cannot delete your own active administrator account." };
    }
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    const envAdminEmail = process.env.ADMIN_EMAIL ? normalizeEmail(process.env.ADMIN_EMAIL) : "";
    if (target && envAdminEmail && normalizeEmail(target.email) === envAdminEmail) {
      return { error: "Security Alert: Root administrator account cannot be deleted." };
    }

    await prisma.user.delete({ where: { id: userId } });

    await recordAuditLog({
      actorId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: "USER_DELETED",
      targetType: "User",
      targetId: userId,
      metadata: { targetEmail: target?.email },
    });

    revalidatePath("/admin");
    return { success: true, message: "User deleted." };
  } catch {
    return { error: "Deletion failed." };
  }
}

// ==========================================
// COMMAND CENTER (OVERVIEW & ATTENDANCE)
// ==========================================

export async function getOverviewMetrics() {
  await requireAdminAccess();
  const [totalUsers, activeForms, totalSubmissions, todayEvents] = await Promise.all([
    prisma.user.count(),
    prisma.form.count({ where: { isActive: true } }),
    prisma.formResponse.count(),
    prisma.clubEvent.count({
      where: {
        eventDate: {
          gte: new Date(new Date().setHours(0, 0, 0, 0)),
          lt: new Date(new Date().setHours(23, 59, 59, 999)),
        },
      },
    }),
  ]);
  return { success: true, data: { totalUsers, activeForms, totalSubmissions, todayEvents } };
}

export async function getCommandBITelemetry() {
  const ctx = await requireAdminAccess();

  const pingDb = async () => {
    const t0 = performance.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: "ONLINE" as const, latencyMs: Math.max(1, Math.round(performance.now() - t0)) };
    } catch {
      return { status: "ERROR" as const, latencyMs: -1 };
    }
  };

  const [
    dbPing,
    driveQuota,
    smtpQuota,
    totalUsers,
    onboardedUsers,
    applicantUsers,
    attendeeUsers,
    completedPresenters,
    departmentGroups,
    auditLogs,
  ] = await Promise.all([
    pingDb(),
    getDriveStorageUsage(),
    getDailyQuotaUsage("gmail_daily", 480),
    prisma.user.count(),
    prisma.user.count({ where: { isProfileComplete: true } }),
    prisma.formResponse.groupBy({ by: ["userId"] }),
    prisma.attendanceRecord.groupBy({ by: ["userId"] }),
    prisma.formResponse.count({ where: { status: "COMPLETED" } }),
    prisma.user.groupBy({
      by: ["department"],
      where: { department: { not: null } },
      _count: { _all: true },
    }),
    ctx.user.role === "CLUB_ADMIN"
      ? prisma.auditLog.findMany({
          take: 20,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            actorEmail: true,
            actorRole: true,
            action: true,
            targetType: true,
            targetId: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const departments = departmentGroups
    .map((d) => ({
      department: (d.department || "Unspecified").trim() || "Unspecified",
      count: d._count._all,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    success: true,
    data: {
      dbPing,
      driveQuota,
      smtpQuota,
      funnel: {
        totalUsers,
        onboardedUsers,
        uniqueApplicants: applicantUsers.length,
        uniqueAttendees: attendeeUsers.length,
        completedPresenters,
      },
      departments,
      auditLogs,
    },
  };
}

export async function getClubEvents() {
  await requireAdminAccess();
  const events = await prisma.clubEvent.findMany({
    orderBy: { eventDate: "asc" },
    include: { attendanceSession: true },
  });
  return { success: true, data: events };
}

export async function createClubEvent(title: string, description: string, eventType: string, eventDate: Date) {
  const ctx = await requireAdminAccess();
  try {
    const cleanTitle = title.trim().slice(0, 140);
    if (!cleanTitle) return { error: "Event title is required." };

    const created = await prisma.clubEvent.create({
      data: { title: cleanTitle, description: description.trim(), eventType, eventDate },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "CLUB_EVENT_CREATED",
      targetType: "ClubEvent",
      targetId: created.id,
      metadata: { title: cleanTitle, eventType },
    });

    const formattedDate = new Date(eventDate).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    broadcastToAll({
      title: "📅 New Club Event Scheduled!",
      body: `'${cleanTitle}' has been scheduled for ${formattedDate}. Check the Schedule Matrix on your dashboard.`,
      url: "/dashboard",
    }).catch((err) => console.error("[Push] Event creation broadcast failed:", err));

    revalidatePath("/admin");
    return { success: true, message: "Event scheduled successfully." };
  } catch {
    return { error: "Failed to create event." };
  }
}

export async function startAttendanceSession(eventId: string) {
  const ctx = await requireAdminAccess();
  if (ctx.user.role === "EXECUTIVE" && !ctx.user.attendanceCleared) {
    return { error: "Clearance Required: Request Live Attendance clearance from Supreme Admin first." };
  }

  // Cryptographically secure 8-char code (CWE-330)
  const secretCode = randomBytes(4).toString("hex").toUpperCase();

  try {
    const session = await prisma.attendanceSession.upsert({
      where: { eventId },
      update: { isActive: true, secretCode },
      create: { eventId, title: "Live Session", date: new Date(), secretCode, isActive: true },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "EVENT_ATTENDANCE_STARTED",
      targetType: "AttendanceSession",
      targetId: session.id,
      metadata: { eventId },
    });

    broadcastToRole("STUDENT", {
      title: "⚡ Live Event Attendance Open!",
      body: `Attendance check-in is now live. Enter code '${secretCode}' or open the scanner terminal.`,
      url: "/dashboard",
    }).catch((err) => console.error("[Push] Event attendance broadcast failed:", err));

    return { success: true, data: session };
  } catch {
    return { error: "Failed to start session." };
  }
}

export async function stopAttendanceSession(sessionId: string) {
  const ctx = await requireAdminAccess();
  await prisma.attendanceSession.update({
    where: { id: sessionId },
    data: { isActive: false },
  });
  await recordAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    action: "EVENT_ATTENDANCE_STOPPED",
    targetType: "AttendanceSession",
    targetId: sessionId,
  });
  return { success: true, message: "Session closed." };
}

export async function getLiveAttendance(sessionId: string) {
  await requireAdminAccess();
  const records = await prisma.attendanceRecord.findMany({
    where: { sessionId },
    include: {
      user: { select: { name: true, email: true, rollNumber: true, department: true } },
    },
    orderBy: { markedAt: "desc" },
  });
  return { success: true, data: records };
}

export async function deleteClubEvent(eventId: string) {
  const ctx = await requireSupremeAdminAccess();
  try {
    await prisma.clubEvent.delete({
      where: { id: eventId },
    });
    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "CLUB_EVENT_DELETED",
      targetType: "ClubEvent",
      targetId: eventId,
    });
    revalidatePath("/admin");
    return { success: true, message: "Event removed from calendar." };
  } catch {
    return { error: "Failed to delete event." };
  }
}

// Live Attendance Clearance Check (DB flag + AdminRequest status)
export async function checkAttendanceClearance() {
  try {
    const ctx = await requireAdminAccess();
    if (ctx.user.role === "CLUB_ADMIN" || ctx.user.attendanceCleared) {
      return { status: "APPROVED" };
    }

    const latestReq = await prisma.adminRequest.findFirst({
      where: {
        executiveId: ctx.user.id,
        actionType: "ATTENDANCE_ACCESS",
        status: { in: ["APPROVED", "PENDING"] },
      },
      orderBy: { createdAt: "desc" },
      select: { status: true },
    });

    if (latestReq?.status === "APPROVED") return { status: "APPROVED" };
    if (latestReq?.status === "PENDING") return { status: "PENDING" };
    return { status: "LOCKED" };
  } catch {
    return { status: "LOCKED" };
  }
}

// ==========================================
// SUBMISSIONS VAULT: PERSONAL MARKUP SYSTEM
// Strictly scoped to session.user.id + FK Cascade to FormResponse
// ==========================================

export async function getUserSubmissionTags(submissionIds?: string[]) {
  try {
    const session = await requireAdminAccess();
    const userId = session.user.id;
    const whereClause: { userId: string; responseId?: { in: string[] } } = { userId };
    if (submissionIds && submissionIds.length > 0) {
      whereClause.responseId = { in: submissionIds };
    }
    const tags = await prisma.submissionTag.findMany({
      where: whereClause,
      select: { responseId: true, color: true },
    });
    const tagMap: Record<string, "GREEN" | "YELLOW" | "RED"> = {};
    tags.forEach((t) => {
      if (t.color === "GREEN" || t.color === "YELLOW" || t.color === "RED") {
        tagMap[t.responseId] = t.color;
      }
    });
    return { success: true, data: tagMap };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to load submission markup tags.";
    console.error("Error fetching submission tags:", error);
    return { error: msg };
  }
}

export async function saveSubmissionReviewNote(
  submissionId: string,
  score: number | null,
  note: string
) {
  try {
    const session = await requireAdminAccess();
    const userId = session.user.id;
    const cleanNote = (note || "").trim().slice(0, 1000);
    const cleanScore =
      score !== null && Number.isFinite(score) ? Math.min(10, Math.max(1, Math.round(score))) : null;

    const updated = await prisma.submissionTag.upsert({
      where: {
        userId_responseId: { userId, responseId: submissionId },
      },
      update: {
        score: cleanScore,
        note: cleanNote || null,
      },
      create: {
        userId,
        responseId: submissionId,
        score: cleanScore,
        note: cleanNote || null,
      },
      select: { score: true, note: true },
    });

    return {
      success: true,
      data: { score: updated.score, note: updated.note || "" },
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to save evaluation note.";
    return { error: msg };
  }
}

export async function toggleSubmissionTag(submissionId: string, color: "GREEN" | "YELLOW" | "RED" | "CLEAR") {
  try {
    const session = await requireAdminAccess();
    const userId = session.user.id;

    if (color === "CLEAR") {
      await prisma.submissionTag.deleteMany({
        where: { userId, responseId: submissionId },
      });
      return { success: true, color: null };
    }

    const updated = await prisma.submissionTag.upsert({
      where: {
        userId_responseId: { userId, responseId: submissionId },
      },
      update: { color: color as TagColor },
      create: { userId, responseId: submissionId, color: color as TagColor },
    });

    return { success: true, color: updated.color };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to update submission tag.";
    console.error("Error setting submission tag:", error);
    return { error: msg };
  }
}

export async function batchTagSubmissions(submissionIds: string[], color: "GREEN" | "YELLOW" | "RED" | "CLEAR") {
  try {
    const session = await requireAdminAccess();
    const userId = session.user.id;
    const uniqueIds = Array.from(new Set(submissionIds)).slice(0, 500);
    if (uniqueIds.length === 0) {
      return { error: "No submissions selected." };
    }

    if (color === "CLEAR") {
      await prisma.submissionTag.deleteMany({
        where: { userId, responseId: { in: uniqueIds } },
      });
      return { success: true, count: uniqueIds.length, color: null };
    }

    await prisma.$transaction([
      prisma.submissionTag.deleteMany({
        where: { userId, responseId: { in: uniqueIds } },
      }),
      prisma.submissionTag.createMany({
        data: uniqueIds.map((id) => ({
          userId,
          responseId: id,
          color: color as TagColor,
        })),
      }),
    ]);

    return { success: true, count: uniqueIds.length, color };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to apply batch tags.";
    console.error("Error batch tagging submissions:", error);
    return { error: msg };
  }
}
