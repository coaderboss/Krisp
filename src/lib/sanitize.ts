import DOMPurify from "isomorphic-dompurify";

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const CSV_FORMULA_PREFIX_RE = /^[\t\r\n ]*[=+\-@]/;

/**
 * Single-pass O(N) HTML entity escaping for untrusted text interpolated into HTML emails/templates.
 */
export function escapeHtml(input: unknown): string {
  const str = String(input ?? "");
  return str.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
}

/**
 * Normalizes an email address for consistent case-insensitive lookups across auth and Prisma.
 */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Strict RFC-safe single email validator blocking RFC 5322 comments, semicolons, angle brackets, and CRLF.
 */
export function isValidEmail(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const email = normalizeEmail(raw);
  if (email.length < 5 || email.length > 254) return false;
  if (/[;<>\(\)\r\n\s,]/.test(email)) return false;
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email);
}

/**
 * Universal SSR + CSR HTML sanitizer backed by isomorphic-dompurify.
 * Eliminates SSR pass-through, SVG/MathML XSS, inline CSS injection, and dangerous URI schemes.
 */
export function sanitizeHtmlContent(html: string): string {
  if (!html || typeof html !== "string") return "";
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "p", "br", "strong", "b", "em", "i", "u", "s",
      "ul", "ol", "li", "h1", "h2", "h3", "h4",
      "blockquote", "code", "pre", "a", "span", "div", "hr",
    ],
    ALLOWED_ATTR: ["href", "target", "rel", "class"],
    FORBID_TAGS: [
      "script", "style", "svg", "math", "iframe", "object",
      "embed", "form", "input", "textarea", "select", "base", "meta", "link",
    ],
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
  });
}

/**
 * Strict URL validator allowing only https: (or safe relative /uploads/ when permitted).
 * Optionally enforces exact hostname or subdomain suffix matching.
 */
export function sanitizeExternalUrl(
  rawUrl: unknown,
  opts?: { allowedHostSuffixes?: readonly string[]; allowRelativeUploadPath?: boolean }
): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (trimmed.startsWith("//")) return null;

  if (opts?.allowRelativeUploadPath && trimmed.startsWith("/uploads/")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const isDevLocal =
      process.env.NODE_ENV !== "production" &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

    if (parsed.protocol !== "https:" && !isDevLocal) {
      return null;
    }

    if (opts?.allowedHostSuffixes && opts.allowedHostSuffixes.length > 0) {
      const host = parsed.hostname.toLowerCase();
      const matched = opts.allowedHostSuffixes.some(
        (suffix) => host === suffix || host.endsWith(`.${suffix}`)
      );
      if (!matched) return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Checks whether a data: URI is strictly a safe raster image or PDF (explicitly blocks data:image/svg+xml & data:text/html).
 */
export function isSafeInlineDataUri(val: unknown): val is string {
  if (typeof val !== "string") return false;
  return /^data:(application\/pdf|image\/(png|jpe?g|webp|gif));base64,[a-z0-9+/=]+$/i.test(val.trim());
}

/**
 * Formula-injection safe CSV cell & header sanitizer (CWE-1236).
 */
export function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? "").replace(/[\r\n]+/g, " ").trim();

  if (str.startsWith("data:") && str.length > 200) {
    str = "[Embedded File - View in Admin Vault]";
  } else if (str.length > 30000) {
    str = str.slice(0, 30000) + "... [Truncated]";
  }

  if (CSV_FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }

  return `"${str.replace(/"/g, '""')}"`;
}
