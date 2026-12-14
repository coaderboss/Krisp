export const instant = false;

import { auth, signOut } from "@/auth";
import prisma from "@/lib/prisma";
import { redirect } from "next/navigation";
import Link from "next/link";
import { LogOut } from "lucide-react";
import AdminUIProvider from "@/components/admin/AdminUIProvider";
import AdminShell from "@/components/admin/AdminShell";
import { normalizeEmail } from "@/lib/security";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  // Strict unauthenticated termination (zero header-based bypass surface)
  if (!session?.user?.id || !session.user.email) {
    redirect("/admin/login");
  }

  // Live Database Security Guard for CLUB_ADMIN (Blocks Stale JWTs, Inactive, & Blacklisted Admins)
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, name: true, role: true, isBlacklisted: true, accountStatus: true },
  }) || await prisma.user.findUnique({
    where: { email: normalizeEmail(session.user.email) },
    select: { id: true, email: true, name: true, role: true, isBlacklisted: true, accountStatus: true },
  });

  if (!dbUser || dbUser.isBlacklisted || dbUser.accountStatus !== "ACTIVE" || dbUser.role !== "CLUB_ADMIN") {
    return (
      <div className="min-h-screen p-4 flex items-center justify-center">
        <div className="max-w-md w-full clay-card p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-100 flex items-center justify-center text-amber-600 font-extrabold text-2xl shadow-inner">
            🔒
          </div>
          <h2 className="text-2xl font-black text-[#0F2547]">Admin Clearance Required</h2>
          <p className="text-xs text-slate-600 leading-relaxed font-medium">
            Your browser is currently signed in with an unauthorized or suspended account (<strong>{session.user.email}</strong>). 
            Please log in using an authorized Club Administrator credential to access the console.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-4">
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/admin/login" });
              }}
              className="w-full sm:w-auto"
            >
              <button
                type="submit"
                className="clay-btn-primary w-full sm:w-auto px-5 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign In as Admin</span>
              </button>
            </form>

            <Link href="/" className="clay-btn w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-blue-600 text-center">
              Return to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  async function handleSignOut() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <AdminUIProvider>
      <AdminShell
        adminEmail={dbUser.email}
        adminName={dbUser.name}
        onSignOutAction={handleSignOut}
      >
        {children}
      </AdminShell>
    </AdminUIProvider>
  );
}
