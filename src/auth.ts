import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { constantTimeEqual, normalizeEmail, verifyScopedAuthToken } from "@/lib/security";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: string;
      isProfileComplete: boolean;
      rollNumber?: string | null;
      college?: string | null;
      department?: string | null;
    } & DefaultSession["user"];
  }
  interface User {
    role?: string;
    isProfileComplete?: boolean;
    rollNumber?: string | null;
    college?: string | null;
    department?: string | null;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    isProfileComplete?: boolean;
    rollNumber?: string | null;
    college?: string | null;
    department?: string | null;
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 5 * 24 * 60 * 60, // 5 days session expiry
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        mfaProof: { label: "MFA Proof", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.email) return null;

        const email = normalizeEmail(credentials.email as string);
        const password = (credentials.password as string) || "";
        const mfaProof = (credentials.mfaProof as string) || "";

        if (!password && !mfaProof) return null;

        const hasValidMfaProof = mfaProof
          ? Boolean(verifyScopedAuthToken(mfaProof, "mfa_proof", email))
          : false;

        // 1. SUPREME ADMIN CHECK (From .env — strictly requires verified 2FA mfaProof)
        const envAdminEmail = process.env.ADMIN_EMAIL ? normalizeEmail(process.env.ADMIN_EMAIL) : "";
        const envAdminPassword = process.env.ADMIN_PASSWORD || "";

        if (envAdminEmail && constantTimeEqual(email, envAdminEmail)) {
          const passwordValid = password ? constantTimeEqual(password, envAdminPassword) : false;
          if (!hasValidMfaProof && !passwordValid) return null;
          // Enforce MFA even if someone posts raw password directly to NextAuth endpoint
          if (!hasValidMfaProof) {
            throw new Error("TwoFactorRequired");
          }

          let superAdmin = await prisma.user.findUnique({ where: { email: envAdminEmail } });

          if (!superAdmin) {
            superAdmin = await prisma.user.create({
              data: {
                email: envAdminEmail,
                name: "Supreme Admin",
                role: "CLUB_ADMIN",
                emailVerified: new Date(),
                isApproved: true,
                isProfileComplete: true,
              },
            });
          }

          if (superAdmin.isBlacklisted || superAdmin.accountStatus !== "ACTIVE") {
            throw new Error("Account is suspended. Please contact the administrator.");
          }

          return {
            id: superAdmin.id,
            name: superAdmin.name,
            email: superAdmin.email,
            role: superAdmin.role,
            isProfileComplete: superAdmin.isProfileComplete,
            rollNumber: superAdmin.rollNumber,
            college: superAdmin.college,
            department: superAdmin.department,
          };
        }

        // 2. DATABASE USER CHECK (CLUB_ADMIN, EXECUTIVE, STUDENT)
        const user = await prisma.user.findUnique({
          where: { email },
        });

        if (!user) return null;

        // Privileged roles (CLUB_ADMIN & EXECUTIVE) strictly require verified MFA Proof from 2FA action
        if (user.role === "CLUB_ADMIN" || user.role === "EXECUTIVE") {
          if (!hasValidMfaProof) {
            throw new Error("TwoFactorRequired");
          }
        } else {
          if (!user.password || !password) return null;
          const passwordsMatch = await bcrypt.compare(password, user.password);
          if (!passwordsMatch) return null;
        }

        if (user.role === "EXECUTIVE" && !user.isApproved) {
          throw new Error("ExecutiveNotApproved");
        }

        if (user.role === "STUDENT" && !user.emailVerified) {
          throw new Error("UnverifiedEmail");
        }

        if (user.isBlacklisted || user.accountStatus !== "ACTIVE") {
          throw new Error("Account is suspended. Please contact the administrator.");
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isProfileComplete: user.isProfileComplete,
          rollNumber: user.rollNumber,
          college: user.college,
          department: user.department,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.isProfileComplete = user.isProfileComplete;
        token.rollNumber = user.rollNumber;
        token.college = user.college;
        token.department = user.department;
      }

      // Sync verified DB state on session update() instead of blindly trusting client payload
      if (trigger === "update" && token.id) {
        try {
          const freshUser = await prisma.user.findUnique({
            where: { id: token.id },
            select: {
              role: true,
              isProfileComplete: true,
              rollNumber: true,
              college: true,
              department: true,
              isBlacklisted: true,
              accountStatus: true,
            },
          });
          if (freshUser && !freshUser.isBlacklisted && freshUser.accountStatus === "ACTIVE") {
            token.role = freshUser.role;
            token.isProfileComplete = freshUser.isProfileComplete;
            token.rollNumber = freshUser.rollNumber;
            token.college = freshUser.college;
            token.department = freshUser.department;
          }
        } catch (err) {
          console.error("[Auth] Failed to refresh JWT from DB:", err);
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.isProfileComplete = Boolean(token.isProfileComplete);
        session.user.rollNumber = token.rollNumber as string | null;
        session.user.college = token.college as string | null;
        session.user.department = token.department as string | null;
      }
      return session;
    },
  },
});
