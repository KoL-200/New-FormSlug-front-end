const env = require('./env.Config');
const logger = require('./logger');
const { createMockPrisma } = require('./mockPrisma');

let activePrisma = null;
let usingMock = false;

if (env.DATABASE_URL) {
    try {
        const { PrismaClient } = require('@prisma/client');
        const { PrismaPg } = require('@prisma/adapter-pg');
        const databaseHost = new URL(env.DATABASE_URL).hostname;
        const isLocalDatabase = ['localhost', '127.0.0.1', '[::1]'].includes(databaseHost);
        const adapterOptions = { connectionString: env.DATABASE_URL };
        if (isLocalDatabase) adapterOptions.ssl = false;
        const adapter = new PrismaPg(adapterOptions);

        activePrisma = new PrismaClient({
            adapter,
            log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
        });
    } catch (err) {
        logger.warn({ err }, '[AI Studio] Prisma client unavailable — using in-memory mock');
        activePrisma = createMockPrisma();
        usingMock = true;
    }
} else {
    logger.warn('[AI Studio] DATABASE_URL not configured — using in-memory mock');
    activePrisma = createMockPrisma();
    usingMock = true;
}

const prisma = new Proxy({}, {
    get(_, prop) {
        const value = activePrisma[prop];
        return typeof value === 'function' ? value.bind(activePrisma) : value;
    },
});

async function connectDatabase() {
    if (usingMock) {
        logger.info('Using in-memory database mock');
        return;
    }

    try {
        await activePrisma.$connect();
        logger.info('Connected to PostgreSQL via Prisma');
    } catch (err) {
        logger.warn({ err }, '[AI Studio] Database connection failed — falling back to in-memory mock');
        activePrisma = createMockPrisma();
        usingMock = true;
    }
}

module.exports = { prisma, connectDatabase };