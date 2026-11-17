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
