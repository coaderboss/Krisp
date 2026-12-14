"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { uploadFileToDrive } from "@/lib/gdrive";
import { enforceActionRateLimit } from "@/lib/ratelimit";
import { computeResponseIntegrityHash } from "@/lib/security";

// 🟢 P0 SECURITY HARDENING: O(1) Whitelist for File Uploads (Malware & XSS Protection)
const ALLOWED_EXTENSIONS = new Set([
  "pdf", "png", "jpg", "jpeg", "webp", "doc", "docx", "zip", "txt", "csv", "pptx"
]);

const ALLOWED_MIME_PREFIXES = [
  "application/pdf",
  "image/",
  "application/msword",
  "application/vnd.openxmlformats-officedocument",
  "application/zip",
  "application/x-zip-compressed",
  "text/plain",
  "text/csv"
];

function serializeJson(val: unknown): string {
  if (typeof val === "string") return val;
  try {
    return JSON.stringify(val ?? {});
  } catch {
    return "{}";
  }
}

export async function getStudentDashboardData() {
  const session = await auth();
  if (!session?.user) return { error: "Authentication required." };

  try {
    // 1. Fetch All Active Forms + Master Response + Other Responses + Attendance + Club Settings in PARALLEL
    const [activeForms, mainRes, otherRes, attendanceRecords, clubConfig] = await Promise.all([
      prisma.form.findMany({
        where: { isActive: true },
        include: {
          questions: { orderBy: { orderIndex: "asc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.formResponse.findFirst({
        where: {
          userId: session.user.id,
          form: { isMaster: true },
        },
        include: { form: { select: { title: true } } },
        orderBy: { submittedAt: "desc" },
      }),
      prisma.formResponse.findMany({
        where: {
          userId: session.user.id,
          form: { isMaster: false },
        },
        include: { form: { select: { title: true } } },
        orderBy: { submittedAt: "desc" },
      }),
      prisma.attendanceRecord.findMany({
        where: { userId: session.user.id },
        include: {
          session: {
            select: {
              id: true,
              title: true,
              date: true,
              mode: true,
              type: true,
              event: {
                select: {
                  title: true,
                  eventType: true,
                },
              },
            },
          },
        },
        orderBy: { markedAt: "desc" },
      }),
      prisma.clubSettings.findUnique({
        where: { id: "global" },
        select: { isMaintenanceMode: true, announcementText: true, clubName: true, shortName: true },
      }),
    ]);

    // Compute live option usage counts ONLY for active forms that configure per-option seat quotas
    const cappedFormIds = activeForms
      .filter((f) =>
        f.questions.some(
          (q) =>
            q.optionLimits &&
            typeof q.optionLimits === "object" &&
            !Array.isArray(q.optionLimits) &&
            Object.keys(q.optionLimits as Record<string, unknown>).length > 0
        )
      )
      .map((f) => f.id);

    const optionUsageByForm: Record<string, Record<string, Record<string, number>>> = {};
    if (cappedFormIds.length > 0) {
      const existingCappedResponses = await prisma.formResponse.findMany({
        where: { formId: { in: cappedFormIds } },
        select: { formId: true, answers: true },
      });

      const formQuestionMap = new Map(activeForms.map((f) => [f.id, f.questions]));
      for (const resp of existingCappedResponses) {
        const qs = formQuestionMap.get(resp.formId) || [];
        const ans =
          resp.answers && typeof resp.answers === "object" && !Array.isArray(resp.answers)
            ? (resp.answers as Record<string, unknown>)
            : {};
        if (!optionUsageByForm[resp.formId]) optionUsageByForm[resp.formId] = {};
        for (const q of qs) {
          if (!q.optionLimits || typeof q.optionLimits !== "object" || Array.isArray(q.optionLimits)) continue;
          const rawVal = ans[q.fieldLabel] ?? ans[`${q.fieldLabel}[]`] ?? ans[q.fieldName];
          if (rawVal === undefined || rawVal === null || rawVal === "") continue;
          if (!optionUsageByForm[resp.formId][q.id]) optionUsageByForm[resp.formId][q.id] = {};
          const picked = Array.isArray(rawVal) ? rawVal.map(String) : [String(rawVal)];
          for (const opt of picked) {
            const clean = opt.trim();
            if (!clean) continue;
            optionUsageByForm[resp.formId][q.id][clean] =
              (optionUsageByForm[resp.formId][q.id][clean] || 0) + 1;
          }
        }
      }
    }

    const mainApp = mainRes
      ? {
          id: mainRes.id,
          userId: mainRes.userId,
          topicInterested: mainRes.topicSummary || mainRes.form?.title || "Bulletin Core",
          dynamicData: serializeJson(mainRes.answers),
          highlightedData: mainRes.highlightedData ? serializeJson(mainRes.highlightedData) : null,
          status: mainRes.status,
          appliedAt: mainRes.submittedAt,
          hasNudged: mainRes.hasNudged,
          nudgeDate: mainRes.nudgeDate,
          weeklySlotId: mainRes.weeklySlotId,
        }
      : null;

    const otherResponses = otherRes.map((r) => ({
      id: r.id,
      formId: r.formId,
      userId: r.userId,
      answersData: serializeJson(r.answers),
      submittedAt: r.submittedAt,
      form: r.form,
    }));

    return {
      success: true,
      activeForms,
      optionUsageByForm,
      clubAnnouncement: {
        isMaintenanceMode: Boolean(clubConfig?.isMaintenanceMode),
        text: clubConfig?.announcementText || "",
      },
      mainApp,
      otherResponses,
      attendanceRecords: attendanceRecords.map((r) => ({
        id: r.id,
        sessionId: r.sessionId,
        eventName: r.session?.event?.title || r.session?.title || "Club Attendance Session",
        date: r.markedAt.toISOString(),
        mode: r.session?.mode || "CODE",
        type: r.session?.type || "MANUAL",
        eventType: r.session?.event?.eventType || "CLUB SESSION",
        sessionDate: r.session?.date ? r.session.date.toISOString() : r.markedAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error("Dashboard Fetch Error:", error);
    return { error: "Failed to load dashboard data." };
  }
}

export async function nudgeAdmin(applicationId: string) {
  const session = await auth();
  if (!session?.user) return { error: "Unauthorized access." };

  try {
    const [userCheck, app, settings] = await Promise.all([
      prisma.user.findUnique({ where: { id: session.user.id }, select: { isBlacklisted: true, accountStatus: true } }),
      prisma.formResponse.findUnique({ where: { id: applicationId } }),
      prisma.clubSettings.findUnique({ where: { id: "global" }, select: { nudgeCooldownDays: true } }),
    ]);

    if (userCheck?.isBlacklisted || userCheck?.accountStatus !== "ACTIVE") {
      return { error: "Your account is suspended. You cannot send nudges." };
    }

    if (!app) return { error: "Application not found." };

    if (app.userId !== session.user.id) {
      return { error: "Unauthorized access: You cannot nudge an application that does not belong to you." };
    }

    const cooldownDays = settings?.nudgeCooldownDays ?? 3.5;
    if (app.nudgeDate) {
      const daysSinceLastNudge = (Date.now() - new Date(app.nudgeDate).getTime()) / (1000 * 3600 * 24);
      if (daysSinceLastNudge < cooldownDays) {
        return {
          error: `Rate Limit Exceeded: You can only send a nudge once every ${cooldownDays} days. Please try again in ${Math.ceil(cooldownDays - daysSinceLastNudge)} day(s).`,
        };
      }
    }

    await prisma.formResponse.update({
      where: { id: applicationId },
      data: { hasNudged: true, nudgeDate: new Date() },
    });

    revalidatePath("/dashboard");
    return {
      success: true,
      message: "Priority Alert dispatched! The executive team has seen your nudge. We will review your application shortly.",
    };
  } catch {
    return { error: "Failed to send the nudge request. Please try again later." };
  }
}

export async function submitStudentForm(formData: FormData) {
  const session = await auth();
  if (!session?.user) return { error: "Unauthorized: Please log in to submit your application." };

  // Frontend se formId extract karna
  const formId = formData.get('$formId') as string;
  formData.delete('$formId');
  formData.delete('$isMaster'); // SECURITY: Ignore client's isMaster to prevent tampering

  if (!formId) return { error: "Invalid form payload." };

  // 🟢 SECURITY FIX: Blacklist Protection - Prevent suspended users from submitting forms
  const userCheck = await prisma.user.findUnique({ where: { id: session.user.id }, select: { isBlacklisted: true, accountStatus: true } });
  if (userCheck?.isBlacklisted || userCheck?.accountStatus !== "ACTIVE") {
    return { error: "Your account is currently suspended. Access denied." };
  }

  // 🟢 SECURITY RATE-LIMIT: Max 5 submissions per 60s per user (Stops spam & drive quota exhaustion)
  const rateLimitCheck = await enforceActionRateLimit(`form_sub_${session.user.id}`, 5, 60);
  if (!rateLimitCheck.success) {
    return { error: rateLimitCheck.error };
  }

  // Validate Form Status, Scheduling Window, Capacity, Per-Option Quotas & Master Flag Server-Side
  const [targetForm, globalConfig] = await Promise.all([
    prisma.form.findUnique({
      where: { id: formId },
      include: {
        questions: {
          select: {
            fieldLabel: true,
            fieldName: true,
            isHighlighted: true,
            isTopicField: true,
            optionLimits: true,
          },
        },
        _count: { select: { responses: true } },
      },
    }),
    prisma.clubSettings.findUnique({
      where: { id: "global" },
      select: { isMaintenanceMode: true },
    }),
  ]);

  if (globalConfig?.isMaintenanceMode) {
    return { error: "Portal Maintenance: Form intake is temporarily paused by administrators." };
  }

  if (!targetForm || !targetForm.isActive) {
    return { error: "This application form is closed and no longer accepting entries." };
  }

  const now = new Date();
  if (targetForm.opensAt && now < targetForm.opensAt) {
    return { error: "This form is not open for submissions yet." };
  }
  if (targetForm.closesAt && now > targetForm.closesAt) {
    return { error: "The submission deadline for this form has passed." };
  }
  if (targetForm.maxSubmissions && targetForm._count.responses >= targetForm.maxSubmissions) {
    return { error: "Submission limit reached. This form is now full." };
  }

  const isQueueFlow = Boolean(targetForm.isMaster || targetForm.formMode === "QUEUE");

  // Duplicate check per form (respects allowMultipleSubmissions if enabled later)
  if (!targetForm.allowMultipleSubmissions) {
    const existingRes = await prisma.formResponse.findUnique({
      where: { formId_userId: { formId, userId: session.user.id } },
    });
    if (existingRes) {
      return {
        error: isQueueFlow
          ? "You have already submitted the master application."
          : "You have already participated in this event.",
      };
    }
  }

  // --- PARSE DYNAMIC DATA (Including Google Drive file uploads) ---
  const rawData: Record<string, any> = {};
  for (const [key, value] of formData.entries()) {
    let finalValue: any = value;

    if (value instanceof File) {
      if (!value.name || value.name === "undefined" || value.size === 0) continue;

      // 🟢 P0 SECURITY FIX: Strict Memory DoS Protection (Max 5MB per file enforced at Server level)
      const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
      if (value.size > MAX_FILE_SIZE) {
        return { error: `Upload Failed: File '${value.name}' exceeds the strict 5MB limit.` };
      }

      // 🟢 P0 SECURITY FIX: O(1) Whitelist check for extension & MIME (Executable & Script Prevention)
      const fileNameParts = value.name.split(".");
      const extension = fileNameParts.length > 1 ? fileNameParts.pop()!.toLowerCase().trim() : "";
      if (!ALLOWED_EXTENSIONS.has(extension)) {
        return { 
          error: `Upload Failed: File '${value.name}' has an unsupported file format ('.${extension || "unknown"}'). Allowed formats: PDF, PNG, JPG, DOCX, ZIP, PPTX.` 
        };
      }

      const mimeType = (value.type || "").toLowerCase().trim();
      const isMimeAllowed = !mimeType || mimeType === "application/octet-stream" || ALLOWED_MIME_PREFIXES.some(prefix => mimeType.startsWith(prefix));
      if (!isMimeAllowed) {
        return { 
          error: `Upload Failed: File '${value.name}' has an unauthorized MIME type (${mimeType}).` 
        };
      }

      try {
        const arrayBuffer = await value.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // Magic-byte binary signature validation (prevents spoofed HTML/scripts renamed to .pdf/.png)
        const isMagicValid = (() => {
          if (buffer.length < 4) return extension === "txt" || extension === "csv";
          if (extension === "pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
          if (extension === "png") return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
          if (extension === "jpg" || extension === "jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
          if (extension === "webp") return buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
          if (extension === "zip" || extension === "docx" || extension === "pptx") return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);
          if (extension === "doc") return buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
          if (extension === "txt" || extension === "csv") {
            const head = buffer.subarray(0, 512).toString("utf8").toLowerCase();
            return !head.includes("<script") && !head.includes("<html");
          }
          return true;
        })();

        if (!isMagicValid) {
          return {
            error: `Security Alert: File '${value.name}' failed binary signature check for '.${extension}'.`,
          };
        }

        const driveUrl = await uploadFileToDrive(
          buffer,
          value.name,
          value.type || "application/octet-stream"
        );
        finalValue = driveUrl;
      } catch (uploadError: any) {
        console.error(`[Upload Error] Failed to upload ${value.name} to Google Drive:`, uploadError);
        return { 
          error: `Google Drive Upload Error: ${uploadError.message || "Failed to upload file to Google Drive. Please try again."}` 
        };
      }
    }

    if (rawData[key]) {
      if (Array.isArray(rawData[key])) rawData[key].push(finalValue);
      else rawData[key] = [rawData[key], finalValue];
    } else {
      rawData[key] = finalValue;
    }
  }

  try {
    const highlightedDataObj: Record<string, any> = {};
    let resolvedTopic = targetForm.title || "Bulletin Core";

    for (const field of targetForm.questions) {
      const val = rawData[field.fieldLabel] ?? rawData[`${field.fieldLabel}[]`] ?? rawData[field.fieldName];
      if (field.isHighlighted && val !== undefined) {
        highlightedDataObj[field.fieldLabel] = val;
      }
      if (field.isTopicField && val !== undefined && String(val).trim().length > 0) {
        resolvedTopic = String(val).trim().slice(0, 190);
      }
    }

    if (resolvedTopic === targetForm.title) {
      const fallbackTopic =
        rawData["Choose your preferred topic for video"] ??
        rawData["choose your preferred topic for video"] ??
        rawData["Choose your preferred topic"] ??
        rawData["Choose your preffered topic"] ??
        rawData["Topic"];
      if (fallbackTopic && String(fallbackTopic).trim().length > 0) {
        resolvedTopic = String(fallbackTopic).trim().slice(0, 190);
      }
    }

    const integrityHash = computeResponseIntegrityHash(formId, session.user.id, rawData);

    const cappedQuestions = targetForm.questions.filter(
      (q) =>
        q.optionLimits &&
        typeof q.optionLimits === "object" &&
        !Array.isArray(q.optionLimits) &&
        Object.keys(q.optionLimits as Record<string, unknown>).length > 0
    );

    await prisma.$transaction(
      async (tx) => {
        if (targetForm.maxSubmissions) {
          const liveTotal = await tx.formResponse.count({ where: { formId } });
          if (liveTotal >= targetForm.maxSubmissions) {
            throw new Error("QUOTA:Submission limit reached. This form is now full.");
          }
        }

        if (cappedQuestions.length > 0) {
          const existingResponses = await tx.formResponse.findMany({
            where: { formId },
            select: { answers: true },
          });

          for (const field of cappedQuestions) {
            const limitsMap = field.optionLimits as Record<string, unknown>;
            const rawChosen = rawData[field.fieldLabel] ?? rawData[`${field.fieldLabel}[]`] ?? rawData[field.fieldName];
            if (!rawChosen) continue;
            const chosenList = Array.isArray(rawChosen) ? rawChosen.map(String) : [String(rawChosen)];

            for (const opt of chosenList) {
              const cleanOpt = opt.trim();
              const maxAllowed = Number(limitsMap[cleanOpt]);
              if (!cleanOpt || !Number.isFinite(maxAllowed) || maxAllowed <= 0) continue;

              let takenCount = 0;
              for (const existing of existingResponses) {
                const ans =
                  existing.answers && typeof existing.answers === "object" && !Array.isArray(existing.answers)
                    ? (existing.answers as Record<string, unknown>)
                    : {};
                const prevVal = ans[field.fieldLabel] ?? ans[`${field.fieldLabel}[]`] ?? ans[field.fieldName];
                if (!prevVal) continue;
                const prevList = Array.isArray(prevVal) ? prevVal.map((x) => String(x).trim()) : [String(prevVal).trim()];
                if (prevList.includes(cleanOpt)) {
                  takenCount++;
                }
              }

              if (takenCount >= maxAllowed) {
                throw new Error(
                  `QUOTA:Option '${cleanOpt}' for '${field.fieldLabel}' is full (${maxAllowed}/${maxAllowed} taken). Please pick another option.`
                );
              }
            }
          }
        }

        await tx.formResponse.create({
          data: {
            formId,
            userId: session.user.id,
            answers: rawData,
            highlightedData: Object.keys(highlightedDataObj).length > 0 ? highlightedDataObj : undefined,
            topicSummary: isQueueFlow ? resolvedTopic : targetForm.title,
            status: isQueueFlow ? "WAITING" : "RECORDED",
            integrityHash,
          },
        });
      },
      { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 }
    );

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : "";
    if (errMsg.startsWith("QUOTA:")) {
      return { error: errMsg.slice(6) };
    }
    console.error("Form Submission Error:", error);
    return { error: "A database error occurred. Your submission failed." };
  }
}

export async function getStudentEvents() {
  try {
    const events = await prisma.clubEvent.findMany({
      orderBy: { eventDate: "asc" }
    });
    return { success: true, data: events };
  } catch (error) {
    return { error: "Failed to fetch events." };
  }
}
