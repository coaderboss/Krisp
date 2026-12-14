"use server";

import prisma from "@/lib/prisma";
import { FieldType, FormMode, type Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { sendClubEmail } from "@/lib/mail";
import { buildBrandedEmailHtml } from "@/lib/emailTemplates";
import { sendPushNotification, broadcastToRole } from "@/lib/push";
import { recordAuditLog, requireAdminAccess, requireSupremeAdminAccess } from "@/lib/guards";
import { escapeHtml, isValidEmail, sanitizeHtmlContent } from "@/lib/security";

// 1. Fetch ALL Forms with their full architecture (Single unified query)
export async function getAllFormsAdmin() {
  await requireAdminAccess();
  try {
    const forms = await prisma.form.findMany({
      include: {
        questions: { orderBy: { orderIndex: "asc" } },
        _count: {
          select: { responses: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return { success: true, data: forms };
  } catch {
    return { error: "Failed to fetch system forms." };
  }
}

interface SaveFormMetaInput {
  title?: string;
  description?: string | null;
  instructionText?: string | null;
  isActive?: boolean;
  isMaster?: boolean;
  execVaultAccess?: boolean;
  formMode?: string;
  hasDeclaration?: boolean;
  declarationText?: string | null;
  opensAt?: string | Date | null;
  closesAt?: string | Date | null;
  maxSubmissions?: number | string | null;
}

interface ConditionalRuleInput {
  dependsOnFieldLabel: string;
  operator: "equals" | "not_equals";
  value: string;
}

interface SaveFormFieldInput {
  fieldName?: string;
  fieldLabel: string;
  fieldType: string;
  options?: string[];
  isRequired?: boolean;
  isHighlighted?: boolean;
  placeholder?: string | null;
  maxLength?: number | null;
  isMultiSelect?: boolean;
  isTopicField?: boolean;
  conditionalRule?: ConditionalRuleInput | Prisma.InputJsonValue | null;
  optionLimits?: Record<string, number | null> | Prisma.InputJsonValue | null;
}

function sanitizeOptionLimits(raw: unknown): Prisma.InputJsonValue | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const cleaned: Record<string, number> = {};
  for (const [opt, limitVal] of Object.entries(raw as Record<string, unknown>)) {
    const key = String(opt).trim();
    const num = Number(limitVal);
    if (key && Number.isFinite(num) && num >= 1) {
      cleaned[key] = Math.floor(num);
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function parseOptionalDate(val?: string | Date | null): Date | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseOptionalPositiveInt(val?: number | string | null): number | null {
  if (val === undefined || val === null || val === "") return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.floor(num);
}

function sanitizeConditionalRule(raw: unknown): Prisma.InputJsonValue | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const dep = typeof obj.dependsOnFieldLabel === "string" ? obj.dependsOnFieldLabel.trim() : "";
  const val = typeof obj.value === "string" ? obj.value.trim() : "";
  const op = obj.operator === "not_equals" ? "not_equals" : "equals";
  if (!dep) return undefined;
  return { dependsOnFieldLabel: dep, operator: op, value: val };
}

// 2. Save Complete Form Architecture (SPA Payload)
export async function saveCompleteForm(formId: string, formMeta: SaveFormMetaInput, fields: SaveFormFieldInput[]) {
  const ctx = await requireAdminAccess();
  const isSupremeAdmin = ctx.user.role === "CLUB_ADMIN";

  if (!isSupremeAdmin && formMeta.isActive === true) {
    return { error: "Security Alert: Executives cannot publish forms live. Please submit for review." };
  }

  const cleanTitle = (formMeta.title || "").trim();
  if (!cleanTitle) {
    return { error: "Validation Error: Form title cannot be empty." };
  }

  const finalIsActive = isSupremeAdmin ? (formMeta.isActive ?? false) : false;
  const finalIsMaster = isSupremeAdmin ? (formMeta.isMaster ?? false) : false;
  const finalExecAccess = isSupremeAdmin ? (formMeta.execVaultAccess ?? true) : true;

  const highlightedCount = fields.filter((f) => f.isHighlighted).length;
  if (highlightedCount > 4) {
    return { error: "Validation Error: Maximum 4 fields can be pinned to the Vault." };
  }

  // Server-side HTML sanitization (eliminates stored XSS even if client payload tampered)
  const safeInstructionText = formMeta.instructionText ? sanitizeHtmlContent(String(formMeta.instructionText)) : "";
  const safeDeclarationText = formMeta.declarationText ? sanitizeHtmlContent(String(formMeta.declarationText)) : "";

  const resolvedFormMode: FormMode =
    formMeta.formMode && Object.values(FormMode).includes(formMeta.formMode as FormMode)
      ? (formMeta.formMode as FormMode)
      : FormMode.NORMAL;

  const parsedOpensAt = parseOptionalDate(formMeta.opensAt);
  const parsedClosesAt = parseOptionalDate(formMeta.closesAt);
  if (parsedOpensAt && parsedClosesAt && parsedClosesAt <= parsedOpensAt) {
    return { error: "Schedule Error: Closing deadline must be later than opening time." };
  }
  const parsedMaxSubmissions = parseOptionalPositiveInt(formMeta.maxSubmissions);

  try {
    let targetForm = await prisma.form.findUnique({ where: { id: formId } });

    if (!targetForm) {
      targetForm = await prisma.form.create({
        data: {
          id: formId.startsWith("new_") ? undefined : formId,
          title: cleanTitle,
          description: (formMeta.description || "").trim(),
          instructionText: safeInstructionText,
          isActive: finalIsActive,
          isMaster: finalIsMaster,
          execVaultAccess: finalExecAccess,
          formMode: resolvedFormMode,
          hasDeclaration: Boolean(formMeta.hasDeclaration),
          declarationText: safeDeclarationText,
          opensAt: parsedOpensAt,
          closesAt: parsedClosesAt,
          maxSubmissions: parsedMaxSubmissions,
        },
      });
    } else {
      targetForm = await prisma.form.update({
        where: { id: targetForm.id },
        data: {
          title: cleanTitle,
          description: (formMeta.description || "").trim(),
          instructionText: safeInstructionText,
          isActive: finalIsActive,
          ...(formMeta.formMode ? { formMode: resolvedFormMode } : {}),
          hasDeclaration: Boolean(formMeta.hasDeclaration),
          declarationText: safeDeclarationText,
          ...(formMeta.opensAt !== undefined ? { opensAt: parsedOpensAt } : {}),
          ...(formMeta.closesAt !== undefined ? { closesAt: parsedClosesAt } : {}),
          ...(formMeta.maxSubmissions !== undefined ? { maxSubmissions: parsedMaxSubmissions } : {}),
        },
      });
    }

    const existingQuestions = await prisma.formQuestion.findMany({
      where: { formId: targetForm.id },
      select: { fieldName: true, isTopicField: true, conditionalRule: true, optionLimits: true },
    });
    const existingMetaMap = new Map(existingQuestions.map((q) => [q.fieldName, q]));

    await prisma.$transaction([
      prisma.formQuestion.deleteMany({ where: { formId: targetForm.id } }),
      prisma.formQuestion.createMany({
        data: fields.map((f, index: number) => {
          const prev = existingMetaMap.get(f.fieldName || "");
          const resolvedFieldType: FieldType = Object.values(FieldType).includes(f.fieldType as FieldType)
            ? (f.fieldType as FieldType)
            : FieldType.TEXT;
          const explicitRule =
            f.conditionalRule === null
              ? undefined
              : sanitizeConditionalRule(f.conditionalRule) ??
                (prev?.conditionalRule as Prisma.InputJsonValue | undefined);
          const explicitLimits =
            f.optionLimits === null
              ? undefined
              : sanitizeOptionLimits(f.optionLimits) ??
                (f.optionLimits === undefined ? (prev?.optionLimits as Prisma.InputJsonValue | undefined) : undefined);
          return {
            formId: targetForm.id,
            fieldName: f.fieldName || `field_${Date.now()}_${index}`,
            fieldLabel: f.fieldLabel,
            fieldType: resolvedFieldType,
            options: f.options || [],
            isRequired: resolvedFieldType === FieldType.SECTION_HEADER ? false : Boolean(f.isRequired),
            isHighlighted: resolvedFieldType === FieldType.SECTION_HEADER ? false : Boolean(f.isHighlighted),
            placeholder: f.placeholder || "",
            maxLength: f.maxLength ? Number(f.maxLength) : null,
            isMultiSelect: Boolean(f.isMultiSelect),
            isTopicField: f.isTopicField ?? prev?.isTopicField ?? false,
            conditionalRule: explicitRule,
            optionLimits: explicitLimits,
            orderIndex: index,
          };
        }),
      }),
    ]);

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "FORM_ARCHITECTURE_SAVED",
      targetType: "Form",
      targetId: targetForm.id,
      metadata: { title: cleanTitle, fieldCount: fields.length, isActive: finalIsActive },
    });

    revalidatePath("/dashboard");
    revalidatePath("/admin");
    return { success: true, message: "Form Architecture Published Successfully!", formId: targetForm.id };
  } catch (error) {
    console.error("Save Form Error:", error);
    return { error: "Database transaction failed while saving form." };
  }
}

export async function toggleFormStatus(formId: string, updates: { isActive?: boolean; execVaultAccess?: boolean }) {
  const ctx = await requireSupremeAdminAccess();
  try {
    const updated = await prisma.form.update({
      where: { id: formId },
      data: {
        ...(updates.isActive !== undefined && { isActive: updates.isActive }),
        ...(updates.execVaultAccess !== undefined && { execVaultAccess: updates.execVaultAccess }),
      },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "FORM_STATUS_TOGGLED",
      targetType: "Form",
      targetId: formId,
      metadata: updates,
    });

    revalidatePath("/admin");
    revalidatePath("/dashboard");
    revalidatePath("/");

    const statusMsg =
      updates.isActive !== undefined
        ? updates.isActive
          ? "Portal intake enabled (LIVE)"
          : "Portal intake disabled (HIDDEN)"
        : updates.execVaultAccess
        ? "Exec vault access granted"
        : "Exec vault access revoked";

    return { success: true, data: updated, message: statusMsg };
  } catch (error) {
    console.error("Toggle Form Status Error:", error);
    return { error: "Failed to update form status." };
  }
}

export async function deleteForm(formId: string) {
  const ctx = await requireSupremeAdminAccess();
  try {
    const target = await prisma.form.findUnique({ where: { id: formId } });
    if (!target) {
      return { error: "Target form not found." };
    }
    if (target.isMaster) {
      return { error: "Security Guard: The Master Pipeline form cannot be deleted. Unplug it first or designate another form as master." };
    }

    await prisma.form.delete({ where: { id: formId } });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "FORM_DELETED",
      targetType: "Form",
      targetId: formId,
      metadata: { title: target.title },
    });

    revalidatePath("/admin");
    revalidatePath("/dashboard");
    revalidatePath("/");

    return { success: true, message: `Form "${target.title}" successfully deleted.` };
  } catch (error) {
    console.error("Delete Form Error:", error);
    return { error: "Database error while deleting form." };
  }
}

// 3. GET REAL PENDING EXECUTIVES
export async function getPendingExecutives() {
  await requireAdminAccess();
  try {
    const users = await prisma.user.findMany({
      where: {
        role: "EXECUTIVE",
        isApproved: false,
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });
    return { success: true, data: users };
  } catch {
    return { error: "Failed to fetch pending executives." };
  }
}

export async function updateExecutiveApproval(userId: string, isApproved: boolean) {
  const ctx = await requireSupremeAdminAccess();
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return { error: "User not found." };

    if (isApproved) {
      await prisma.user.update({
        where: { id: userId },
        data: { isApproved: true },
      });

      const executiveLoginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://cyberkrisp.vercel.app"}/executive/login`;

      if (isValidEmail(user.email)) {
        const brandedHtml = buildBrandedEmailHtml({
          preset: "OFFICIAL_INVITE",
          badgeText: "Core Team Clearance",
          title: `Welcome to the Core Team, ${user.name}!`,
          subtitle: "Your Executive portal access is now active",
          bodyHtml: `
            <p style="margin:0 0 14px 0;">Hello <strong>${escapeHtml(user.name)}</strong>,</p>
            <p style="margin:0 0 14px 0;">Your Executive registration for the Cybersecurity Club has been officially approved. You can now sign in via the Executive Portal using your registered name, email, and password with 2-Factor verification.</p>
          `,
          ctaLabel: "Open Executive Portal",
          ctaUrl: executiveLoginUrl,
        });
        await sendClubEmail({
          to: user.email,
          subject: "Welcome to CyberKrisp Core Team — Executive Access Approved",
          html: brandedHtml,
        });
      }

      sendPushNotification(userId, {
        title: "🛡️ Executive Clearance Approved!",
        body: `Congratulations ${user.name}! Supreme Admin has granted your Core Team clearance. Tap to enter the Executive Console.`,
        url: "/executive/dashboard",
      }).catch((err) => console.error("[Push] Executive clearance notification failed:", err));
    } else {
      await prisma.user.update({
        where: { id: userId },
        data: { role: "STUDENT", isApproved: true, attendanceCleared: false },
      });
    }

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: isApproved ? "EXECUTIVE_APPROVED" : "EXECUTIVE_REJECTED",
      targetType: "User",
      targetId: userId,
      metadata: { targetEmail: user.email },
    });

    revalidatePath("/admin");
    return { success: true };
  } catch {
    return { error: "Failed to update executive status." };
  }
}

// PLUG & PLAY WORKFLOW ENGINE
export async function plugFormToWorkflow(formId: string) {
  const ctx = await requireSupremeAdminAccess();
  try {
    await prisma.$transaction([
      prisma.form.updateMany({ data: { isMaster: false, formMode: "EVENT" } }),
      prisma.form.update({ where: { id: formId }, data: { isMaster: true, formMode: "QUEUE" } }),
    ]);

    const targetForm = await prisma.form.findUnique({ where: { id: formId }, select: { title: true } });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "FORM_PLUGGED_MASTER",
      targetType: "Form",
      targetId: formId,
      metadata: { title: targetForm?.title },
    });

    broadcastToRole("STUDENT", {
      title: "📝 Master Registration Live!",
      body: `'${targetForm?.title || "New Bulletin Form"}' is now live on the Student Portal. Submit your application today!`,
      url: "/dashboard",
    }).catch((err) => console.error("[Push] Form plugged broadcast failed:", err));

    revalidatePath("/admin");
    revalidatePath("/dashboard");
    return { success: true, message: "Form successfully plugged into Presenter Pipeline!" };
  } catch {
    return { error: "Failed to connect form to workflow." };
  }
}

