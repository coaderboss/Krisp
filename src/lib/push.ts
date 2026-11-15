import webpush from 'web-push';
import prisma from '@/lib/prisma';

// 🟢 SAFE VAPID CONFIGURATION INITIALIZER
let isVapidConfigured = false;
function ensureVapidConfigured(): boolean {
  if (isVapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!publicKey || !privateKey) {
    console.warn("[Push] VAPID keys missing in environment. Push dispatch is inactive.");
    return false;
  }

  try {
    webpush.setVapidDetails(
      `mailto:${process.env.ADMIN_EMAIL || 'admin@cyberkrisp.club'}`,
      publicKey,
      privateKey
    );
    isVapidConfigured = true;
    return true;
  } catch (err) {
    console.error("[Push] Error initializing webpush VAPID details:", err);
    return false;
  }
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  image?: string;
  requireInteraction?: boolean;
}

// 1. Direct Push Notification to a Specific User
export async function sendPushNotification(userId: string, payload: PushNotificationPayload) {
  if (!ensureVapidConfigured()) return { success: false, error: "VAPID not configured." };

  try {
    const subscriptions = await prisma.pushSubscription.findMany({ where: { userId } });
    if (!subscriptions || subscriptions.length === 0) return { success: true, count: 0 };
    
    const dispatches = subscriptions.map(async (sub) => {
      const pushConfig = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
      try {
        await webpush.sendNotification(pushConfig, JSON.stringify(payload));
      } catch (err: any) {
        // Auto-clean expired, unsubscribed, or revoked browser tokens (404/410 Gone)
        if (err.statusCode === 404 || err.statusCode === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        }
      }
    });

    await Promise.allSettled(dispatches);
    return { success: true, count: subscriptions.length };
  } catch (error) {
    console.error(`[Push] Direct notification delivery failed for user ${userId}:`, error);
    return { success: false, error };
  }
}

// 2. Broadcast Notification to Specific User Role (STUDENT, EXECUTIVE, CLUB_ADMIN)
export async function broadcastToRole(
  role: "STUDENT" | "EXECUTIVE" | "CLUB_ADMIN", 
  payload: PushNotificationPayload
) {
  if (!ensureVapidConfigured()) return { success: false, error: "VAPID not configured." };

  try {
    const users = await prisma.user.findMany({
      where: { role: role },
      select: { id: true }
    });

    const userIds = users.map(u => u.id);
    if (userIds.length === 0) return { success: true, count: 0 };

    const subscriptions = await prisma.pushSubscription.findMany({
      where: { userId: { in: userIds } }
    });

    if (!subscriptions || subscriptions.length === 0) return { success: true, count: 0 };

    const dispatches = subscriptions.map(async (sub) => {
      const pushConfig = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
      try {
        await webpush.sendNotification(pushConfig, JSON.stringify(payload));
      } catch (err: any) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        }
      }
    });

    await Promise.allSettled(dispatches);
    return { success: true, count: subscriptions.length };
  } catch (error) {
    console.error(`[Push] Broadcast to role '${role}' failed:`, error);
    return { success: false, error };
  }
}

// 3. Broadcast to All Registered Subscribers (Across All Roles)
export async function broadcastToAll(payload: PushNotificationPayload) {
  if (!ensureVapidConfigured()) return { success: false, error: "VAPID not configured." };

  try {
    const subscriptions = await prisma.pushSubscription.findMany();
    if (!subscriptions || subscriptions.length === 0) return { success: true, count: 0 };

    const dispatches = subscriptions.map(async (sub) => {
      const pushConfig = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
      try {
        await webpush.sendNotification(pushConfig, JSON.stringify(payload));
      } catch (err: any) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        }
      }
    });

    await Promise.allSettled(dispatches);
    return { success: true, count: subscriptions.length };
  } catch (error) {
    console.error("[Push] Global broadcast to all subscribers failed:", error);
    return { success: false, error };
  }
}