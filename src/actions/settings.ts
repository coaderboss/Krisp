"use server";

import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { transporter } from "@/lib/mail";
import { sendPushNotification, broadcastToRole } from "@/lib/push";

// 🟢 P1 SECURITY FIX: DB Guard for Regular Executives & Admin
async function requireAdmin() {
  const session = await auth();
  if (session?.user?.role !== "CLUB_ADMIN" && session?.user?.role !== "EXECUTIVE") {
    throw new Error("Unauthorized: Appropriate rights required.");
  }
  
  // Real-time Database Check to block stale tokens
  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true, isBlacklisted: true } });
  if (!dbUser || dbUser.isBlacklisted || (dbUser.role !== "CLUB_ADMIN" && dbUser.role !== "EXECUTIVE")) {
    throw new Error("Security Alert: Your access level has been revoked or account is suspended.");
  }
  return session;
}

// 🟢 P1 SECURITY FIX: DB Guard ONLY for Supreme Admin
async function requireSupremeAdmin() {
  const session = await auth();
  if (session?.user?.role !== "CLUB_ADMIN") {
    throw new Error("Security Alert: Only Supreme Admin can perform this action.");
  }
  
  // Real-time Database Check for Supreme Admin
  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true, isBlacklisted: true } });
  if (!dbUser || dbUser.isBlacklisted || dbUser.role !== "CLUB_ADMIN") {
    throw new Error("Security Alert: Supreme Admin access has been revoked or account is suspended.");
  }
  return session;
}

// 1. Fetch ALL Forms with their full architecture
export async function getAllFormsAdmin() {
  await requireAdmin();
  try {
    const [forms, masterAppsCount] = await Promise.all([
      prisma.form.findMany({
        include: {
          questions: { orderBy: { orderIndex: 'asc' } },
          _count: {
            select: { responses: true }
          }
        },
        orderBy: { createdAt: 'asc' }
      }),
      prisma.application.count()
    ]);

    const formattedForms = forms.map(f => {
      if (f.isMaster) {
        return {
          ...f,
          _count: {
            responses: (f._count?.responses || 0) + masterAppsCount
          }
        };
      }
      return f;
    });

    return { success: true, data: formattedForms };
  } catch (error) {
    return { error: "Failed to fetch system forms." };
  }
}

// 2. Save Complete Form Architecture (SPA Payload)
export async function saveCompleteForm(formId: string, formMeta: any, fields: any[]) {
  const session = await requireAdmin(); // 🟢 FIX: Allow Executives to access this action
  
  const isSupremeAdmin = session?.user?.role === "CLUB_ADMIN";

  // 🟢 SECURITY FIX: Hardcoded Privilege Guard - Executives can NEVER publish forms
  if (!isSupremeAdmin && formMeta.isActive === true) {
    return { error: "Security Alert: Executives cannot publish forms live. Please submit for review." };
  }

  // Force restrictions if it's an Executive (They can only save drafts)
  const finalIsActive = isSupremeAdmin ? (formMeta.isActive ?? false) : false;
  const finalIsMaster = isSupremeAdmin ? (formMeta.isMaster ?? false) : false;
  const finalExecAccess = isSupremeAdmin ? (formMeta.execVaultAccess ?? true) : true;
  
  const highlightedCount = fields.filter((f: any) => f.isHighlighted).length;
  if (highlightedCount > 4) {
    return { error: "Validation Error: Maximum 4 fields can be pinned to the Vault." };
  }
  
  try {
    let targetForm = await prisma.form.findUnique({ where: { id: formId } });
    
    if (!targetForm) {
      targetForm = await prisma.form.create({
        data: {
          id: formId.startsWith("new_") ? undefined : formId,
          title: formMeta.title || "Untitled Form",
          description: formMeta.description || "",
          instructionText: formMeta.instructionText || "",
          isActive: finalIsActive,
          isMaster: finalIsMaster,
          execVaultAccess: finalExecAccess,
          formMode: formMeta.formMode || "NORMAL",
          hasDeclaration: formMeta.hasDeclaration ?? false,
          declarationText: formMeta.declarationText || ""
        }
      });
    } else {
      targetForm = await prisma.form.update({
        where: { id: targetForm.id },
        data: {
          title: formMeta.title,
          description: formMeta.description,
          instructionText: formMeta.instructionText,
          isActive: finalIsActive,
          formMode: formMeta.formMode,
          hasDeclaration: formMeta.hasDeclaration,
          declarationText: formMeta.declarationText
        }
      });
    }

    // Replace all fields accurately
    await prisma.$transaction([
      prisma.formQuestion.deleteMany({ where: { formId: targetForm.id } }),
      prisma.formQuestion.createMany({
        data: fields.map((f: any, index: number) => ({
          formId: targetForm.id,
          fieldName: f.fieldName || `field_${Date.now()}_${index}`,
          fieldLabel: f.fieldLabel,
          fieldType: f.fieldType,
          options: f.options || [],
          isRequired: f.isRequired,
          isHighlighted: f.isHighlighted || false,
          placeholder: f.placeholder || "",
          maxLength: f.maxLength ? Number(f.maxLength) : null,
          isMultiSelect: f.isMultiSelect || false,
          orderIndex: index
        }))
      })
    ]);

    revalidatePath("/dashboard");
    revalidatePath("/admin");
    return { success: true, message: "Form Architecture Published Successfully!", formId: targetForm.id };
  } catch (error) {
    console.error("Save Form Error:", error);
    return { error: "Database transaction failed while saving form." };
  }
}

