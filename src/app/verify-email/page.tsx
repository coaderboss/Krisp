import prisma from "@/lib/prisma";
import { XCircle, CheckCircle, Loader2, ArrowRight, ShieldCheck, Shield } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

type VerificationOutcome = {
  done: boolean;
  success: boolean;
  message: string;
  userRole: "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN";
  isApproved: boolean;
  tokenValid?: boolean;
};

async function confirmEmailVerificationAction(token: string): Promise<VerificationOutcome> {
  "use server";
  if (!token || typeof token !== "string") {
    return { done: true, success: false, message: "Verification token missing or malformed.", userRole: "STUDENT", isApproved: false };
  }

  try {
    const existingToken = await prisma.verificationToken.findUnique({ where: { token } });

    if (!existingToken) {
      return {
        done: true,
        success: false,
        message: "This verification link is invalid or has already been used. If your account is verified, you can proceed to log in.",
        userRole: "STUDENT",
        isApproved: false,
      };
    }

    if (new Date(existingToken.expires) < new Date()) {
      await prisma.verificationToken.deleteMany({ where: { id: existingToken.id } }).catch(() => {});
      return {
        done: true,
        success: false,
        message: "This verification link has expired. Please register or log in again to receive a fresh link.",
        userRole: "STUDENT",
        isApproved: false,
      };
    }

    const user = await prisma.user.findUnique({
      where: { email: existingToken.email },
      select: { id: true, role: true, isApproved: true },
    });

    if (!user) {
      return {
        done: true,
        success: false,
        message: "No registered account was found matching this verification token.",
        userRole: "STUDENT",
        isApproved: false,
      };
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: new Date() },
      }),
      prisma.verificationToken.delete({
        where: { id: existingToken.id },
      }),
    ]);

    const role = user.role as "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN";
    const isApproved = Boolean(user.isApproved);

    let msg = "Your email has been successfully verified! You may now access the Student Portal.";
    if (role === "EXECUTIVE") {
      msg = isApproved
        ? "Your email has been verified! Your Core Team Executive clearance is approved. You can now log in via the Executive Portal."
        : "Your email has been verified! Your Executive registration is awaiting Supreme Admin approval. We will notify you once cleared.";
    } else if (role === "CLUB_ADMIN") {
      msg = "Administrative email verified! You may now sign in to the Supreme Admin Console.";
    }

    return { done: true, success: true, message: msg, userRole: role, isApproved };
  } catch (err) {
    console.error("Verify Email Action Error:", err);
    return {
      done: true,
      success: false,
      message: "Verification could not be completed due to a server error. Please try again.",
      userRole: "STUDENT",
      isApproved: false,
    };
  }
}

