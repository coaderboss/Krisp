"use server";
import bcrypt from "bcryptjs";
import { signIn } from "@/auth";
import { AuthError } from "next-auth";
import prisma from "@/lib/prisma";
import { v4 as uuidv4 } from "uuid";
import { sendVerificationEmail, sendTwoFactorTokenEmail, sendClubEmail } from "@/lib/mail";
import { buildBrandedEmailHtml } from "@/lib/emailTemplates";
import crypto from "crypto";
import { enforceActionRateLimit } from "@/lib/ratelimit";
import {
  constantTimeEqual,
  hashEphemeralToken,
  isValidEmail,
  normalizeEmail,
  signScopedAuthToken,
  verifyScopedAuthToken,
} from "@/lib/security";
import { recordAuditLog } from "@/lib/guards";

const STRONG_PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*[!@#$%^&*]).{8,25}$/;

export async function registerStudent(formData: FormData) {
  const name = ((formData.get("name") as string) || "").trim();
  const rawEmail = (formData.get("email") as string) || "";
  const password = (formData.get("password") as string) || "";

  if (!name || !rawEmail || !password) return { error: "All fields are required!" };
  if (!isValidEmail(rawEmail)) return { error: "Please enter a valid email address." };

  const email = normalizeEmail(rawEmail);

  if (!STRONG_PASSWORD_REGEX.test(password)) {
    return {
      error: "Password must be between 8 and 25 characters, and include at least 1 uppercase letter and 1 special character (!@#$%^&*).",
    };
  }

  const rl = await enforceActionRateLimit(`reg_student_${email}`, 5, 900);
  if (!rl.success) return { error: rl.error };

  try {
    // Check existence BEFORE running costly bcrypt hash (DoS mitigation)
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser?.emailVerified) {
      return { error: "This email is already verified and registered! Please log in." };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    if (existingUser) {
      await prisma.user.update({
        where: { email },
        data: { password: hashedPassword, name },
      });
      await prisma.verificationToken.deleteMany({ where: { email } });
    } else {
      await prisma.user.create({
        data: { name, email, password: hashedPassword, role: "STUDENT" },
      });
    }

    const token = uuidv4();
    const expires = new Date(Date.now() + 3600 * 1000);

    await prisma.verificationToken.create({
      data: { email, token, expires },
    });

    await sendVerificationEmail(email, token);
    return { success: true, message: "Verification email has been sent. Please check your inbox!" };
  } catch (error) {
    console.error("Registration Error:", error);
    return { error: "Registration failed. Please try again." };
  }
}

export async function loginStudent(formData: FormData) {
  const rawEmail = (formData.get("email") as string) || "";
  const password = (formData.get("password") as string) || "";

  if (!isValidEmail(rawEmail) || !password) {
    return { error: "Invalid email or password." };
  }

  const email = normalizeEmail(rawEmail);
  const rl = await enforceActionRateLimit(`login_student_${email}`, 8, 300);
  if (!rl.success) return { error: rl.error };

  try {
    const existingUser = await prisma.user.findUnique({ where: { email } });

    if (!existingUser || !existingUser.password) {
      return { error: "Invalid email or password." };
    }

    if (!existingUser.emailVerified) {
      return { error: "Please verify your email before logging in. Check your inbox for the verification link." };
    }

    if (existingUser.role === "EXECUTIVE") {
      return {
        error: "Core Team Account Detected: Executive accounts require Two-Factor Authentication (OTP). Please sign in via the Executive Login portal.",
        role: "EXECUTIVE",
      };
    }

    if (existingUser.role === "CLUB_ADMIN") {
      return {
        error: "Administrative Account Detected: Supreme Admin accounts must sign in via the Admin Console.",
        role: "CLUB_ADMIN",
      };
    }

    if (existingUser.role !== "STUDENT") {
      return { error: "Access Denied: This portal is restricted to registered students." };
    }

    await signIn("credentials", { email, password, redirectTo: "/dashboard" });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Invalid email or password." };
    }
    throw error;
  }
}

