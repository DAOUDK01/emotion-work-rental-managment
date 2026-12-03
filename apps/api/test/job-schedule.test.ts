import { describe, expect, it } from 'vitest';
import { lastDueTime } from '../src/jobs/runner.js';

const daily = (at: string) => ({ queue: 'x', daily: at, graceHours: 3 });

describe('job schedules (Europe/Helsinki)', () => {
  it('daily: today when the time has passed, else yesterday — winter time (UTC+2)', () => {
    expect(lastDueTime(daily('06:15'), new Date('2026-12-03T05:00:00Z')).toISOString()).toBe(
      '2026-12-03T04:15:00.000Z',
    );
    expect(lastDueTime(daily('06:15'), new Date('2026-12-03T04:00:00Z')).toISOString()).toBe(
      '2026-12-02T04:15:00.000Z',
    );
  });

  it('daily: summer time (UTC+3)', () => {
    expect(lastDueTime(daily('20:00'), new Date('2026-07-01T18:00:00Z')).toISOString()).toBe(
      '2026-07-01T17:00:00.000Z',
    );
  });

  it('daily: across the switch to summer time', () => {
    // clocks go forward on 2026-03-29; 06:30 that day is already UTC+3
    expect(lastDueTime(daily('06:30'), new Date('2026-03-29T12:00:00Z')).toISOString()).toBe(
      '2026-03-29T03:30:00.000Z',
    );
    expect(lastDueTime(daily('06:30'), new Date('2026-03-29T03:00:00Z')).toISOString()).toBe(
      '2026-03-28T04:30:00.000Z',
    );
  });

  it('every N minutes rounds down to the step', () => {
    const every5 = { queue: 'x', everyMinutes: 5 };
    expect(lastDueTime(every5, new Date('2026-12-03T10:07:42Z')).toISOString()).toBe(
      '2026-12-03T10:05:00.000Z',
    );
    const every30 = { queue: 'x', everyMinutes: 30 };
    expect(lastDueTime(every30, new Date('2026-12-03T10:29:59Z')).toISOString()).toBe(
      '2026-12-03T10:00:00.000Z',
    );
  });
});