async function VerificationLogic({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; verified?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const token = typeof rawToken === "string" ? rawToken.trim() : "";

  let previewState: {
    status: "PROMPT" | "SUCCESS" | "ERROR";
    message: string;
    role: "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN";
    isApproved: boolean;
  } = {
    status: "ERROR",
    message: "Verification token missing!",
    role: "STUDENT",
    isApproved: false,
  };

  if (params.verified === "1") {
    previewState = {
      status: "SUCCESS",
      message: "Email verification completed successfully. You may proceed to your portal.",
      role: "STUDENT",
      isApproved: true,
    };
  } else if (token) {
    // Read-only check on GET so automated email security scanners prefetching links NEVER consume the token!
    const existingToken = await prisma.verificationToken.findUnique({
      where: { token },
      select: { email: true, expires: true },
    });

    if (!existingToken) {
      previewState = {
        status: "ERROR",
        message: "This verification link is invalid or has already been used.",
        role: "STUDENT",
        isApproved: false,
      };
    } else if (new Date(existingToken.expires) < new Date()) {
      previewState = {
        status: "ERROR",
        message: "This verification link has expired. Please register again to get a new link.",
        role: "STUDENT",
        isApproved: false,
      };
    } else {
      const user = await prisma.user.findUnique({
        where: { email: existingToken.email },
        select: { role: true, isApproved: true, emailVerified: true },
      });
      if (!user) {
        previewState = {
          status: "ERROR",
          message: "No registered account was found matching this verification link.",
          role: "STUDENT",
          isApproved: false,
        };
      } else {
        previewState = {
          status: "PROMPT",
          message: `Ready to verify ${existingToken.email}. Click confirm below to activate your account.`,
          role: user.role as "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN",
          isApproved: Boolean(user.isApproved),
        };
      }
    }
  }

  const loginUrl =
    previewState.role === "EXECUTIVE"
      ? "/executive/login"
      : previewState.role === "CLUB_ADMIN"
      ? "/admin/login"
      : "/login";

  const buttonLabel =
    previewState.role === "EXECUTIVE"
      ? previewState.isApproved
        ? "Proceed to Executive Portal"
        : "View Application Status"
      : previewState.role === "CLUB_ADMIN"
      ? "Proceed to Admin Console"
      : "Proceed to Student Portal";

  async function handleConfirm() {
    "use server";
    const { redirect } = await import("next/navigation");
    const res = await confirmEmailVerificationAction(token);
    if (res.success) {
      const target =
        res.userRole === "EXECUTIVE"
          ? "/executive/login?verified=1"
          : res.userRole === "CLUB_ADMIN"
          ? "/admin/login?verified=1"
          : "/verify-email?verified=1";
      redirect(target);
    }
    redirect("/verify-email");
  }

  return (
    <div className="px-4 w-full">
      <div className="max-w-md mx-auto mt-10 sm:mt-20 p-5 sm:p-8 clay-card text-center w-full shadow-xl">
        <div className="flex justify-center mb-5 sm:mb-6">
          {previewState.status === "SUCCESS" || previewState.status === "PROMPT" ? (
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-inner border border-emerald-100">
              {previewState.role === "EXECUTIVE" ? <Shield className="w-9 h-9" /> : <CheckCircle className="w-9 h-9" />}
            </div>
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center shadow-inner border border-red-100">
              <XCircle className="w-9 h-9" />
            </div>
          )}
        </div>

        <div className="mb-3">
          <span
            className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-block ${
              previewState.status === "ERROR" ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {previewState.status === "PROMPT"
              ? "Confirm Verification"
              : previewState.status === "SUCCESS"
              ? "Email Verified"
              : "Verification Notice"}
          </span>
        </div>

        <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2547] mb-2 sm:mb-3">
          {previewState.status === "PROMPT"
            ? "Confirm Your Email"
            : previewState.status === "SUCCESS"
            ? "Email Verified!"
            : "Verification Update"}
        </h1>

        <p className="text-xs sm:text-sm text-slate-600 mb-6 sm:mb-8 font-medium leading-relaxed px-2">
          {previewState.message}
        </p>

        <div className="space-y-3">
          {previewState.status === "PROMPT" ? (
            <form action={handleConfirm}>
              <button
                type="submit"
                className="clay-btn-primary inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 text-xs sm:text-sm font-bold uppercase tracking-wider shadow-md cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Confirm & Activate Account</span>
              </button>
            </form>
          ) : (
            <Link
              href={loginUrl}
              className="clay-btn-primary inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 text-xs sm:text-sm font-bold uppercase tracking-wider shadow-md"
            >
              {buttonLabel} <ArrowRight className="w-4 h-4" />
            </Link>
          )}

          <div>
            <Link href="/" className="text-xs font-semibold text-slate-500 hover:text-blue-600 transition-colors inline-block pt-2">
              ← Return to Homepage
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; verified?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="px-4 w-full">
          <div className="max-w-md mx-auto mt-10 sm:mt-20 p-5 sm:p-8 clay-card text-center flex flex-col items-center">
            <Loader2 className="w-10 h-10 sm:w-12 sm:h-12 text-blue-600 animate-spin mb-4" />
            <h2 className="text-lg sm:text-xl font-bold text-[#0F2547]">Verifying Email...</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-2">Please wait while we check your secure token.</p>
          </div>
        </div>
      }
    >
      <VerificationLogic searchParams={searchParams} />
    </Suspense>
  );
}
