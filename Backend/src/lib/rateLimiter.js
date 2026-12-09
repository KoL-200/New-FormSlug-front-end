const { Ratelimit } = require('@upstash/ratelimit');
const { Redis } = require('@upstash/redis');

const hasUpstashConfig = Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
);

let redis;
let perFormRateLimit;
let perIpRateLimit;

if (hasUpstashConfig) {
    redis = new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });

    perFormRateLimit = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(100, '1 m'),
        prefix: 'rl:form',
    });

    perIpRateLimit = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(20, '1 m'),
        prefix: 'rl:ip',
    });
} else {
    // MOCKED — in-memory, data lost on container sleep
    const store = new Map();
    redis = {
        get: async (k) => store.get(k) ?? null,
        set: async (k, v) => {
            store.set(k, v);
            return 'OK';
        },
        del: async (...keys) => {
            let count = 0;
            for (const k of keys) {
                if (store.delete(k)) count += 1;
            }
            return count;
        },
        incr: async (k) => {
            const n = (Number(store.get(k)) || 0) + 1;
            store.set(k, n);
            return n;
        },
        ping: async () => 'PONG',
    };

    const createMemoryLimiter = (maxRequests, prefix) => {
        const windows = new Map();
        return {
            limit: async (key) => {
                const now = Date.now();
                const windowMs = 60_000;
                const fullKey = `${prefix}:${key}`;
                const entry = windows.get(fullKey);
                if (!entry || now - entry.start >= windowMs) {
                    windows.set(fullKey, { start: now, count: 1 });
                    return { success: true, remaining: maxRequests - 1, reset: now + windowMs };
                }
                entry.count += 1;
                return {
                    success: entry.count <= maxRequests,
                    remaining: Math.max(0, maxRequests - entry.count),
                    reset: entry.start + windowMs,
                };
            },
        };
    };

    perFormRateLimit = createMemoryLimiter(100, 'rl:form');
    perIpRateLimit = createMemoryLimiter(20, 'rl:ip');
}

module.exports = { perFormRateLimit, perIpRateLimit, redis };