export async function unplugFormFromWorkflow(formId: string) {
  const ctx = await requireSupremeAdminAccess();
  try {
    await prisma.form.update({
      where: { id: formId },
      data: { isMaster: false, formMode: "EVENT" },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "FORM_UNPLUGGED_MASTER",
      targetType: "Form",
      targetId: formId,
    });

    revalidatePath("/admin");
    revalidatePath("/dashboard");
    return { success: true, message: "Form disconnected from Presenter Pipeline." };
  } catch {
    return { error: "Failed to disconnect form." };
  }
}

export async function getFormAnalytics(formId: string) {
  const ctx = await requireAdminAccess();
  try {
    const form = await prisma.form.findUnique({
      where: { id: formId },
      select: {
        id: true,
        title: true,
        execVaultAccess: true,
        maxSubmissions: true,
        questions: {
          orderBy: { orderIndex: "asc" },
          select: {
            id: true,
            fieldLabel: true,
            fieldName: true,
            fieldType: true,
            options: true,
            maxLength: true,
          },
        },
      },
    });

    if (!form) return { error: "Form not found." };
    if (ctx.user.role !== "CLUB_ADMIN" && !form.execVaultAccess) {
      return { error: "Security Alert: Executive access is disabled for this form vault." };
    }

    const [responses, myTags] = await Promise.all([
      prisma.formResponse.findMany({
        where: { formId },
        select: { id: true, status: true, answers: true, submittedAt: true },
        orderBy: { submittedAt: "asc" },
      }),
      prisma.submissionTag.findMany({
        where: { userId: ctx.user.id, response: { formId } },
        select: { responseId: true, color: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    const timelineMap = new Map<string, number>();

    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      timelineMap.set(d.toISOString().slice(0, 10), 0);
    }

    const choiceTrackers = new Map<string, Map<string, number>>();
    const analyzableQuestions = form.questions.filter(
      (q) => q.fieldType === "DROPDOWN" || q.fieldType === "CHECKBOX" || q.fieldType === "RATING"
    );
    for (const q of analyzableQuestions) {
      const counts = new Map<string, number>();
      if (q.fieldType === "RATING") {
        const scaleMax = q.maxLength === 10 ? 10 : 5;
        for (let s = 1; s <= scaleMax; s++) counts.set(String(s), 0);
      } else {
        for (const opt of q.options || []) counts.set(opt, 0);
      }
      choiceTrackers.set(q.id, counts);
    }

    for (const r of responses) {
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
      const dayKey = new Date(r.submittedAt).toISOString().slice(0, 10);
      if (timelineMap.has(dayKey)) {
        timelineMap.set(dayKey, (timelineMap.get(dayKey) || 0) + 1);
      }

      const ansObj =
        r.answers && typeof r.answers === "object" && !Array.isArray(r.answers)
          ? (r.answers as Record<string, unknown>)
          : {};

      for (const q of analyzableQuestions) {
        const tracker = choiceTrackers.get(q.id);
        if (!tracker) continue;
        const rawVal = ansObj[q.fieldLabel] ?? ansObj[q.fieldName];
        if (rawVal === undefined || rawVal === null || rawVal === "") continue;
        const values = Array.isArray(rawVal) ? rawVal.map(String) : [String(rawVal)];
        for (const val of values) {
          const cleanVal = val.trim();
          if (!cleanVal) continue;
          tracker.set(cleanVal, (tracker.get(cleanVal) || 0) + 1);
        }
      }
    }

    const tagCounts = { GREEN: 0, YELLOW: 0, RED: 0, UNTAGGED: responses.length };
    for (const t of myTags) {
      if (t.color === "GREEN" || t.color === "YELLOW" || t.color === "RED") {
        tagCounts[t.color]++;
        tagCounts.UNTAGGED = Math.max(0, tagCounts.UNTAGGED - 1);
      }
    }

    return {
      success: true,
      data: {
        formTitle: form.title,
        totalResponses: responses.length,
        maxSubmissions: form.maxSubmissions,
        statusCounts,
        tagCounts,
        timeline14d: Array.from(timelineMap.entries()).map(([date, count]) => ({
          date,
          label: new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { month: "short", day: "numeric" }),
          count,
        })),
        questionBreakdowns: analyzableQuestions.map((q) => {
          const tracker = choiceTrackers.get(q.id) || new Map<string, number>();
          const buckets = Array.from(tracker.entries()).map(([option, count]) => ({
            option,
            count,
          }));
          const totalVotes = buckets.reduce((sum, b) => sum + b.count, 0);
          return {
            questionId: q.id,
            fieldLabel: q.fieldLabel,
            fieldType: q.fieldType,
            totalVotes,
            buckets,
          };
        }),
      },
    };
  } catch (error) {
    console.error("Form Analytics Error:", error);
    return { error: "Failed to compute form analytics." };
  }
}