export async function generateAdminOTP(formData: FormData) {
  const rawEmail = (formData.get("email") as string) || "";
  const password = (formData.get("password") as string) || "";

  if (!rawEmail || !password) {
    return { error: "Both email and password are required to proceed." };
  }
  if (!isValidEmail(rawEmail)) {
    return { error: "Invalid email format." };
  }

  const email = normalizeEmail(rawEmail);

  // Strict 2FA Dispatch Rate Limit (Stops password spraying & email flooding)
  const rl = await enforceActionRateLimit(`admin_otp_req_${email}`, 5, 600);
  if (!rl.success) return { error: rl.error };

  const envAdminEmail = process.env.ADMIN_EMAIL ? normalizeEmail(process.env.ADMIN_EMAIL) : "";
  const envAdminPassword = process.env.ADMIN_PASSWORD || "";

  if (envAdminEmail && constantTimeEqual(email, envAdminEmail)) {
    if (!envAdminPassword || !constantTimeEqual(password, envAdminPassword)) {
      return { error: "Invalid credentials." };
    }
    const existingRoot = await prisma.user.findUnique({
      where: { email },
      select: { isBlacklisted: true, accountStatus: true },
    });
    if (existingRoot && (existingRoot.isBlacklisted || existingRoot.accountStatus !== "ACTIVE")) {
      return { error: "Access Denied: This administrator account is suspended." };
    }
  } else {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.role !== "CLUB_ADMIN" || user.isBlacklisted || user.accountStatus !== "ACTIVE") {
      return { error: "Access Denied: This account lacks administrative privileges." };
    }
    if (!user.password || !(await bcrypt.compare(password, user.password))) {
      return { error: "Invalid credentials." };
    }
  }

  try {
    // Inclusive upper bound 100000..999999 via 1000000
    const token = crypto.randomInt(100000, 1000000).toString();
    const hashedToken = hashEphemeralToken("admin_2fa", email, token);
    const expires = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.twoFactorToken.deleteMany({ where: { email } });
    const createdToken = await prisma.twoFactorToken.create({
      data: { email, token: hashedToken, expires },
    });

    if (process.env.NODE_ENV !== "production") {
      console.log(`\n========================================`);
      console.log(`🔐 [DEV MODE] ADMIN LOGIN OTP: ${token}`);
      console.log(`========================================\n`);
    }

    try {
      await sendTwoFactorTokenEmail(email, token);
    } catch (mailErr) {
      console.error("Mail Dispatch Error:", mailErr);
      if (process.env.NODE_ENV === "production") {
        return { error: "Failed to dispatch 2FA email. Check SMTP settings." };
      }
    }

    // Issue HMAC Pre-Auth Token so client does NOT hold plaintext password across Step 2
    const preAuthToken = signScopedAuthToken("pre_auth", email, createdToken.id, 600);

    return {
      success: true,
      preAuthToken,
      message: "A secure 6-digit verification code has been dispatched.",
    };
  } catch {
    return { error: "Failed to dispatch the verification code. Please try again." };
  }
}

export async function verifyAdminOTPAndLogin(formData: FormData) {
  const rawEmail = (formData.get("email") as string) || "";
  const preAuthToken = (formData.get("preAuthToken") as string) || "";
  const otp = ((formData.get("otp") as string) || "").trim();

  if (!rawEmail || !otp || !preAuthToken) {
    return { error: "Verification session and 6-digit code are required." };
  }
  if (!isValidEmail(rawEmail)) {
    return { error: "Invalid verification payload." };
  }

  const email = normalizeEmail(rawEmail);

  // Strict OTP Brute-Force Rate Limit (Max 5 verification attempts per 15 mins)
  const rl = await enforceActionRateLimit(`admin_otp_verify_${email}`, 5, 900);
  if (!rl.success) return { error: rl.error };

  // Verify Step-1 HMAC preAuthToken
  const verifiedPreAuth = verifyScopedAuthToken(preAuthToken, "pre_auth", email);
  if (!verifiedPreAuth) {
    return { error: "Login session expired. Please re-enter your credentials." };
  }

  const expectedTokenHash = hashEphemeralToken("admin_2fa", email, otp);
  const existingToken = await prisma.twoFactorToken.findFirst({
    where: {
      id: verifiedPreAuth.ref,
      email,
      token: expectedTokenHash,
    },
  });

  if (!existingToken) {
    return { error: "The provided verification code is invalid." };
  }

  if (new Date(existingToken.expires) < new Date()) {
    await prisma.twoFactorToken.deleteMany({ where: { id: existingToken.id } });
    return { error: "The verification code has expired. Please request a new one." };
  }

  // Atomic one-time token consumption
  const deleted = await prisma.twoFactorToken.deleteMany({
    where: { id: existingToken.id, token: expectedTokenHash },
  });
  if (deleted.count === 0) {
    return { error: "Verification code already used. Please request a new one." };
  }

  await recordAuditLog({
    actorEmail: email,
    actorRole: "CLUB_ADMIN",
    action: "ADMIN_2FA_LOGIN",
    targetType: "Session",
    metadata: { verifiedAt: new Date().toISOString() },
  });

  // Short-lived (60s) MFA Proof validated directly inside NextAuth authorize()
  const mfaProof = signScopedAuthToken("mfa_proof", email, existingToken.id, 60);

  try {
    await signIn("credentials", { email, mfaProof, redirectTo: "/admin/dashboard" });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Final authentication phase failed. Please verify your credentials." };
    }
    throw error;
  }
}

