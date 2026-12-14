"use server";

import prisma from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { recordAuditLog, requireAdminAccess, requireSupremeAdminAccess } from "@/lib/guards";
import { sanitizeExternalUrl, sanitizeHtmlContent } from "@/lib/security";
import { DEFAULT_SCREENING_BODY, DEFAULT_SCREENING_SUBJECT } from "@/lib/emailTemplates";

const LEGACY_DEFAULT_SUBJECT = "Action Required: Weekly Video Bulletin Screening Call";
const LEGACY_DEFAULT_BODY = "Hello {{name}},\n\nYour presentation is scheduled.";

function resolveEffectiveMailDefault(subject?: string | null, template?: string | null) {
  const cleanSub = (subject || "").trim();
  const cleanBody = (template || "").trim();
  return {
    subject: !cleanSub || cleanSub === LEGACY_DEFAULT_SUBJECT ? DEFAULT_SCREENING_SUBJECT : cleanSub,
    template: !cleanBody || cleanBody === LEGACY_DEFAULT_BODY ? DEFAULT_SCREENING_BODY : template || DEFAULT_SCREENING_BODY,
  };
}

export interface FacultyMentorItem {
  id: string;
  name: string;
  role: string;
  department: string;
}

export interface SocialLinksConfig {
  instagram?: string;
  youtube?: string;
  linkedin?: string;
  github?: string;
  website?: string;
}

export interface ClubSystemConfigPayload {
  clubName: string;
  shortName: string;
  tagline: string;
  defaultMailSubject: string;
  mailTemplate: string;
  nudgeCooldownDays: number;
  creditsPerApproval: number;
  isMaintenanceMode: boolean;
  announcementText: string;
  slotMaxPresenters: number;
  facultyMentors: FacultyMentorItem[];
  socialLinks: SocialLinksConfig;
}

export async function getClubConfigAdmin() {
  await requireAdminAccess();
  try {
    const [settings, activeSlot] = await Promise.all([
      prisma.clubSettings.upsert({
        where: { id: "global" },
        update: {},
        create: { id: "global" },
      }),
      prisma.weeklySlot.findFirst({
        orderBy: { weekStartDate: "desc" },
        select: { id: true, maxPresenters: true },
      }),
    ]);

    const mentorsRaw = Array.isArray(settings.facultyMentors) ? settings.facultyMentors : [];
    const facultyMentors: FacultyMentorItem[] = mentorsRaw
      .filter((m): m is Prisma.JsonObject => Boolean(m && typeof m === "object" && !Array.isArray(m)))
      .map((m, idx) => ({
        id: typeof m.id === "string" ? m.id : `mentor_${idx}`,
        name: typeof m.name === "string" ? m.name : "",
        role: typeof m.role === "string" ? m.role : "",
        department: typeof m.department === "string" ? m.department : "",
      }));

    const socialObj =
      settings.socialLinks && typeof settings.socialLinks === "object" && !Array.isArray(settings.socialLinks)
        ? (settings.socialLinks as Record<string, unknown>)
        : {};

    const socialLinks: SocialLinksConfig = {
      instagram: typeof socialObj.instagram === "string" ? socialObj.instagram : "",
      youtube: typeof socialObj.youtube === "string" ? socialObj.youtube : "",
      linkedin: typeof socialObj.linkedin === "string" ? socialObj.linkedin : "",
      github: typeof socialObj.github === "string" ? socialObj.github : "",
      website: typeof socialObj.website === "string" ? socialObj.website : "",
    };

    const effectiveMail = resolveEffectiveMailDefault(settings.defaultMailSubject, settings.mailTemplate);

    return {
      success: true,
      data: {
        clubName: settings.clubName,
        shortName: settings.shortName,
        tagline: settings.tagline,
        defaultMailSubject: effectiveMail.subject,
        mailTemplate: effectiveMail.template,
        nudgeCooldownDays: settings.nudgeCooldownDays,
        creditsPerApproval: settings.creditsPerApproval,
        isMaintenanceMode: settings.isMaintenanceMode,
        announcementText: settings.announcementText || "",
        slotMaxPresenters: activeSlot?.maxPresenters ?? 2,
        facultyMentors,
        socialLinks,
      } satisfies ClubSystemConfigPayload,
    };
  } catch (error) {
    console.error("Get Club Config Error:", error);
    return { error: "Failed to load system configuration." };
  }
}

