import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { normalizeEmail } from "@/lib/sanitize";

export {
  escapeHtml,
  normalizeEmail,
  isValidEmail,
  sanitizeHtmlContent,
  sanitizeExternalUrl,
  isSafeInlineDataUri,
  sanitizeCsvCell,
} from "@/lib/sanitize";

/**
 * Constant-time string comparison via SHA-256 digesting (eliminates length-oracle timing leaks).
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

/**
 * Hashes ephemeral OTP/reset tokens with SHA-256 so DB leaks never expose raw tokens.
 */
export function hashEphemeralToken(scope: string, identifier: string, token: string): string {
  return createHash("sha256")
    .update(`${scope}:${normalizeEmail(identifier)}:${token.trim()}`)
    .digest("hex");
}

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error("Critical Security Error: AUTH_SECRET is not configured.");
  }
  return secret;
}

interface SignedAuthPayload {
  purpose: "pre_auth" | "mfa_proof";
  email: string;
  ref: string;
  exp: number;
}

/**
 * Signs a short-lived HMAC-SHA256 proof token used between 2FA steps and NextAuth authorize().
 */
export function signScopedAuthToken(
  purpose: SignedAuthPayload["purpose"],
  email: string,
  ref: string = randomBytes(12).toString("hex"),
  ttlSeconds: number = 600
): string {
  const payload: SignedAuthPayload = {
    purpose,
    email: normalizeEmail(email),
    ref,
    exp: Date.now() + ttlSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyScopedAuthToken(
  token: string,
  expectedPurpose: SignedAuthPayload["purpose"],
  expectedEmail: string
): SignedAuthPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
    if (!constantTimeEqual(sig, expectedSig)) return null;

    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SignedAuthPayload;
    if (
      payload.purpose !== expectedPurpose ||
      payload.email !== normalizeEmail(expectedEmail) ||
      typeof payload.exp !== "number" ||
      Date.now() > payload.exp
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function canonicalizeValue(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(canonicalizeValue);
  if (val && typeof val === "object") {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      sorted[k] = canonicalizeValue((val as Record<string, unknown>)[k]);
    }
    return sorted;
  }
  return val;
}

/**
 * Computes deterministic HMAC-SHA256 seal over canonicalized form answers to detect DB tampering.
 */
export function computeResponseIntegrityHash(
  formId: string,
  userId: string,
  answers: unknown
): string {
  const canonical = JSON.stringify({
    formId,
    userId,
    answers: canonicalizeValue(answers ?? {}),
  });
  return createHmac("sha256", getSigningSecret())
    .update(canonical, "utf8")
    .digest("hex");
}

export function verifyResponseIntegrityHash(
  formId: string,
  userId: string,
  answers: unknown,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash) return false;
  try {
    const expected = computeResponseIntegrityHash(formId, userId, answers);
    return constantTimeEqual(expected, storedHash);
  } catch {
    return false;
  }
}
