"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { sendPushNotification } from "@/lib/push";

// 🟢 P1 SECURITY FIX: DB Guard ONLY for Supreme Admin
async function requireSupremeAdmin() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Authentication required.");
  }

  const isSuperEmail = Boolean(process.env.ADMIN_EMAIL && session.user.email === process.env.ADMIN_EMAIL);
  const isSuperRole = session.user.role === "CLUB_ADMIN";

  if (!isSuperRole && !isSuperEmail) {
    throw new Error("Security Alert: Only Supreme Admin can perform this action.");
  }

  // Real-time Database Check to block suspended/blacklisted accounts
  if (session.user.id) {
    const dbUser = await prisma.user.findUnique({ 
      where: { id: session.user.id }, 
      select: { role: true, isBlacklisted: true } 
    });
    if (dbUser?.isBlacklisted) {
      throw new Error("Security Alert: Supreme Admin access has been revoked or account is suspended.");
    }
  }

  return session;
}

export async function submitReviewRequest(actionType: string, payload: any) {
  const session = await auth();
  
  if (!session?.user) {
    return { error: "Authentication required to submit review request." };
  }

  const isExecutive = session.user.role === "EXECUTIVE";
  const isAdmin = session.user.role === "CLUB_ADMIN" || Boolean(process.env.ADMIN_EMAIL && session.user.email === process.env.ADMIN_EMAIL);

  if (!isExecutive && !isAdmin) {
    return { error: "Access Denied: Only authorized executives can submit review requests." };
  }

  try {
    const payloadStr = typeof payload === "string" ? payload : JSON.stringify(payload);

    const createdRequest = await prisma.adminRequest.create({
      data: {
        executiveId: session.user.id,
        actionType,
        payload: payloadStr,
        status: "PENDING"
      }
    });

    // Notify all Supreme Admins of new inbound request
    try {
      const admins = await prisma.user.findMany({
        where: { role: "CLUB_ADMIN" },
        select: { id: true }
      });

      for (const admin of admins) {
        sendPushNotification(admin.id, {
          title: "🔔 New Review Request Submitted",
          body: `${session.user.name || "An Executive"} submitted '${actionType.replace(/_/g, " ")}' for your approval.`,
          url: "/admin/dashboard?tab=INBOX"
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
      requestId: createdRequest.id
    };
  } catch (error) {
    console.error("Error submitting review request:", error);
    return { error: "Failed to submit request. Please try again later." };
  }
}

// --- FETCH PENDING REQUESTS FOR INBOX ---
export async function getPendingRequests() {
  await requireSupremeAdmin();
  
  try {
    const requests = await prisma.adminRequest.findMany({
      where: { status: "PENDING" },
      include: { executive: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" }
    });
    return { success: true, data: requests };
  } catch (error) {
    console.error("Error fetching pending requests:", error);
    return { error: "Failed to fetch pending requests." };
  }
}

// --- MASTER EXECUTION ENGINE (APPROVE & APPLY) ---
export async function approveRequest(requestId: string) {
  await requireSupremeAdmin();

  try {
    const request = await prisma.adminRequest.findUnique({ where: { id: requestId } });
    if (!request) return { error: "Review request not found." };

    const payload = typeof request.payload === "string" ? JSON.parse(request.payload) : request.payload;

    // 1. EXECUTE THE REQUESTED ACTION
    if (request.actionType === "UPDATE_FORM") {
      const payloadObj = payload;
      const fields = payloadObj.fields || [];

      // Server-Side Guard - Maximum 4 Highlights
      const highlightedCount = fields.filter((f: any) => f.isHighlighted).length;
      if (highlightedCount > 4) {
        return { error: "Validation Error: You can pin a maximum of 4 fields to the Vault." };
      }

      // 💡 Find exact target Form or Create it
      let targetForm = null;
      if (payloadObj.formId && !payloadObj.formId.startsWith("new_") && payloadObj.formId !== "master") {
        targetForm = await prisma.form.findUnique({ where: { id: payloadObj.formId } });
      }

      if (!targetForm && (payloadObj.isMaster || payloadObj.formId === "master")) {
        targetForm = await prisma.form.findFirst({ where: { isMaster: true } });
      }

      const validMode = ["QUEUE", "NORMAL", "EVENT"].includes(payloadObj.formMode) 
        ? payloadObj.formMode 
        : (payloadObj.isMaster ? "QUEUE" : "NORMAL");

      if (!targetForm) {
        targetForm = await prisma.form.create({
          data: {
            title: payloadObj.title || "Untitled Form",
            description: payloadObj.description || "",
            instructionText: payloadObj.instructionText || "",
            formMode: validMode,
            hasDeclaration: payloadObj.hasDeclaration ?? false,
            declarationText: payloadObj.declarationText || "",
            isActive: true,
            isMaster: payloadObj.isMaster || false,
            execVaultAccess: true
          }
        });
      } else {
        targetForm = await prisma.form.update({
          where: { id: targetForm.id },
          data: {
            title: payloadObj.title || targetForm.title,
            description: payloadObj.description !== undefined ? payloadObj.description : targetForm.description,
            instructionText: payloadObj.instructionText !== undefined ? payloadObj.instructionText : targetForm.instructionText,
            formMode: validMode,
            hasDeclaration: payloadObj.hasDeclaration !== undefined ? payloadObj.hasDeclaration : targetForm.hasDeclaration,
            declarationText: payloadObj.declarationText !== undefined ? payloadObj.declarationText : targetForm.declarationText,
            isMaster: targetForm.isMaster ? true : (payloadObj.isMaster || false)
          }
        });
      }

      // Recreate all form questions cleanly
      await prisma.$transaction([
        prisma.formQuestion.deleteMany({ where: { formId: targetForm.id } }),
        prisma.formQuestion.createMany({
          data: fields.map((f: any, index: number) => ({
            formId: targetForm.id,
            fieldName: f.fieldName || `field_${Date.now()}_${index}`,
            fieldLabel: f.fieldLabel || `Field ${index + 1}`,
            fieldType: f.fieldType || "TEXT",
            options: f.options || [], 
            isRequired: f.isRequired ?? true,
            isHighlighted: f.isHighlighted ?? false,
            placeholder: f.placeholder || "",
            maxLength: f.maxLength ? Number(f.maxLength) : (f.wordLimit ? Number(f.wordLimit) : null),
            isMultiSelect: f.isMultiSelect ?? false,
            orderIndex: index
          }))
        })
      ]);
    } else if (request.actionType === "PUBLISH_SLOT") {
      await prisma.weeklySlot.update({
        where: { id: payload.slotId },
        data: { isPublished: true }
      });
    } else if (request.actionType === "UPDATE_MAIL_TEMPLATE") {
      await prisma.clubSettings.upsert({
        where: { id: "global" },
        update: { mailTemplate: payload.template },
        create: { id: "global", mailTemplate: payload.template }
      });
    }

    // 2. MARK AS APPROVED & AWARD CREDITS TO EXECUTIVE (GAMIFICATION)
    if (request.executiveId) {
      await prisma.$transaction([
        prisma.adminRequest.update({
          where: { id: requestId },
          data: { status: "APPROVED" }
        }),
        prisma.user.update({
          where: { id: request.executiveId },
          data: { 
            credits: { increment: 15 },
            approvedRequests: { increment: 1 } 
          }
        })
      ]);
    } else {
      await prisma.adminRequest.update({
        where: { id: requestId },
        data: { status: "APPROVED" }
      });
    }

    revalidatePath("/"); 
    revalidatePath("/admin");
    revalidatePath("/admin/dashboard");
    revalidatePath("/dashboard");
    revalidatePath("/executive/dashboard");

    // 🟢 PUSH NOTIFICATION TRIGGER: Notify executive of approval & awarded credits
    if (request.executiveId) {
      sendPushNotification(request.executiveId, {
        title: "✅ Review Request Approved!",
        body: `Supreme Admin approved your '${request.actionType.replace(/_/g, " ")}' request. 15 credits awarded!`,
        url: "/executive/dashboard"
      }).catch(err => console.error("[Push] Request approval notification failed:", err));
    }

    return { success: true, message: "Request approved! Form updated and 15 Credits awarded to Executive." };
  } catch (error) {
    console.error("Approval Execution Error:", error);
    return { error: "Failed to execute the approval process." };
  }
}

// --- REJECT REQUEST & UPDATE LEADERBOARD ---
export async function rejectRequest(requestId: string) {
  await requireSupremeAdmin();

  try {
    const request = await prisma.adminRequest.update({
      where: { id: requestId },
      data: { status: "REJECTED" }
    });

    if (request.executiveId) {
      await prisma.user.update({
        where: { id: request.executiveId },
        data: { rejectedRequests: { increment: 1 } }
      }).catch(() => {});

      sendPushNotification(request.executiveId, {
        title: "📋 Review Request Update",
        body: `Supreme Admin has reviewed and closed your '${request.actionType.replace(/_/g, " ")}' request.`,
        url: "/executive/dashboard"
      }).catch(err => console.error("[Push] Request rejection notification failed:", err));
    }

    revalidatePath("/admin");
    revalidatePath("/admin/dashboard");
    revalidatePath("/executive/dashboard");
    return { success: true, message: "Request has been rejected." };
  } catch (error) {
    console.error("Reject Request Error:", error);
    return { error: "Failed to reject the request." };
  }
}

// --- EXECUTIVE GAMIFICATION & AUDIT TIMELINE (FOR OVERVIEW TAB) ---
export async function getExecutiveGamificationAndAudit() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "Authentication required." };
  }

  try {
    // 1. Current Executive Profile & Credit Metrics
    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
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
      }
    });

    if (!currentUser) return { error: "User profile not found." };

    // 2. Chronological Request & Audit Timeline (Dispatched by this executive)
    const timeline = await prisma.adminRequest.findMany({
      where: { executiveId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 60
    });

    // 3. Top 3 Executives for Mini Leaderboard
    const topExecutives = await prisma.user.findMany({
      where: { role: "EXECUTIVE", isApproved: true },
      select: {
        id: true,
        name: true,
        department: true,
        credits: true,
        approvedRequests: true,
        image: true,
      },
      orderBy: [
        { credits: "desc" },
        { approvedRequests: "desc" },
        { name: "asc" }
      ],
      take: 3
    });

    // 4. Calculate Current User's Real Rank in Active Executive Directory
    const higherScoreCount = await prisma.user.count({
      where: {
        role: "EXECUTIVE",
        isApproved: true,
        OR: [
          { credits: { gt: currentUser.credits } },
          {
            AND: [
              { credits: currentUser.credits },
              { approvedRequests: { gt: currentUser.approvedRequests } }
            ]
          }
        ]
      }
    });
    const myRank = higherScoreCount + 1;

    const totalExecutives = await prisma.user.count({
      where: { role: "EXECUTIVE", isApproved: true }
    });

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
          pendingRequests: timeline.filter(t => t.status === "PENDING").length,
          totalSubmitted: timeline.length,
          rank: myRank,
          totalExecutives: Math.max(totalExecutives, 1)
        },
        leaderboard: topExecutives.map((exec, idx) => ({
          id: exec.id,
          name: exec.name || "Executive Lead",
          department: exec.department || "Cybersecurity Operations",
          credits: exec.credits || 0,
          approvedRequests: exec.approvedRequests || 0,
          rank: idx + 1,
          isCurrentUser: exec.id === currentUser.id
        })),
        timeline: timeline.map(item => ({
          id: item.id,
          actionType: item.actionType,
          status: item.status,
          createdAt: item.createdAt.toISOString(),
          payload: item.payload
        }))
      }
    };
  } catch (error) {
    console.error("Error loading executive gamification & audit data:", error);
    return { error: "Failed to load audit and leaderboard telemetry." };
  }
}