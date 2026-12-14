"use server";

import prisma from "@/lib/prisma";
import { hash, compare } from "bcryptjs"; 
import { signIn } from "@/auth";
import { randomInt, createHash } from "crypto";
import { AuthError } from "next-auth";
import { enforceActionRateLimit } from "@/lib/ratelimit";
import { sendClubEmail } from "@/lib/mail";
import { buildBrandedEmailHtml } from "@/lib/emailTemplates";
import { hashEphemeralToken, isValidEmail, normalizeEmail, signScopedAuthToken } from "@/lib/security";

export async function registerExecutive(formData: FormData) {
  const name = ((formData.get("name") as string) || "").trim();
  const rollNumber = ((formData.get("rollNumber") as string) || "").trim();
  const rawEmail = (formData.get("email") as string) || "";
  const password = (formData.get("password") as string) || "";

  if (!name || !rollNumber || !rawEmail || !password) {
    return { error: "All fields are required." };
  }
  if (!isValidEmail(rawEmail)) {
    return { error: "Please enter a valid email address." };
  }

  const email = normalizeEmail(rawEmail);
  const rl = await enforceActionRateLimit(`reg_exec_${email}`, 5, 900);
  if (!rl.success) return { error: rl.error };

  // --- STRICT PASSWORD VALIDATION ---
  const strongPasswordRegex = /^(?=.*[A-Z])(?=.*[!@#$\%^&*]).{8,25}$/;
  if (!strongPasswordRegex.test(password)) {
    return { 
      error: "Password must be between 8 and 25 characters, and include at least 1 uppercase letter and 1 special character (!@#$%^&*)." 
    };
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return { error: "Email is already registered." };
  }

  const hashedPassword = await hash(password, 10);

  const newUser = await prisma.user.create({
    data: {
      name,
      email,
      rollNumber,
      password: hashedPassword,
      role: "EXECUTIVE",
      isApproved: false, // Requires admin approval
    }
  });

  // Generate Verification Token (Cryptographically Secure RNG)
  const token = randomInt(100000, 1000000).toString();
  await prisma.verificationToken.create({
    data: {
      email,
      token,
      expires: new Date(Date.now() + 15 * 60 * 1000) // 15 mins
    }
  });

  const verifyLink = `${process.env.NEXT_PUBLIC_APP_URL}/verify-email?token=${token}`;

  await sendClubEmail({
    to: email,
    subject: "Verify your CyberKrisp Executive registration",
    html: buildBrandedEmailHtml({
      preset: "SECURITY_CODE",
      badgeText: "Executive Onboarding",
      title: "Verify Your Email Address",
      subtitle: "Step 1 of your Core Team registration",
      bodyHtml: `
        <p style="margin:0 0 14px 0;">Hello ${name},</p>
        <p style="margin:0;">Click the button below to confirm your email address and complete your Executive registration.</p>
      `,
      ctaLabel: "Verify Executive Email",
      ctaUrl: verifyLink,
      footerNote: "Keep your registration browser tab open while completing verification. Link valid for 15 minutes.",
    }),
  });

  return { success: true, userId: newUser.id, email: newUser.email };
}

// Polling mechanism for frontend to check verification status
export async function checkVerificationStatus(rawEmail: string) {
  if (!isValidEmail(rawEmail)) return { verified: false };
  const email = normalizeEmail(rawEmail);
  const rl = await enforceActionRateLimit(`verify_poll_${email}`, 20, 60);
  if (!rl.success) return { verified: false };

  const user = await prisma.user.findUnique({ where: { email }, select: { emailVerified: true } });
  if (user && user.emailVerified) {
    return { verified: true };
  }
  return { verified: false };
}

// --- EXECUTIVE LOGIN LOGIC ---
export async function generateExecutiveOTP(formData: FormData) {
  const name = ((formData.get("name") as string) || "").trim();
  const rawEmail = (formData.get("email") as string) || "";
  const password = (formData.get("password") as string) || "";

  if (!name || !rawEmail || !password || !isValidEmail(rawEmail)) {
    return { error: "Name, valid Email, and Password are all required." };
  }

  const email = normalizeEmail(rawEmail);
  const rl = await enforceActionRateLimit(`exec_otp_req_${email}`, 5, 600);
  if (!rl.success) return { error: rl.error };

  // 1. Find User by Email
  const user = await prisma.user.findUnique({ where: { email } });
  
  if (!user || user.role !== "EXECUTIVE") {
    return { error: "Access Denied: Executive account not found." };
  }

  if (user.isBlacklisted || user.accountStatus !== "ACTIVE") {
    return { error: "Access Denied: This executive account has been suspended." };
  }

  if (!user.emailVerified) {
    return { error: "Access Denied: Please verify your email address before logging in." };
  }

  // 2. Exact Name Match (Case insensitive check)
  if (user.name?.toLowerCase().trim() !== name.toLowerCase()) {
    return { error: "Invalid Credentials: Name does not match the registered account." };
  }

  // 3. Approval Check
  if (!user.isApproved) {
    return { error: "Access Denied: Your account is pending approval from the Supreme Admin." };
  }

  // 4. Verify Password BEFORE dispatching OTP
  const isValidPassword = await compare(password, user.password || "");
  if (!isValidPassword) {
    return { error: "Invalid Credentials: Password is incorrect." };
  }

  try {
    const token = randomInt(100000, 1000000).toString();
    const hashedToken = hashEphemeralToken("exec_2fa", email, token);
    const expires = new Date(Date.now() + 10 * 60 * 1000); 

    await prisma.twoFactorToken.deleteMany({ where: { email } });
    await prisma.twoFactorToken.create({ data: { email, token: hashedToken, expires } });

    await sendClubEmail({
      to: email,
      subject: "Your CyberKrisp Executive login code",
      html: buildBrandedEmailHtml({
        preset: "SECURITY_CODE",
        badgeText: "Executive 2FA",
        title: "Executive Verification Code",
        subtitle: "Valid for 10 minutes",
        bodyHtml: `<p style="margin:0;">Use this single-use 6-digit code to finish signing in to your Executive Console.</p>`,
        codeBox: token,
      }),
    });

    return { success: true, message: "A secure verification code has been dispatched to your email." };
  } catch (error) {
    console.error("Executive OTP Dispatch Error:", error);
    return { error: "Failed to dispatch the verification code. Please try again." };
  }
}

export async function verifyExecutiveOTPAndLogin(formData: FormData) {
  const rawEmail = (formData.get("email") as string) || "";
  const otp = ((formData.get("otp") as string) || "").trim();

  if (!otp || !isValidEmail(rawEmail)) return { error: "Verification code is required." };

  const email = normalizeEmail(rawEmail);
  const rl = await enforceActionRateLimit(`exec_otp_verify_${email}`, 5, 900);
  if (!rl.success) return { error: rl.error };

  const expectedHash = hashEphemeralToken("exec_2fa", email, otp);
  const existingToken = await prisma.twoFactorToken.findFirst({
    where: { email, token: expectedHash }
  });

  if (!existingToken) return { error: "The provided verification code is invalid." };
  
  if (new Date(existingToken.expires) < new Date()) {
    await prisma.twoFactorToken.deleteMany({ where: { id: existingToken.id } });
    return { error: "The verification code has expired. Please request a new one." };
  }

  const deleted = await prisma.twoFactorToken.deleteMany({ where: { id: existingToken.id, token: expectedHash } });
  if (deleted.count === 0) return { error: "Verification code already used." };

  const mfaProof = signScopedAuthToken("mfa_proof", email, existingToken.id, 60);

  try {
    await signIn("credentials", { email, mfaProof, redirectTo: "/executive/dashboard" });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Authentication failed. Invalid credentials provided." };
    }
    throw error;
  }
}

// ==========================================
// 🟢 EXECUTIVE PASSWORD RESET PIPELINE (CWE-307, CWE-521, CWE-330)
// ==========================================

export async function requestExecutivePasswordReset(formData: FormData) {
  try {
    const name = formData.get("name") as string;
    const email = formData.get("email") as string;

    if (!name || !email) {
      return { error: "Full Name and Registered Email are required." };
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanName = name.toLowerCase().trim();

    // 1. Rate Limiting: Max 3 reset requests per 10 minutes per email
    const rateLimitCheck = await enforceActionRateLimit(`exec_reset_req_${cleanEmail}`, 3, 600);
    if (!rateLimitCheck.success) {
      return { error: rateLimitCheck.error };
    }

    // 2. Fetch User Record
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });

    // 3. Robust Identity Checks
    if (!user || user.role !== "EXECUTIVE") {
      return { error: "Access Denied: No executive account associated with this email." };
    }

    if (!user.isApproved) {
      return { error: "Access Denied: Your account is pending administrative approval." };
    }

    if (user.isBlacklisted || user.accountStatus === "SUSPENDED" || user.accountStatus === "DELETED") {
      return { error: "Access Denied: This account has been deactivated or suspended." };
    }

    if (user.name?.toLowerCase().trim() !== cleanName) {
      return { error: "Verification Failed: Provided name does not match our registered records." };
    }

    // 4. Generate Cryptographically Secure 6-digit OTP
    const otp = randomInt(100000, 1000000).toString();
    const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry

    // 5. Store SHA-256 Hash of (Email + OTP) to prevent cleartext token exposure & collisions
    const hashedToken = createHash("sha256").update(`${cleanEmail}:${otp}`).digest("hex");

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken: hashedToken,
        resetTokenExpiry: expires,
      },
    });

    // 6. SMTP Email Dispatch
    await sendClubEmail({
      to: cleanEmail,
      subject: "Your CyberKrisp Executive password reset code",
      html: buildBrandedEmailHtml({
        preset: "SECURITY_CODE",
        badgeText: "Password Recovery",
        title: "Executive Password Reset Code",
        subtitle: "Single-use verification code valid for 10 minutes",
        bodyHtml: `<p style="margin:0;">Enter this 6-digit code in the Executive password recovery form to choose a new password.</p>`,
        codeBox: otp,
        footerNote: "If you did not initiate this reset request, inform your club administrator.",
      }),
    });

    return { success: true, message: "A 6-digit verification code has been dispatched to your email." };
  } catch (error: unknown) {
    console.error("Executive Reset Request Error:", error);
    return { error: "Failed to dispatch verification code. Please try again later." };
  }
}

