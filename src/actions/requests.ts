"use server";

import prisma from "@/lib/prisma";
import { FieldType, FormMode, type Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { sendPushNotification } from "@/lib/push";
import { sendClubEmail } from "@/lib/mail";
import { buildBrandedEmailHtml } from "@/lib/emailTemplates";
import { enforceActionRateLimit } from "@/lib/ratelimit";
import { recordAuditLog, requireAdminAccess, requireSupremeAdminAccess } from "@/lib/guards";
import { escapeHtml, isValidEmail, normalizeEmail, sanitizeHtmlContent } from "@/lib/security";

const ALLOWED_ACTION_TYPES = new Set([
  "UPDATE_FORM",
  "PUBLISH_SLOT",
  "UPDATE_MAIL_TEMPLATE",
  "ATTENDANCE_ACCESS",
  "MASS_BROADCAST_REQUEST",
]);

interface RequestFormFieldPayload {
  fieldName?: string;
  fieldLabel?: string;
  fieldType?: string;
  options?: string[];
  isRequired?: boolean;
  isHighlighted?: boolean;
  placeholder?: string;
  maxLength?: number | string | null;
  wordLimit?: number | string | null;
  isMultiSelect?: boolean;
  isTopicField?: boolean;
  conditionalRule?: Prisma.InputJsonValue;
  optionLimits?: Prisma.InputJsonValue;
}

interface ReviewRequestPayload {
  formId?: string;
  isMaster?: boolean;
  title?: string;
  description?: string;
  instructionText?: string;
  formMode?: string;
  hasDeclaration?: boolean;
  declarationText?: string;
  fields?: RequestFormFieldPayload[];
  slotId?: string;
  template?: string;
  body?: string;
  recipients?: Array<{ name?: string; email?: string }>;
  subject?: string;
}

export async function submitReviewRequest(actionType: string, payload: unknown) {
  let ctx;
  try {
    ctx = await requireAdminAccess();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : undefined;
    return { error: message || "Access Denied: Active executive privileges required." };
  }

  if (!ALLOWED_ACTION_TYPES.has(actionType)) {
    return { error: "Invalid request action type." };
  }

  const rl = await enforceActionRateLimit(`rev_req_${ctx.user.id}`, 15, 60);
  if (!rl.success) return { error: rl.error };

  try {
    const payloadStr = typeof payload === "string" ? payload : JSON.stringify(payload ?? {});
    if (payloadStr.length > 262144) {
      return { error: "Request payload exceeds 256KB limit." };
    }

    const createdRequest = await prisma.adminRequest.create({
      data: {
        executiveId: ctx.user.id,
        actionType,
        payload: payloadStr,
        status: "PENDING",
      },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "REVIEW_REQUEST_SUBMITTED",
      targetType: "AdminRequest",
      targetId: createdRequest.id,
      metadata: { actionType },
    });

    try {
      const admins = await prisma.user.findMany({
        where: { role: "CLUB_ADMIN", isBlacklisted: false, accountStatus: "ACTIVE" },
        select: { id: true },
      });

      for (const admin of admins) {
        sendPushNotification(admin.id, {
          title: "🔔 New Review Request Submitted",
          body: `${ctx.user.name || "An Executive"} submitted '${actionType.replace(/_/g, " ")}' for your approval.`,
          url: "/admin/dashboard?tab=INBOX",
        }).catch(() => {});
      }
    } catch (pushErr) {
      console.error("[Push] Admin notification warning:", pushErr);
    }

    revalidatePath("/admin");
    revalidatePath("/admin/dashboard");
    revalidatePath("/executive/dashboard");

    return {
      success: true,
      message: "Request successfully sent to Supreme Admin for review!",
      requestId: createdRequest.id,
    };
  } catch (error) {
    console.error("Error submitting review request:", error);
    return { error: "Failed to submit request. Please try again later." };
  }
}

export async function getPendingRequests() {
  await requireSupremeAdminAccess();

  try {
    const requests = await prisma.adminRequest.findMany({
      where: { status: "PENDING" },
      include: { executive: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    });
    return { success: true, data: requests };
  } catch (error) {
    console.error("Error fetching pending requests:", error);
    return { error: "Failed to fetch pending requests." };
  }
}

// ATOMIC & IDEMPOTENT APPROVAL ENGINE (Prevents double-credit race conditions)
export async function approveRequest(requestId: string) {
  const ctx = await requireSupremeAdminAccess();

  try {
    const request = await prisma.adminRequest.findUnique({ where: { id: requestId } });
    if (!request) return { error: "Review request not found." };
    if (request.status !== "PENDING") {
      return { error: `Request was already ${request.status.toLowerCase()}.` };
    }

    let payload: ReviewRequestPayload = {};
    try {
      const parsed = typeof request.payload === "string" ? JSON.parse(request.payload) : request.payload || {};
      payload = (parsed && typeof parsed === "object" ? parsed : {}) as ReviewRequestPayload;
    } catch {
      return { error: "Corrupted JSON payload inside request. Cannot safely approve." };
    }

    const clubConfig = await prisma.clubSettings.findUnique({
      where: { id: "global" },
      select: { creditsPerApproval: true },
    });
    const creditReward = clubConfig?.creditsPerApproval ?? 15;

    // 1. Atomic Claim + Transactional Execution
    const outcome = await prisma.$transaction(async (tx) => {
      const claimed = await tx.adminRequest.updateMany({
        where: { id: requestId, status: "PENDING" },
        data: { status: "APPROVED" },
      });

      if (claimed.count === 0) {
        throw new Error("ALREADY_PROCESSED");
      }

      if (request.actionType === "UPDATE_FORM") {
        const fields: RequestFormFieldPayload[] = Array.isArray(payload.fields) ? payload.fields : [];
        const highlightedCount = fields.filter((f) => f.isHighlighted).length;
        if (highlightedCount > 4) {
          throw new Error("MAX_HIGHLIGHTS_EXCEEDED");
        }

        let targetForm = null;
        if (payload.formId && !String(payload.formId).startsWith("new_") && payload.formId !== "master") {
          targetForm = await tx.form.findUnique({ where: { id: payload.formId } });
        }

        if (!targetForm && (payload.isMaster || payload.formId === "master")) {
          targetForm = await tx.form.findFirst({ where: { isMaster: true } });
        }

        const validMode: FormMode =
          payload.formMode && ["QUEUE", "NORMAL", "EVENT"].includes(payload.formMode)
            ? (payload.formMode as FormMode)
            : payload.isMaster
            ? FormMode.QUEUE
            : FormMode.NORMAL;

        const safeInstructionText = payload.instructionText ? sanitizeHtmlContent(String(payload.instructionText)) : "";
        const safeDeclarationText = payload.declarationText ? sanitizeHtmlContent(String(payload.declarationText)) : "";

        if (!targetForm) {
          targetForm = await tx.form.create({
            data: {
              title: String(payload.title || "Untitled Form").trim(),
              description: payload.description ? String(payload.description).trim() : "",
              instructionText: safeInstructionText,
              formMode: validMode,
              hasDeclaration: Boolean(payload.hasDeclaration),
              declarationText: safeDeclarationText,
              isActive: true,
              isMaster: Boolean(payload.isMaster),
              execVaultAccess: true,
            },
          });
        } else {
          targetForm = await tx.form.update({
            where: { id: targetForm.id },
            data: {
              title: payload.title ? String(payload.title).trim() : targetForm.title,
              description: payload.description !== undefined ? String(payload.description).trim() : targetForm.description,
              instructionText: payload.instructionText !== undefined ? safeInstructionText : targetForm.instructionText,
              formMode: validMode,
              hasDeclaration: payload.hasDeclaration !== undefined ? Boolean(payload.hasDeclaration) : targetForm.hasDeclaration,
              declarationText: payload.declarationText !== undefined ? safeDeclarationText : targetForm.declarationText,
              isMaster: targetForm.isMaster ? true : Boolean(payload.isMaster),
            },
          });
        }

        const existingQuestions = await tx.formQuestion.findMany({
          where: { formId: targetForm.id },
          select: { fieldName: true, isTopicField: true, conditionalRule: true, optionLimits: true },
        });
        const existingMetaMap = new Map(existingQuestions.map((q) => [q.fieldName, q]));

        await tx.formQuestion.deleteMany({ where: { formId: targetForm.id } });
        await tx.formQuestion.createMany({
          data: fields.map((f, index: number) => {
            const prev = f.fieldName ? existingMetaMap.get(f.fieldName) : undefined;
            const resolvedFieldType = Object.values(FieldType).includes(f.fieldType as FieldType)
              ? (f.fieldType as FieldType)
              : FieldType.TEXT;
            return {
              formId: targetForm.id,
              fieldName: f.fieldName || `field_${Date.now()}_${index}`,
              fieldLabel: f.fieldLabel || `Field ${index + 1}`,
              fieldType: resolvedFieldType,
              options: f.options || [],
              isRequired: resolvedFieldType === FieldType.SECTION_HEADER ? false : (f.isRequired ?? true),
              isHighlighted: resolvedFieldType === FieldType.SECTION_HEADER ? false : (f.isHighlighted ?? false),
              placeholder: f.placeholder || "",
              maxLength: f.maxLength ? Number(f.maxLength) : f.wordLimit ? Number(f.wordLimit) : null,
              isMultiSelect: f.isMultiSelect ?? false,
              isTopicField: f.isTopicField ?? prev?.isTopicField ?? false,
              conditionalRule: f.conditionalRule ?? (prev?.conditionalRule as Prisma.InputJsonValue | undefined) ?? undefined,
              optionLimits: f.optionLimits ?? (prev?.optionLimits as Prisma.InputJsonValue | undefined) ?? undefined,
              orderIndex: index,
            };
          }),
        });
      } else if (request.actionType === "PUBLISH_SLOT" && payload.slotId) {
        await tx.weeklySlot.update({
          where: { id: payload.slotId },
          data: { isPublished: true },
        });
      } else if (request.actionType === "UPDATE_MAIL_TEMPLATE") {
        const cleanTemplate = sanitizeHtmlContent(String(payload.template || "")).slice(0, 15000);
        const cleanSubject = payload.subject ? String(payload.subject).trim().slice(0, 200) : "";
        await tx.clubSettings.upsert({
          where: { id: "global" },
          update: {
            mailTemplate: cleanTemplate,
            ...(cleanSubject ? { defaultMailSubject: cleanSubject } : {}),
          },
          create: {
            id: "global",
            mailTemplate: cleanTemplate,
            ...(cleanSubject ? { defaultMailSubject: cleanSubject } : {}),
          },
        });
      } else if (request.actionType === "ATTENDANCE_ACCESS" && request.executiveId) {
        await tx.user.update({
          where: { id: request.executiveId },
          data: { attendanceCleared: true },
        });
      }

      if (request.executiveId) {
        await tx.user.update({
          where: { id: request.executiveId },
          data: {
            credits: { increment: creditReward },
            approvedRequests: { increment: 1 },
          },
        });
      }

      return { ok: true };
    }, { maxWait: 5000, timeout: 15000 });

    // Execute MASS_BROADCAST_REQUEST safely outside DB transaction if applicable
    let broadcastSummary = "";
    if (outcome.ok && request.actionType === "MASS_BROADCAST_REQUEST") {
      const recipients: Array<{ name?: string; email?: string }> = Array.isArray(payload.recipients)
        ? payload.recipients.slice(0, 200)
        : [];
      const subject = String(payload.subject || "Official Club Announcement").slice(0, 200);
      const rawHtml = String(payload.template || payload.body || "");
      let sent = 0;

      for (const person of recipients) {
        if (!person.email || !isValidEmail(person.email)) continue;
        const safeName = escapeHtml(person.name || "Member");
        const safeInner = sanitizeHtmlContent(rawHtml.replace(/{{name}}/g, safeName));
        const brandedHtml = buildBrandedEmailHtml({
          preset: "ANNOUNCEMENT",
          badgeText: "Official Club Broadcast",
          title: subject,
          subtitle: `Prepared for ${person.name || "Member"}`,
          bodyHtml: safeInner,
        });
        try {
          await sendClubEmail({
            to: normalizeEmail(person.email),
            subject,
            html: brandedHtml,
          });
          sent++;
        } catch (mailErr) {
          console.error("Broadcast dispatch error:", mailErr);
        }
      }
      broadcastSummary = ` Broadcast sent to ${sent} recipient(s).`;
    }

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "REVIEW_REQUEST_APPROVED",
      targetType: "AdminRequest",
      targetId: requestId,
      metadata: { actionType: request.actionType, executiveId: request.executiveId, creditReward },
    });

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/dashboard");
    revalidatePath("/dashboard");
    revalidatePath("/executive/dashboard");

    if (request.executiveId) {
      sendPushNotification(request.executiveId, {
        title: "✅ Review Request Approved!",
        body: `Supreme Admin approved your '${request.actionType.replace(/_/g, " ")}' request. ${creditReward} credits awarded!`,
        url: "/executive/dashboard",
      }).catch((err) => console.error("[Push] Request approval notification failed:", err));
    }

    return {
      success: true,
      message: `Request approved! ${creditReward} Credits awarded to Executive.${broadcastSummary}`,
    };
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : "";
    if (errMsg === "ALREADY_PROCESSED") {
      return { error: "Request was already processed by another action." };
    }
    if (errMsg === "MAX_HIGHLIGHTS_EXCEEDED") {
      return { error: "Validation Error: You can pin a maximum of 4 fields to the Vault." };
    }
    console.error("Approval Execution Error:", error);
    return { error: "Failed to execute the approval process." };
  }
}

