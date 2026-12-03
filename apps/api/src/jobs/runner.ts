import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { isTest } from '../env.js';
import { logger } from '../logger.js';

/**
 * Background jobs, stored in MySQL (tables `jobs` + `job_schedules`) — no Redis, no extra
 * service. One timer per app process:
 *   - fires the recurring jobs below (Europe/Helsinki times), catching up after the app slept
 *     (on cPanel the app idles between requests; the deploy cron pings it every 5 minutes);
 *   - runs queued jobs, retrying a failed one with backoff (30 s, 60 s, 120 s, … 5 retries).
 * Each schedule and each job is claimed with a conditional UPDATE, so when the host runs
 * several app processes only one of them runs a given job.
 * Queues: whatsapp-reply, sheets-sync, recurring-rentals (daily), invoice-overdue (daily),
 * whatsapp-daily-summary (daily), email-outbox (every 5 minutes).
 */

type Handler = (data: unknown) => Promise<void>;

type Schedule =
  /** every day at hh:mm Helsinki time; skipped if more than `graceHours` late */
  | { queue: string; daily: string; graceHours: number }
  | { queue: string; everyMinutes: number };

const SCHEDULES: Schedule[] = [
  { queue: 'recurring-rentals', daily: '06:15', graceHours: 18 },
  { queue: 'invoice-overdue', daily: '06:30', graceHours: 18 },
  // a summary sent hours late would describe the wrong day
  { queue: 'whatsapp-daily-summary', daily: '20:00', graceHours: 3 },
  { queue: 'sheets-sync', everyMinutes: 30 },
  { queue: 'email-outbox', everyMinutes: 5 },
  { queue: 'prune-jobs', daily: '03:00', graceHours: 24 },
];

const TICK_MS = 15_000;
const LOCK_MS = 10 * 60_000; // a run that takes longer is assumed crashed and retried
const RETRY_LIMIT = 5;
const RETRY_DELAY_MS = 30_000;
const KEEP_DAYS = 14;

let handlers: Record<string, Handler> | null = null;
let timer: NodeJS.Timeout | null = null;
let running: Promise<void> | null = null;

export async function startJobs(): Promise<void> {
  if (isTest) return; // tests call job handlers directly
  handlers = await loadHandlers();
  timer = setInterval(() => void tick(), TICK_MS);
  void tick();
  logger.info('job system started');
}

export async function stopJobs(): Promise<void> {
  if (timer) clearInterval(timer);
  timer = null;
  await running;
  handlers = null;
}

/** Queue a job; it runs within seconds. Skipped (with a warning) when jobs are not running. */
export async function enqueue(queue: string, data: object): Promise<void> {
  if (!handlers) {
    logger.warn({ queue }, 'job system not running — job skipped');
    return;
  }
  await prisma.job.create({ data: { queue, data: data as Prisma.InputJsonValue } });
  void tick();
}

async function loadHandlers(): Promise<Record<string, Handler>> {
  // Imported lazily to avoid circular imports at module load.
  const { handleWhatsAppReplyJob, handleWhatsAppDailySummary } = await import(
    '../modules/whatsapp/jobs.js'
  );
  const { handleSheetsSyncJob } = await import('../modules/sheets/jobs.js');
  const { handleRecurringRentalsJob } = await import('../modules/rentals/jobs.js');
  const { handleInvoiceOverdueJob } = await import('../modules/invoices/jobs.js');
  const { handleEmailOutboxJob } = await import('../services/email.js');
  return {
    'whatsapp-reply': (data) => handleWhatsAppReplyJob(data as never),
    'sheets-sync': () => handleSheetsSyncJob(),
    'recurring-rentals': () => handleRecurringRentalsJob(),
    'invoice-overdue': () => handleInvoiceOverdueJob(),
    'whatsapp-daily-summary': () => handleWhatsAppDailySummary(),
    'email-outbox': () => handleEmailOutboxJob(),
    'prune-jobs': () => pruneJobs(),
  };
}

/** One pass; never two at once in this process (a slow pass just delays the next). */
function tick(): Promise<void> {
  if (running) return running;
  running = (async () => {
    try {
      await fireSchedules(new Date());
      await runDueJobs();
    } catch (err) {
      logger.error({ err }, 'job runner pass failed');
    } finally {
      running = null;
    }
  })();
  return running;
}

