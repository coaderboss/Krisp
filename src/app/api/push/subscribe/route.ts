import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { sanitizeExternalUrl } from "@/lib/security";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const rawEndpoint = body?.endpoint;
    const p256dh = body?.keys?.p256dh;
    const authSecret = body?.keys?.auth;

    const safeEndpoint = sanitizeExternalUrl(rawEndpoint);
    if (
      !safeEndpoint ||
      typeof p256dh !== "string" ||
      typeof authSecret !== "string" ||
      p256dh.length < 10 ||
      p256dh.length > 512 ||
      authSecret.length < 8 ||
      authSecret.length > 256
    ) {
      return NextResponse.json({ error: "Invalid push subscription payload" }, { status: 400 });
    }

    await prisma.pushSubscription.upsert({
      where: { endpoint: safeEndpoint },
      update: { userId: session.user.id, p256dh, auth: authSecret },
      create: {
        userId: session.user.id,
        endpoint: safeEndpoint,
        p256dh,
        auth: authSecret,
      },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Database mapping error" }, { status: 500 });
  }
}