export async function updateClubConfigAdmin(input: ClubSystemConfigPayload) {
  const ctx = await requireSupremeAdminAccess();
  try {
    const cleanClubName = (input.clubName || "").trim().slice(0, 80);
    const cleanShortName = (input.shortName || "").trim().slice(0, 40);
    const cleanTagline = (input.tagline || "").trim().slice(0, 120);
    const cleanSubject = (input.defaultMailSubject || "").trim().slice(0, 160);
    if (!cleanClubName || !cleanShortName) {
      return { error: "Club Name and Short Name cannot be empty." };
    }

    const nudgeDays = Math.min(30, Math.max(0.5, Number(input.nudgeCooldownDays) || 3.5));
    const credits = Math.min(200, Math.max(0, Math.floor(Number(input.creditsPerApproval) || 15)));
    const maxPresenters = Math.min(10, Math.max(1, Math.floor(Number(input.slotMaxPresenters) || 2)));

    const cleanMentors: FacultyMentorItem[] = (input.facultyMentors || [])
      .slice(0, 20)
      .map((m, idx) => ({
        id: (m.id || `mentor_${idx}`).slice(0, 40),
        name: String(m.name || "").trim().slice(0, 80),
        role: String(m.role || "").trim().slice(0, 80),
        department: String(m.department || "").trim().slice(0, 80),
      }))
      .filter((m) => m.name.length > 0);

    const sanitizeSocial = (val?: string) => (val?.trim() ? sanitizeExternalUrl(val.trim()) || "" : "");
    const cleanSocials: SocialLinksConfig = {
      instagram: sanitizeSocial(input.socialLinks?.instagram),
      youtube: sanitizeSocial(input.socialLinks?.youtube),
      linkedin: sanitizeSocial(input.socialLinks?.linkedin),
      github: sanitizeSocial(input.socialLinks?.github),
      website: sanitizeSocial(input.socialLinks?.website),
    };

    const safeMailTemplate = sanitizeHtmlContent(String(input.mailTemplate || ""));
    const cleanAnnouncement = String(input.announcementText || "").trim().slice(0, 300);

    await prisma.$transaction(async (tx) => {
      await tx.clubSettings.upsert({
        where: { id: "global" },
        update: {
          clubName: cleanClubName,
          shortName: cleanShortName,
          tagline: cleanTagline,
          defaultMailSubject: cleanSubject || DEFAULT_SCREENING_SUBJECT,
          mailTemplate: safeMailTemplate,
          nudgeCooldownDays: nudgeDays,
          creditsPerApproval: credits,
          isMaintenanceMode: Boolean(input.isMaintenanceMode),
          announcementText: cleanAnnouncement || null,
          facultyMentors: cleanMentors as unknown as Prisma.InputJsonValue,
          socialLinks: cleanSocials as unknown as Prisma.InputJsonValue,
        },
        create: {
          id: "global",
          clubName: cleanClubName,
          shortName: cleanShortName,
          tagline: cleanTagline,
          defaultMailSubject: cleanSubject || DEFAULT_SCREENING_SUBJECT,
          mailTemplate: safeMailTemplate,
          nudgeCooldownDays: nudgeDays,
          creditsPerApproval: credits,
          isMaintenanceMode: Boolean(input.isMaintenanceMode),
          announcementText: cleanAnnouncement || null,
          facultyMentors: cleanMentors as unknown as Prisma.InputJsonValue,
          socialLinks: cleanSocials as unknown as Prisma.InputJsonValue,
        },
      });

      const activeSlot = await tx.weeklySlot.findFirst({
        orderBy: { weekStartDate: "desc" },
        select: { id: true },
      });
      if (activeSlot) {
        await tx.weeklySlot.update({
          where: { id: activeSlot.id },
          data: { maxPresenters },
        });
      }
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "SYSTEM_CONFIG_UPDATED",
      targetType: "ClubSettings",
      targetId: "global",
      metadata: {
        clubName: cleanClubName,
        maxPresenters,
        nudgeDays,
        credits,
        isMaintenanceMode: Boolean(input.isMaintenanceMode),
      },
    });

    revalidatePath("/");
    revalidatePath("/dashboard");
    revalidatePath("/admin");
    revalidatePath("/admin/operations");
    revalidatePath("/admin/settings");
    revalidatePath("/executive/dashboard");

    return { success: true, message: "System Configuration saved & applied across club pipelines!" };
  } catch (error) {
    console.error("Update Club Config Error:", error);
    return { error: "Failed to save system configuration." };
  }
}

export async function getScreeningMailDefault() {
  await requireAdminAccess();
  try {
    const settings = await prisma.clubSettings.upsert({
      where: { id: "global" },
      update: {},
      create: {
        id: "global",
        defaultMailSubject: DEFAULT_SCREENING_SUBJECT,
        mailTemplate: DEFAULT_SCREENING_BODY,
      },
      select: { defaultMailSubject: true, mailTemplate: true },
    });

    return {
      success: true,
      data: resolveEffectiveMailDefault(settings.defaultMailSubject, settings.mailTemplate),
    };
  } catch (error) {
    console.error("Get Screening Mail Default Error:", error);
    return { error: "Failed to load saved default screening email from server." };
  }
}

export async function saveScreeningMailDefault(subject: string, template: string) {
  const ctx = await requireSupremeAdminAccess();
  try {
    const cleanSubject = (subject || "").trim().slice(0, 200);
    if (!cleanSubject) {
      return { error: "Email subject line cannot be empty when saving as server default." };
    }
    const rawTemplate = String(template || "").trim();
    if (!rawTemplate) {
      return { error: "Email message body cannot be empty when saving as server default." };
    }
    const safeTemplate = sanitizeHtmlContent(rawTemplate).slice(0, 15000);

    await prisma.clubSettings.upsert({
      where: { id: "global" },
      update: {
        defaultMailSubject: cleanSubject,
        mailTemplate: safeTemplate,
      },
      create: {
        id: "global",
        defaultMailSubject: cleanSubject,
        mailTemplate: safeTemplate,
      },
    });

    await recordAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "DEFAULT_MAIL_TEMPLATE_SAVED",
      targetType: "ClubSettings",
      targetId: "global",
      metadata: { subject: cleanSubject },
    });

    revalidatePath("/admin/operations");
    revalidatePath("/admin/settings");
    revalidatePath("/executive/dashboard");

    return {
      success: true,
      message: "Default screening email saved on server for all Admins & Executives.",
      data: { subject: cleanSubject, template: safeTemplate },
    };
  } catch (error) {
    console.error("Save Screening Mail Default Error:", error);
    return { error: "Failed to save default screening email on server." };
  }
}