async function fireSchedules(now: Date): Promise<void> {
  for (const s of SCHEDULES) {
    const due = lastDueTime(s, now);
    const row = await prisma.jobSchedule.findUnique({ where: { name: s.queue } });
    if (!row) {
      // first start: begin from the next occurrence instead of replaying the past
      await prisma.jobSchedule.create({ data: { name: s.queue, lastRunAt: due } }).catch(() => {});
      continue;
    }
    if (row.lastRunAt >= due) continue;
    const claimed = await prisma.jobSchedule.updateMany({
      where: { name: s.queue, lastRunAt: row.lastRunAt },
      data: { lastRunAt: due },
    });
    if (claimed.count !== 1) continue; // another process got it
    if ('daily' in s && now.getTime() - due.getTime() > s.graceHours * 3_600_000) {
      logger.warn({ queue: s.queue, due }, 'scheduled job skipped — app was not running at the time');
      continue;
    }
    await prisma.job.create({ data: { queue: s.queue } });
  }
}

async function runDueJobs(): Promise<void> {
  for (;;) {
    const now = new Date();
    const candidates = await prisma.job.findMany({
      where: {
        doneAt: null,
        failedAt: null,
        runAt: { lte: now },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
      },
      orderBy: { id: 'asc' },
      take: 10,
    });
    if (candidates.length === 0) return;
    for (const job of candidates) {
      if (!timer) return; // stopping
      await runJob(job);
    }
  }
}

async function runJob(job: Prisma.JobGetPayload<object>): Promise<void> {
  const now = new Date();
  const claimed = await prisma.job.updateMany({
    where: {
      id: job.id,
      doneAt: null,
      failedAt: null,
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
    },
    data: { lockedUntil: new Date(now.getTime() + LOCK_MS), attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return;
  const attempt = job.attempts + 1;
  const handler = handlers?.[job.queue];
  try {
    if (!handler) throw new Error(`no handler for job queue "${job.queue}"`);
    await handler(job.data);
    await prisma.job.update({
      where: { id: job.id },
      data: { doneAt: new Date(), lockedUntil: null, lastError: null },
    });
  } catch (err) {
    // log every failure: a rejected WhatsApp send (bad token, unverified recipient)
    // would otherwise leave no trace
    logger.error({ err, queue: job.queue, jobId: job.id, attempt }, `job ${job.queue} failed`);
    const giveUp = attempt > RETRY_LIMIT;
    await prisma.job.update({
      where: { id: job.id },
      data: {
        lockedUntil: null,
        lastError: String(err instanceof Error ? err.stack ?? err.message : err).slice(0, 5000),
        ...(giveUp
          ? { failedAt: new Date() }
          : { runAt: new Date(Date.now() + RETRY_DELAY_MS * 2 ** (attempt - 1)) }),
      },
    });
  }
}

async function pruneJobs(): Promise<void> {
  const before = new Date(Date.now() - KEEP_DAYS * 86_400_000);
  await prisma.job.deleteMany({
    where: { OR: [{ doneAt: { lt: before } }, { failedAt: { lt: before } }] },
  });
}

/** The latest moment at or before `now` when the schedule was due. */
export function lastDueTime(s: Schedule, now: Date): Date {
  if ('everyMinutes' in s) {
    // Helsinki is a whole number of hours from UTC, so */5 and */30 line up in UTC too
    const step = s.everyMinutes * 60_000;
    return new Date(Math.floor(now.getTime() / step) * step);
  }
  const [hh, mm] = s.daily.split(':').map(Number);
  const today = helsinkiDate(now);
  const at = helsinkiTime(today, hh, mm);
  if (at <= now) return at;
  return helsinkiTime(helsinkiDate(new Date(at.getTime() - 86_400_000)), hh, mm);
}

function helsinkiDate(d: Date): { y: number; m: number; day: number } {
  const [y, m, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Helsinki' })
    .format(d)
    .split('-')
    .map(Number);
  return { y, m, day };
}

/** The instant when the Helsinki wall clock shows hh:mm on that calendar day. */
function helsinkiTime(date: { y: number; m: number; day: number }, hh: number, mm: number): Date {
  const asUtc = Date.UTC(date.y, date.m - 1, date.day, hh, mm);
  // the offset at that moment (+2 h in winter, +3 h in summer)
  const offset = (t: number) => {
    const name = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Helsinki',
      timeZoneName: 'longOffset',
    })
      .formatToParts(new Date(t))
      .find((p) => p.type === 'timeZoneName')!.value; // "GMT+03:00"
    const m = name.match(/GMT([+-])(\d{2}):(\d{2})/);
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60_000 : 0;
  };
  const guess = asUtc - offset(asUtc);
  return new Date(asUtc - offset(guess));
}
