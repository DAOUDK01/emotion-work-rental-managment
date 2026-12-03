/** Runs ONCE per vitest run: migrate + seed the test database. */
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { testDatabaseUrl } from './test-db.js';

export default function globalSetup(): void {
  const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const testUrl = testDatabaseUrl();
  if (!testUrl) {
    throw new Error('Set TEST_DATABASE_URL (or a DATABASE_URL ending in /emotionfix) in apps/api/.env');
  }
  const env = { ...process.env, DATABASE_URL: testUrl, NODE_ENV: 'test' };
  console.log('[test] migrating test database…');
  runWithRetry('pnpm exec prisma migrate deploy', apiDir, env);
  console.log('[test] seeding test database…');
  runWithRetry('pnpm exec tsx prisma/seed.ts', apiDir, env);
}

/** A remote database can be slow to accept the first connection; retry a couple of times. */
function runWithRetry(cmd: string, cwd: string, env: NodeJS.ProcessEnv, attempts = 3): void {
  for (let i = 1; ; i++) {
    try {
      execSync(cmd, { cwd, env, stdio: 'inherit' });
      return;
    } catch (err) {
      if (i >= attempts) throw err;
      console.log(`[test] "${cmd}" failed (attempt ${i}/${attempts}) — retrying in 5 s`);
      execSync(process.platform === 'win32' ? 'ping -n 6 127.0.0.1 >NUL' : 'sleep 5', { stdio: 'ignore', shell: true } as never);
    }
  }
}
