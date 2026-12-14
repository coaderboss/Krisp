export const DEFAULT_SCREENING_SUBJECT =
  "Cyber Bulletin Screening Invitation — Shortlisted Presenter";

export const DEFAULT_SCREENING_BODY = `Hello {{name}},

Congratulations on advancing to the shortlist for our upcoming Weekly Cybersecurity Video Bulletin.

Your proposed topic "{{topic}}" is scheduled for review during Friday's session (4:00 PM IST at UIET Media Cell).

Please prepare 3 to 4 concise slides covering the core concepts and practical takeaway of your topic.

Best regards,
Cybersecurity Club, UIET CSJM University`;

export type EmailTemplatePreset =
  | "OFFICIAL_INVITE"
  | "ANNOUNCEMENT"
  | "REMINDER_NUDGE"
  | "EXECUTIVE_NOTE"
  | "SECURITY_CODE";

export interface EmailDispatchStyleOptions {
  preset?: EmailTemplatePreset;
  badgeText?: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

export const EMAIL_PRESET_OPTIONS: {
  id: EmailTemplatePreset;
  label: string;
  description: string;
  accentHex: string;
}[] = [
  { id: "OFFICIAL_INVITE", label: "Official Invite", description: "Screening calls & selections", accentHex: "#1D4ED8" },
  { id: "ANNOUNCEMENT", label: "Club Broadcast", description: "Events, workshops & updates", accentHex: "#047857" },
  { id: "REMINDER_NUDGE", label: "Schedule Reminder", description: "Deadlines & follow-ups", accentHex: "#D97706" },
  { id: "EXECUTIVE_NOTE", label: "Executive Note", description: "Direct 1-on-1 messages", accentHex: "#0F2547" },
];

export interface EmailHighlightRow {
  label: string;
  value: string;
}

export interface BrandedEmailOptions {
  preset?: EmailTemplatePreset;
  badgeText?: string;
  title: string;
  subtitle?: string;
  preheader?: string;
  bodyHtml: string;
  codeBox?: string;
  highlightRows?: EmailHighlightRow[];
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}

const PRESET_THEMES: Record<
  EmailTemplatePreset,
  { headerBg: string; badgeBg: string; badgeColor: string; buttonBg: string; accentBorder: string; defaultBadge: string }
> = {
  OFFICIAL_INVITE: {
    headerBg: "#1D4ED8",
    badgeBg: "#DBEAFE",
    badgeColor: "#1E40AF",
    buttonBg: "#2563EB",
    accentBorder: "#93C5FD",
    defaultBadge: "Official Invitation",
  },
  ANNOUNCEMENT: {
    headerBg: "#047857",
    badgeBg: "#D1FAE5",
    badgeColor: "#065F46",
    buttonBg: "#059669",
    accentBorder: "#6EE7B7",
    defaultBadge: "Club Update",
  },
  REMINDER_NUDGE: {
    headerBg: "#0F2547",
    badgeBg: "#FEF3C7",
    badgeColor: "#92400E",
    buttonBg: "#D97706",
    accentBorder: "#FCD34D",
    defaultBadge: "Schedule Reminder",
  },
  EXECUTIVE_NOTE: {
    headerBg: "#0F2547",
    badgeBg: "#E2E8F0",
    badgeColor: "#1E293B",
    buttonBg: "#0F2547",
    accentBorder: "#CBD5E1",
    defaultBadge: "Member Communication",
  },
  SECURITY_CODE: {
    headerBg: "#0F2547",
    badgeBg: "#DBEAFE",
    badgeColor: "#1E40AF",
    buttonBg: "#2563EB",
    accentBorder: "#93C5FD",
    defaultBadge: "Account Verification",
  },
};

function escText(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHref(url?: string): string {
  if (!url) return "";
  try {
    const u = new URL(url.trim());
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {}
  return "";
}

/**
 * Generates an email-client-compatible (Gmail, Outlook, Apple Mail) responsive HTML5 layout
 * with hidden preheader and clean typography to maximize Primary Inbox deliverability.
 */
export function buildBrandedEmailHtml(opts: BrandedEmailOptions): string {
  const preset = opts.preset || "EXECUTIVE_NOTE";
  const theme = PRESET_THEMES[preset];
  const badge = escText(opts.badgeText || theme.defaultBadge);
  const title = escText(opts.title);
  const subtitle = opts.subtitle ? escText(opts.subtitle) : "";
  const safeCtaUrl = safeHref(opts.ctaUrl);
  const safeCtaLabel = opts.ctaLabel ? escText(opts.ctaLabel) : "";
  const footerNote = escText(
    opts.footerNote ||
      "Cybersecurity Club, UIET CSJM University Kanpur. Reply directly to this email if you need any assistance."
  );

  const highlightHtml =
    opts.highlightRows && opts.highlightRows.length > 0
      ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid ${theme.headerBg};border-radius:10px;">
        <tr>
          <td style="padding:14px 16px;">
            ${opts.highlightRows
              .map(
                (r) =>
                  `<div style="margin:4px 0;font-size:13px;line-height:1.5;color:#334155;"><strong style="color:#0F2547;">${escText(r.label)}:</strong> ${escText(r.value)}</div>`
              )
              .join("")}
          </td>
        </tr>
      </table>`
      : "";

  const codeHtml = opts.codeBox
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background-color:#EFF6FF;border:1px dashed ${theme.accentBorder};border-radius:12px;">
        <tr>
          <td align="center" style="padding:18px 16px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#475569;margin-bottom:6px;">One-Time Verification Code</div>
            <div style="font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:800;letter-spacing:7px;color:${theme.headerBg};">${escText(opts.codeBox)}</div>
          </td>
        </tr>
      </table>`
    : "";

  const ctaHtml =
    safeCtaUrl && safeCtaLabel
      ? `
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px auto 6px auto;">
        <tr>
          <td align="center" style="border-radius:10px;background-color:${theme.buttonBg};">
            <a href="${escText(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
              ${safeCtaLabel}
            </a>
          </td>
        </tr>
      </table>`
      : "";

  const isMinimalLetter = preset === "EXECUTIVE_NOTE";
  const headerSection = isMinimalLetter
    ? `
          <tr>
            <td style="border-top:4px solid ${theme.headerBg};padding:22px 26px 14px 26px;border-bottom:1px solid #F1F5F9;background-color:#FFFFFF;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:#475569;margin-bottom:6px;">
                ${badge} &bull; CyberKrisp Club
              </div>
              <h1 style="margin:0;font-size:19px;line-height:1.35;font-weight:700;color:#0F2547;">
                ${title}
              </h1>
              ${subtitle ? `<p style="margin:5px 0 0 0;font-size:13px;line-height:1.4;color:#64748B;">${subtitle}</p>` : ""}
            </td>
          </tr>`
    : `
          <tr>
            <td style="background-color:${theme.headerBg};padding:22px 26px;color:#FFFFFF;">
              <span style="display:inline-block;padding:3px 10px;border-radius:999px;background-color:#FFFFFF;color:${theme.badgeColor};font-size:10px;font-weight:800;letter-spacing:1px;text-transform:uppercase;margin-bottom:8px;">
                ${badge}
              </span>
              <h1 style="margin:0;font-size:20px;line-height:1.3;font-weight:800;color:#FFFFFF;">
                ${title}
              </h1>
              ${subtitle ? `<p style="margin:6px 0 0 0;font-size:13px;line-height:1.4;color:#E2E8F0;">${subtitle}</p>` : ""}
            </td>
          </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#1E293B;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;">
          ${headerSection}
          <tr>
            <td style="padding:24px 26px;font-size:14.5px;line-height:1.68;color:#334155;">
              ${opts.bodyHtml}
              ${highlightHtml}
              ${codeHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:14px 26px;">
              <p style="margin:0;font-size:11.5px;line-height:1.5;color:#64748B;">
                ${footerNote}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&bull;/gi, "•")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const SPAM_PHRASES = [
  "action required",
  "act now",
  "urgent",
  "winner",
  "100% free",
  "guaranteed",
  "click here",
  "limited time",
  "verify immediately",
  "congratulations you won",
];

export interface SpamAnalysisResult {
  score: number;
  level: "GREAT" | "FAIR" | "RISK";
  tips: string[];
}

/**
 * Evaluates subject & body against common Gmail/Outlook spam classifier heuristics.
 */
export function analyzeSpamRisk(subject: string, body: string): SpamAnalysisResult {
  const tips: string[] = [];
  let penalty = 0;

  const cleanSub = (subject || "").trim();
  const cleanBody = (body || "").trim();
  const combinedLower = `${cleanSub} ${cleanBody}`.toLowerCase();

  if (!cleanSub) {
    penalty += 25;
    tips.push("Add a clear, specific subject line.");
  }

  // Emojis in subject often route transactional mail to Promotions/Spam
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(cleanSub)) {
    penalty += 18;
    tips.push("Remove emojis from the Subject line (keeps Primary Inbox score high).");
  }

  // Common spam trigger keywords
  const matchedWords = SPAM_PHRASES.filter((phrase) => combinedLower.includes(phrase));
  if (matchedWords.length > 0) {
    penalty += Math.min(35, matchedWords.length * 14);
    tips.push(`Avoid spam-trigger phrases like "${matchedWords[0]}" — use natural phrasing instead.`);
  }

  // Excessive uppercase words in subject
  const upperWords = cleanSub.split(/\s+/).filter((w) => w.length >= 4 && w === w.toUpperCase() && /[A-Z]/.test(w));
  if (upperWords.length > 0) {
    penalty += 15;
    tips.push("Avoid ALL-CAPS words in the subject line.");
  }

  // Multiple exclamation marks
  if (/!{2,}/.test(cleanSub) || (cleanBody.match(/!/g) || []).length > 3) {
    penalty += 12;
    tips.push("Reduce repeated exclamation marks ('!!').");
  }

  // Excessive external links or free-hosting URLs inside consumer Gmail messages
  const linkCount = (cleanBody.match(/https?:\/\//gi) || []).length;
  if (linkCount > 3) {
    penalty += 12;
    tips.push("Keep external URLs to 1–2 trusted links per email.");
  }
  if (/\.vercel\.app|\.herokuapp\.com|bit\.ly|tinyurl\.com/i.test(cleanBody)) {
    penalty += 10;
    tips.push("Shared subdomain links (.vercel.app / URL shorteners) can trigger filters when sent from @gmail.com.");
  }

  if (cleanBody.length < 40 && cleanBody.length > 0) {
    penalty += 14;
    tips.push("Short 1-word test messages ('hi' / 'test') inside HTML wrappers often land in Spam — write 2+ full sentences.");
  }

  const score = Math.max(10, Math.min(100, 100 - penalty));
  const level = score >= 82 ? "GREAT" : score >= 60 ? "FAIR" : "RISK";
  return { score, level, tips };
}

/**
 * Converts either plain-text paragraphs or a simple HTML fragment into clean, consistent HTML paragraphs.
 * Plain text is escaped safely; raw HTML fragments are returned trimmed (must be sanitized server-side).
 */
export function formatBodyInputToFragment(rawInput: string): string {
  const trimmed = String(rawInput ?? "").trim();
  if (!trimmed) return "";
  const looksLikeHtml = /<(?:p|div|h[1-6]|br|ul|ol|li|strong|b|em|a|blockquote)\b/i.test(trimmed);
  if (looksLikeHtml) return trimmed;
  return trimmed
    .split(/\r?\n\r?\n+/)
    .map((para) => `<p style="margin:0 0 12px 0;">${escText(para).replace(/\r?\n/g, "<br/>")}</p>`)
    .join("");
}
