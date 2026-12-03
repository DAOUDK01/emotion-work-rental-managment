import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

export const prisma = new PrismaClient({
  // Prisma's 5 s default is tight when the database is far away (dev over the SSH tunnel)
  transactionOptions: { maxWait: 10_000, timeout: 30_000 },
  log: [
    { emit: 'event', level: 'error' },
    { emit: 'event', level: 'warn' },
  ],
});

prisma.$on('error', (e) => logger.error({ prisma: e }, 'prisma error'));
prisma.$on('warn', (e) => logger.warn({ prisma: e }, 'prisma warning'));

/**
 * Next value from a named sequence (invoice/receipt/credit-note numbering, gap-free).
 * Call it inside a transaction: the upsert row-locks the sequence until commit, so two
 * concurrent invoices never get the same number and a rolled-back one leaves no gap.
 */
export async function nextNumber(
  tx: Pick<PrismaClient, '$executeRaw' | '$queryRaw'>,
  key: string,
): Promise<number> {
  await tx.$executeRaw`
    INSERT INTO number_sequences (\`key\`, nextValue) VALUES (${key}, 2)
    ON DUPLICATE KEY UPDATE nextValue = nextValue + 1`;
  const rows = await tx.$queryRaw<Array<{ value: number | bigint }>>`
    SELECT nextValue - 1 AS value FROM number_sequences WHERE \`key\` = ${key}`;
  return Number(rows[0].value);
}