// 🟢 NEW SAFE TOGGLE: Updates Form visibility or vault access WITHOUT touching or deleting questions
export async function toggleFormStatus(formId: string, updates: { isActive?: boolean; execVaultAccess?: boolean }) {
  await requireSupremeAdmin();
  try {
    const updated = await prisma.form.update({
      where: { id: formId },
      data: {
        ...(updates.isActive !== undefined && { isActive: updates.isActive }),
        ...(updates.execVaultAccess !== undefined && { execVaultAccess: updates.execVaultAccess })
      }
    });

    revalidatePath("/admin");
    revalidatePath("/dashboard");
    revalidatePath("/");

    const statusMsg = updates.isActive !== undefined
      ? (updates.isActive ? "Portal intake enabled (LIVE)" : "Portal intake disabled (HIDDEN)")
      : (updates.execVaultAccess ? "Exec vault access granted" : "Exec vault access revoked");

    return { success: true, data: updated, message: statusMsg };
  } catch (error) {
    console.error("Toggle Form Status Error:", error);
    return { error: "Failed to update form status." };
  }
}

// 🟢 NEW FORM DELETION: Safely deletes form and cascades with security guard on Master Form
export async function deleteForm(formId: string) {
  await requireSupremeAdmin();
  try {
    const target = await prisma.form.findUnique({ where: { id: formId } });
    if (!target) {
      return { error: "Target form not found." };
    }
    if (target.isMaster) {
      return { error: "Security Guard: The Master Pipeline form cannot be deleted. Unplug it first or designate another form as master." };
    }

    await prisma.form.delete({ where: { id: formId } });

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
  await requireAdmin();
  try {
    const users = await prisma.user.findMany({
      where: { 
        role: "EXECUTIVE",
        isApproved: false
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true
      }
    });
    return { success: true, data: users };
  } catch (error) {
    return { error: "Failed to fetch pending executives." };
  }
}

export async function updateExecutiveApproval(userId: string, isApproved: boolean) {
  await requireSupremeAdmin();
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return { error: "User not found." };

    if (isApproved) {
      await prisma.user.update({
        where: { id: userId },
        data: { isApproved: true }
      });

      const executiveLoginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://cyberkrisp.vercel.app"}/executive/login`;

      await transporter.sendMail({
        from: `"CyberKrisp Administration" <${process.env.GMAIL_EMAIL}>`,
        to: user.email,
        subject: "✅ Core Team Executive Access Approved - CyberKrisp Security Club",
        html: `
          <div style="font-family: Arial, sans-serif; padding: 24px; max-width: 550px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
            <div style="text-align: center; margin-bottom: 20px;">
              <h2 style="color: #0F2547; margin: 0;">Welcome to the Core Team, ${user.name}!</h2>
              <span style="display: inline-block; background: #dbeafe; color: #1d4ed8; font-size: 11px; font-weight: bold; padding: 4px 12px; border-radius: 9999px; margin-top: 8px; text-transform: uppercase;">Executive Clearance Granted</span>
            </div>
            <p style="color: #334155; font-size: 14px; line-height: 1.6;">Your application for Executive privileges in the CyberKrisp Security Club has been officially approved by the Supreme Admin.</p>
            <p style="color: #334155; font-size: 14px; line-height: 1.6;">You can now log in via the official Executive Portal using your registered exact Name, Email, and Password (protected with 2-Factor Authentication OTP).</p>
            <div style="text-align: center; margin: 28px 0;">
              <a href="${executiveLoginUrl}" style="background-color: #2563eb; color: #ffffff; padding: 12px 28px; font-size: 14px; font-weight: bold; text-decoration: none; border-radius: 8px; display: inline-block; box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.2);">Proceed to Executive Login</a>
            </div>
            <p style="color: #64748b; font-size: 12px; text-align: center;">Direct Link: <a href="${executiveLoginUrl}" style="color: #2563eb;">${executiveLoginUrl}</a></p>
          </div>
        `,
      });

      // 🟢 PUSH NOTIFICATION TRIGGER: Notify approved executive immediately
      sendPushNotification(userId, {
        title: "🛡️ Executive Clearance Approved!",
        body: `Congratulations ${user.name}! Supreme Admin has granted your Core Team clearance. Tap to enter the Executive Console.`,
        url: "/executive/dashboard"
      }).catch(err => console.error("[Push] Executive clearance notification failed:", err));
    } else {
      await prisma.user.update({
        where: { id: userId },
        data: { role: "STUDENT", isApproved: true } 
      });
    }
    revalidatePath("/admin");
    return { success: true };
  } catch (error) {
    return { error: "Failed to update executive status." };
  }
}