export async function verifyExecutiveOTPAndResetPassword(formData: FormData) {
  try {
    const email = formData.get("email") as string;
    const otp = formData.get("otp") as string;
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (!email || !otp || !password || !confirmPassword) {
      return { error: "All fields are required." };
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanOtp = otp.trim();

    // 1. Rate Limiting: Max 5 attempts per 15 minutes to prevent OTP brute-forcing
    const rateLimitCheck = await enforceActionRateLimit(`exec_reset_verify_${cleanEmail}`, 5, 900);
    if (!rateLimitCheck.success) {
      return { error: rateLimitCheck.error };
    }

    // 2. Password Confirmation Match
    if (password !== confirmPassword) {
      return { error: "Passwords do not match. Please verify your input." };
    }

    // 3. Strict Password Policy (CWE-521)
    const strongPasswordRegex = /^(?=.*[A-Z])(?=.*[!@#$%^&*])(?=.*[0-9]).{8,25}$/;
    if (!strongPasswordRegex.test(password)) {
      return {
        error: "Password must be 8-25 characters long and contain at least 1 uppercase letter, 1 number, and 1 special character (!@#$%^&*)."
      };
    }

    // 4. Fetch User
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user || user.role !== "EXECUTIVE") {
      return { error: "Invalid request. Executive record not found." };
    }

    if (!user.resetToken || !user.resetTokenExpiry) {
      return { error: "No active password reset request found. Please request a new code." };
    }

    // 5. Expiry Check
    if (new Date() > new Date(user.resetTokenExpiry)) {
      await prisma.user.update({
        where: { id: user.id },
        data: { resetToken: null, resetTokenExpiry: null },
      });
      return { error: "Verification code has expired. Please request a new one." };
    }

    // 6. Verify SHA-256 Hash of OTP
    const expectedHash = createHash("sha256").update(`${cleanEmail}:${cleanOtp}`).digest("hex");
    if (user.resetToken !== expectedHash) {
      return { error: "Invalid verification code. Please check your email and try again." };
    }

    // 7. Secure Bcrypt Hash & Atomic Invalidation of Token
    const hashedPassword = await hash(password, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

    return { success: true, message: "Password updated successfully! You can now log in." };
  } catch (error: unknown) {
    console.error("Executive Reset Verification Error:", error);
    return { error: "An error occurred while resetting your password. Please try again." };
  }
}