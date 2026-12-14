import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

let redisClient: Redis | null = null;
if (redisUrl && redisToken) {
  try {
    redisClient = new Redis({ url: redisUrl, token: redisToken });
  } catch (err) {
    console.warn("[RateLimit] Redis initialization warning (fail-open active):", err);
  }
}

// In-memory fallback if Redis is unreachable or during local testing
const memoryStore = new Map<string, { count: number; expiresAt: number }>();

/**
 * Enforces action-level rate limits on sensitive Server Actions.
 * Employs a fail-open pattern: if Redis experiences latency or connection issues,
 * it safely falls back to local memory without crashing legitimate user operations.
 */
export async function enforceActionRateLimit(
  key: string,
  maxRequests: number = 5,
  windowSeconds: number = 60
): Promise<{ success: boolean; error?: string }> {
  if (redisClient) {
    try {
      const limiter = new Ratelimit({
        redis: redisClient,
        limiter: Ratelimit.slidingWindow(maxRequests, `${windowSeconds} s`),
        prefix: "cb_action_rl",
      });
      const result = await limiter.limit(key);
      if (!result.success) {
        return {
          success: false,
          error: `Rate Limit Exceeded: Too many requests. Please wait a few moments before trying again.`,
        };
      }
      return { success: true };
    } catch (err) {
      console.warn(`[RateLimit] Redis query failed on key '${key}', engaging memory fallback:`, err);
    }
  }

  // Memory fallback logic
  const now = Date.now();
  const entry = memoryStore.get(key);
  if (entry && now < entry.expiresAt) {
    if (entry.count >= maxRequests) {
      return {
        success: false,
        error: `Rate Limit Exceeded: Please wait a moment before trying again.`,
      };
    }
    entry.count++;
  } else {
    memoryStore.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
  }

  // Self-cleaning memory map: purge expired keys if map exceeds 500 items
  if (memoryStore.size > 500) {
    for (const [k, v] of memoryStore.entries()) {
      if (now > v.expiresAt) memoryStore.delete(k);
    }
  }

  return { success: true };
}

function getDailyQuotaKey(prefix: string): string {
  const day = new Date().toISOString().slice(0, 10);
  return `cb_quota_${prefix}_${day}`;
}

export interface DailyQuotaStatus {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  source: "redis" | "memory";
}

export async function getDailyQuotaUsage(prefix: string, limit: number = 480): Promise<DailyQuotaStatus> {
  const key = getDailyQuotaKey(prefix);
  if (redisClient) {
    try {
      const val = await redisClient.get<number>(key);
      const used = Number(val) || 0;
      const remaining = Math.max(0, limit - used);
      return { allowed: used < limit, used, limit, remaining, source: "redis" };
    } catch (err) {
      console.warn(`[Quota] Redis read failed on '${key}', using memory fallback:`, err);
    }
  }

  const now = Date.now();
  const entry = memoryStore.get(key);
  const used = entry && now < entry.expiresAt ? entry.count : 0;
  const remaining = Math.max(0, limit - used);
  return { allowed: used < limit, used, limit, remaining, source: "memory" };
}

export async function consumeDailyQuota(
  prefix: string,
  amount: number = 1,
  limit: number = 480
): Promise<DailyQuotaStatus> {
  const cleanAmount = Math.max(1, Math.floor(amount));
  const key = getDailyQuotaKey(prefix);

  if (redisClient) {
    try {
      const current = Number(await redisClient.get<number>(key)) || 0;
      if (current + cleanAmount > limit) {
        return {
          allowed: false,
          used: current,
          limit,
          remaining: Math.max(0, limit - current),
          source: "redis",
        };
      }
      const next = await redisClient.incrby(key, cleanAmount);
      if (next === cleanAmount) {
        await redisClient.expire(key, 86400);
      }
      return {
        allowed: true,
        used: next,
        limit,
        remaining: Math.max(0, limit - next),
        source: "redis",
      };
    } catch (err) {
      console.warn(`[Quota] Redis incr failed on '${key}', using memory fallback:`, err);
    }
  }

  const now = Date.now();
  const entry = memoryStore.get(key);
  const current = entry && now < entry.expiresAt ? entry.count : 0;
  if (current + cleanAmount > limit) {
    return {
      allowed: false,
      used: current,
      limit,
      remaining: Math.max(0, limit - current),
      source: "memory",
    };
  }
  const next = current + cleanAmount;
  memoryStore.set(key, { count: next, expiresAt: now + 86400 * 1000 });
  return {
    allowed: true,
    used: next,
    limit,
    remaining: Math.max(0, limit - next),
    source: "memory",
  };
}