export async function rejectRequest(requestId: string) {
  const ctx = await requireSupremeAdminAccess();

  try {
    const existing = await prisma.adminRequest.findUnique({ where: { id: requestId } });
    if (!existing) return { error: "Review request not found." };
    if (existing.status !== "PENDING") {
      return { error: `Request was already ${existing.status.toLowerCase()}.` };
    }

    const updated = await prisma.adminRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "REJECTED" },
    });
    if (updated.count === 0) {
      return { error: "Request was already processed." };
    }

    if (existing.executiveId) {
      await prisma.user
        .update({
          where: { id: existing.executiveId },
          data: { rejectedRequests: { increment: 1 } },
        })
        .catch(() => {});

      sendPushNotification(existing.executiveId, {
        title: "📋 Review Request Update",
        body: `Supreme Admin has reviewed and closed your '${existing.actionType.replace(/_/g, " ")}' request.`,
        url: "/executive/dashboard",
      }).catch((err) => console.error("[Push] Request rejection notification failed:", err));
    }

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "REVIEW_REQUEST_REJECTED",
      targetType: "AdminRequest",
      targetId: requestId,
      metadata: { actionType: existing.actionType, executiveId: existing.executiveId },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/dashboard");
    revalidatePath("/executive/dashboard");
    return { success: true, message: "Request has been rejected." };
  } catch (error) {
    console.error("Reject Request Error:", error);
    return { error: "Failed to reject the request." };
  }
}

