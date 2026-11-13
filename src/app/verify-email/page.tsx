import prisma from "@/lib/prisma"; // CRASH FIXED: Centralized connection pool used
import { XCircle, CheckCircle, Loader2, ArrowRight, ShieldCheck, UserCheck, Shield } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

// 1. The Core Server Component that handles the Database Logic
async function VerificationLogic({ searchParams }: { searchParams: Promise<{ token: string }> }) {
  await connection();
  
  const params = await searchParams;
  const token = params.token;
  
  let success = false;
  let message = "Token missing!";
  let userRole: "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN" = "STUDENT";
  let isApproved = false;

  if (token) {
    const existingToken = await prisma.verificationToken.findUnique({
      where: { token },
    });

    if (!existingToken) {
      // Check if user is already verified
      message = "This verification link is invalid or has already been used. If your account is verified, you can proceed to log in.";
    } else if (new Date(existingToken.expires) < new Date()) {
      message = "This verification link has expired. Please log in or register again to receive a fresh link.";
      await prisma.verificationToken.delete({ where: { id: existingToken.id } }).catch(() => {});
    } else {
      // Fetch user to identify their specific role and clearance status
      const user = await prisma.user.findUnique({
        where: { email: existingToken.email },
        select: { id: true, role: true, isApproved: true }
      });

      if (user) {
        userRole = user.role as "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN";
        isApproved = Boolean(user.isApproved);

        // Mark email as verified
        await prisma.user.update({
          where: { email: existingToken.email },
          data: { emailVerified: new Date() },
        });

        // Delete token from database after successful verification
        await prisma.verificationToken.delete({
          where: { id: existingToken.id },
        });

        success = true;
        if (userRole === "EXECUTIVE") {
          message = isApproved
            ? "Your email has been verified! Your Core Team Executive clearance is approved. You can now log in via the Executive Portal."
            : "Your email has been successfully verified! Your Executive registration has been dispatched for Supreme Admin clearance. You will receive an official notification once approved.";
        } else if (userRole === "CLUB_ADMIN") {
          message = "Administrative email verified! You may now sign in to the Supreme Admin Console.";
        } else {
          message = "Your email has been successfully verified! You may now access the Student Portal.";
        }
      } else {
        message = "No registered account was found matching this verification token.";
      }
    }
  }

  // Dynamic Login URL & Label based on Role
  const loginUrl = userRole === "EXECUTIVE" 
    ? "/executive/login" 
    : userRole === "CLUB_ADMIN" 
      ? "/admin/login" 
      : "/login";

  const buttonLabel = userRole === "EXECUTIVE" 
    ? "Proceed to Executive Portal" 
    : userRole === "CLUB_ADMIN" 
      ? "Proceed to Admin Console" 
      : "Proceed to Student Portal";

  return (
    <div className="max-w-md mx-auto mt-10 sm:mt-20 p-5 sm:p-8 clay-card text-center w-full shadow-xl">
      <div className="flex justify-center mb-5 sm:mb-6">
        {success ? (
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-inner border border-emerald-100">
            {userRole === "EXECUTIVE" ? <Shield className="w-9 h-9" /> : <CheckCircle className="w-9 h-9" />}
          </div>
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center shadow-inner border border-red-100">
            <XCircle className="w-9 h-9" />
          </div>
        )}
      </div>

      <div className="mb-3">
        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-block ${
          success ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
        }`}>
          {success ? (userRole === "EXECUTIVE" ? "Executive Clearance" : "Email Verified") : "Verification Notice"}
        </span>
      </div>

      <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2547] mb-2 sm:mb-3">
        {success ? (userRole === "EXECUTIVE" ? "Identity Verified" : "Email Verified!") : "Verification Update"}
      </h1>

      <p className="text-xs sm:text-sm text-slate-600 mb-6 sm:mb-8 font-medium leading-relaxed px-2">
        {message}
      </p>
      
      <div className="space-y-3">
        <Link 
          href={loginUrl} 
          className="clay-btn-primary inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 text-xs sm:text-sm font-bold uppercase tracking-wider shadow-md"
        >
          {buttonLabel} <ArrowRight className="w-4 h-4" />
        </Link>

        <div>
          <Link 
            href="/" 
            className="text-xs font-semibold text-slate-500 hover:text-blue-600 transition-colors inline-block pt-2"
          >
            ← Return to Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}

// 2. The Default Page Component wrapped in a Suspense Boundary
export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token: string }>;
}) {
  return (
    <Suspense 
      fallback={
        <div className="max-w-md mx-auto mt-10 sm:mt-20 p-5 sm:p-8 clay-card text-center flex flex-col items-center">
          <Loader2 className="w-10 h-10 sm:w-12 sm:h-12 text-blue-600 animate-spin mb-4" />
          <h2 className="text-lg sm:text-xl font-bold text-[#0F2547]">Verifying Email...</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">Please wait while we check your secure token.</p>
        </div>
      }
    >
      <VerificationLogic searchParams={searchParams} />
    </Suspense>
  );
}