// 🟢 NEW: PLUG & PLAY WORKFLOW ENGINE
export async function plugFormToWorkflow(formId: string) {
  await requireSupremeAdmin();
  try {
    // Transaction ensures only 1 form is connected at a time
    await prisma.$transaction([
      prisma.form.updateMany({ data: { isMaster: false, formMode: "EVENT" } }),
      prisma.form.update({ where: { id: formId }, data: { isMaster: true, formMode: "QUEUE" } })
    ]);

    // 🟢 PUSH NOTIFICATION TRIGGER: Broadcast to all students
    const targetForm = await prisma.form.findUnique({ where: { id: formId }, select: { title: true } });
    broadcastToRole("STUDENT", {
      title: "📝 Master Registration Live!",
      body: `'${targetForm?.title || "New Bulletin Form"}' is now live on the Student Portal. Submit your application today!`,
      url: "/dashboard"
    }).catch(err => console.error("[Push] Form plugged broadcast failed:", err));

    revalidatePath("/admin");
    revalidatePath("/dashboard");
    return { success: true, message: "Form successfully plugged into Presenter Pipeline!" };
  } catch (error) {
    return { error: "Failed to connect form to workflow." };
  }
}

// 🟢 NEW: UNPLUG FROM WORKFLOW ENGINE
export async function unplugFormFromWorkflow(formId: string) {
  await requireSupremeAdmin();
  try {
    await prisma.form.update({
      where: { id: formId },
      data: { isMaster: false, formMode: "EVENT" }
    });
    revalidatePath("/admin");
    revalidatePath("/dashboard");
    return { success: true, message: "Form disconnected from Presenter Pipeline." };
  } catch (error) {
    return { error: "Failed to disconnect form." };
  }
}