export async function sendPasswordResetLink(formData: FormData) {
  try {
    const rawEmail = (formData.get("email") as string) || "";
    if (!rawEmail || !isValidEmail(rawEmail)) {
      return { error: "Valid email address is required." };
    }

    const email = normalizeEmail(rawEmail);

    const rateLimitCheck = await enforceActionRateLimit(`reset_${email}`, 3, 300);
    if (!rateLimitCheck.success) {
      return { error: rateLimitCheck.error };
    }

    const user = await prisma.user.findUnique({ where: { email } });

    // Prevent email enumeration & block student reset flow for CLUB_ADMIN (.env managed)
    if (!user || user.role === "CLUB_ADMIN") {
      return { success: true };
    }

    const rawResetToken = crypto.randomBytes(32).toString("hex");
    const hashedResetToken = hashEphemeralToken("student_pw_reset", "global", rawResetToken);
    const resetTokenExpiry = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken: hashedResetToken,
        resetTokenExpiry,
      },
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const resetUrl = `${appUrl}/reset-password?token=${rawResetToken}`;

    const brandedHtml = buildBrandedEmailHtml({
      preset: "SECURITY_CODE",
      badgeText: "Password Reset",
      title: "Reset Your Portal Password",
      subtitle: "Valid for 15 minutes",
      bodyHtml: `
        <p style="margin:0 0 14px 0;">Hello,</p>
        <p style="margin:0 0 14px 0;">We received a password reset request for your CyberKrisp Student Portal account. Use the button below to choose a new password. This link stays valid for <strong>15 minutes</strong>.</p>
      `,
      ctaLabel: "Choose New Password",
      ctaUrl: resetUrl,
      footerNote: "If you did not request a password change, you can ignore this email — your account remains protected.",
    });

    await sendClubEmail({
      to: email,
      subject: "Reset your CyberKrisp Student Portal password",
      html: brandedHtml,
    });

    return { success: true };
  } catch (error) {
    console.error("Forgot Password SMTP Error:", error);
    return { error: "Failed to dispatch the reset email. Please try again later." };
  }
}

export async function resetPassword(formData: FormData) {
  try {
    const rawToken = (formData.get("token") as string) || "";
    const password = (formData.get("password") as string) || "";

    if (!rawToken || !password) return { error: "Invalid request payload." };

    if (!STRONG_PASSWORD_REGEX.test(password)) {
      return {
        error: "Password must be between 8 and 25 characters, and include at least 1 uppercase letter and 1 special character (!@#$%^&*).",
      };
    }

    const hashedToken = hashEphemeralToken("student_pw_reset", "global", rawToken);

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ resetToken: hashedToken }, { resetToken: rawToken }],
        resetTokenExpiry: { gt: new Date() },
      },
    });

    if (!user || user.role === "CLUB_ADMIN") {
      return { error: "This reset link is invalid or has expired. Please request a new one." };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

    return { success: true, message: "Password updated successfully. You can now log in." };
  } catch (error) {
    console.error("Password Reset Execution Error:", error);
    return { error: "An error occurred while resetting your password. Please try again." };
  }
}