// --- EXECUTIVE GAMIFICATION & AUDIT TIMELINE ---
export async function getExecutiveGamificationAndAudit() {
  let ctx;
  try {
    ctx = await requireAdminAccess();
  } catch {
    return { error: "Authentication required." };
  }

  try {
    const currentUser = await prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        department: true,
        rollNumber: true,
        credits: true,
        approvedRequests: true,
        rejectedRequests: true,
        role: true,
      },
    });

    if (!currentUser) return { error: "User profile not found." };

    const [timeline, topExecutives, higherScoreCount, totalExecutives] = await Promise.all([
      prisma.adminRequest.findMany({
        where: { executiveId: ctx.user.id },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      prisma.user.findMany({
        where: { role: "EXECUTIVE", isApproved: true, isBlacklisted: false, accountStatus: "ACTIVE" },
        select: {
          id: true,
          name: true,
          department: true,
          credits: true,
          approvedRequests: true,
          image: true,
        },
        orderBy: [{ credits: "desc" }, { approvedRequests: "desc" }, { name: "asc" }],
        take: 3,
      }),
      prisma.user.count({
        where: {
          role: "EXECUTIVE",
          isApproved: true,
          isBlacklisted: false,
          accountStatus: "ACTIVE",
          OR: [
            { credits: { gt: currentUser.credits } },
            {
              AND: [{ credits: currentUser.credits }, { approvedRequests: { gt: currentUser.approvedRequests } }],
            },
          ],
        },
      }),
      prisma.user.count({
        where: { role: "EXECUTIVE", isApproved: true, isBlacklisted: false, accountStatus: "ACTIVE" },
      }),
    ]);

    return {
      success: true,
      data: {
        profile: {
          id: currentUser.id,
          name: currentUser.name,
          email: currentUser.email,
          department: currentUser.department || "Executive Board",
          rollNumber: currentUser.rollNumber,
          credits: currentUser.credits || 0,
          approvedRequests: currentUser.approvedRequests || 0,
          rejectedRequests: currentUser.rejectedRequests || 0,
          pendingRequests: timeline.filter((t) => t.status === "PENDING").length,
          totalSubmitted: timeline.length,
          rank: higherScoreCount + 1,
          totalExecutives: Math.max(totalExecutives, 1),
        },
        leaderboard: topExecutives.map((exec, idx) => ({
          id: exec.id,
          name: exec.name || "Executive Lead",
          department: exec.department || "Cybersecurity Operations",
          credits: exec.credits || 0,
          approvedRequests: exec.approvedRequests || 0,
          rank: idx + 1,
          isCurrentUser: exec.id === currentUser.id,
        })),
        timeline: timeline.map((item) => ({
          id: item.id,
          actionType: item.actionType,
          status: item.status,
          createdAt: item.createdAt.toISOString(),
          payload: item.payload,
        })),
      },
    };
  } catch (error) {
    console.error("Error loading executive gamification & audit data:", error);
    return { error: "Failed to load audit and leaderboard telemetry." };
  }
}
