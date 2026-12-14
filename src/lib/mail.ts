import nodemailer from "nodemailer";
import { buildBrandedEmailHtml, htmlToPlainText } from "@/lib/emailTemplates";

function createSmtpTransporter() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 465);
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      pool: true,
      maxConnections: 3,
      maxMessages: 50,
      rateDelta: 1000,
      rateLimit: 2,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  return nodemailer.createTransport({
    service: "gmail",
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
    rateDelta: 1000,
    rateLimit: 2,
    auth: {
      user: process.env.GMAIL_EMAIL,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
}

// --- SINGLETON POOLED TRANSPORTER (Optimizes Server Memory, Rate Pacing & Deliverability) ---
export const transporter = createSmtpTransporter();

export function getCanonicalSenderAddress(): string {
  return process.env.SMTP_FROM_EMAIL || process.env.GMAIL_EMAIL || process.env.EMAIL_USER || "noreply@cyberkrisp.club";
}

export function getCanonicalFromHeader(): string {
  const name = (process.env.SMTP_FROM_NAME || "CyberKrisp Club").replace(/"/g, "");
  return `"${name}" <${getCanonicalSenderAddress()}>`;
}

export interface SendClubEmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

/**
 * Centralized deliverability-hardened email dispatcher:
 * - Consistent From identity & Reply-To header
 * - Multipart HTML + plain-text pair (prevents MIME_HTML_ONLY spam score)
 * - Clean Entity Reference header for thread deduplication
 */
export async function sendClubEmail({
  to,
  subject,
  html,
  text,
  replyTo,
}: SendClubEmailParams) {
  const senderAddr = getCanonicalSenderAddress();
  const explicitReplyTo = replyTo || process.env.REPLY_TO_EMAIL;
  return transporter.sendMail({
    from: getCanonicalFromHeader(),
    to,
    ...(explicitReplyTo && explicitReplyTo.toLowerCase() !== senderAddr.toLowerCase()
      ? { replyTo: explicitReplyTo }
      : {}),
    subject,
    html,
    text: text || htmlToPlainText(html),
  });
}

export const sendVerificationEmail = async (email: string, token: string) => {
  const domain = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const confirmLink = `${domain}/verify-email?token=${token}`;

  const html = buildBrandedEmailHtml({
    preset: "SECURITY_CODE",
    badgeText: "Student Portal Verification",
    title: "Confirm Your Email Address",
    subtitle: "Complete your CyberKrisp Student Portal registration",
    preheader: "Verify your email address to activate your CyberKrisp Student Portal account.",
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hello,</p>
      <p style="margin:0 0 14px 0;">Your account on the <strong>CyberKrisp Student Portal</strong> has been created. Please confirm your email address using the button below to finish onboarding.</p>
    `,
    ctaLabel: "Verify Email Address",
    ctaUrl: confirmLink,
    footerNote: "This verification link expires in 1 hour. If you did not register an account, you can safely ignore this message.",
  });

  await sendClubEmail({
    to: email,
    subject: "Verify your CyberKrisp Student Portal email",
    html,
  });
};

export const sendTwoFactorTokenEmail = async (email: string, token: string) => {
  const html = buildBrandedEmailHtml({
    preset: "SECURITY_CODE",
    badgeText: "Admin Two-Factor Sign-In",
    title: "Admin Verification Code",
    subtitle: "Single-use security OTP valid for 10 minutes",
    preheader: `Your CyberKrisp verification code is ${token}. Valid for 10 minutes.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello Administrator,</p>
      <p style="margin:0;">Enter the 6-digit verification code below to authorize your sign-in to the CyberKrisp Admin Workspace.</p>
    `,
    codeBox: token,
    footerNote: "Never share this code with anyone. If you did not request sign-in access, reset your credentials immediately.",
  });

  await sendClubEmail({
    to: email,
    subject: "Your CyberKrisp Admin verification code",
    html,
  });
};
