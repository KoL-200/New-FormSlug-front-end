const crypto = require('crypto');
const { z } = require('zod');
const logger = require('./logger');

const fallbackAccessSecret = crypto.randomBytes(32).toString('hex');
const fallbackRefreshSecret = crypto.randomBytes(32).toString('hex');

const rawEnv = {
    ...process.env,
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || fallbackAccessSecret,
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || fallbackRefreshSecret,
};

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.string().default('3000'),
    DATABASE_URL: z.string().optional().default(''),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    JWT_ACCESS_EXPIRATION: z.string().default('15m'),
    JWT_REFRESH_EXPIRATION: z.string().default('7d'),
    RESEND_API_KEY: z.string().optional().default(''),
    UPSTASH_REDIS_REST_URL: z.string().optional().default(''),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),
});

const result = envSchema.safeParse(rawEnv);

if (!result.success) {
    logger.error({
        issues: result.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
        })),
    }, 'Invalid environment configuration');
    process.exit(1);
}

module.exports = result.data;