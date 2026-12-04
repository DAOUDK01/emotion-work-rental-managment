// cPanel startup file (CloudLinux "Setup Node.js App" → Application startup file: app.cjs).
// Passenger loads startup files with require(), and the API bundle is ESM, so this CommonJS
// shim fills the non-secret defaults, applies new migrations + the base seed once per deploy
// (the Docker image did this on every start), then imports the API.
// Secrets (DATABASE_URL, JWT_SECRET) come from the Node.js app's environment variables.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const env = process.env;
env.NODE_ENV ||= 'production';
env.COOKIE_SECURE ||= 'true';
env.WEB_DIST ||= path.join(__dirname, 'web');
env.UPLOAD_DIR ||= path.join(os.homedir(), 'emotionworks-uploads');
// "localhost" can resolve to ::1, which cPanel's MySQL users are not granted; 127.0.0.1 is
if (env.DATABASE_URL) env.DATABASE_URL = env.DATABASE_URL.replace('@localhost:', '@127.0.0.1:');
// The account may run at most 100 processes/threads in total (CloudLinux nproc). By default
// Prisma's engine starts one worker thread per CPU core of the (large) shared server and
// opens 2×cores+1 DB connections, so one app used ~70 and left no room for the deploy cron
// or SSH. Keep the pools small; both settings are read lazily, so setting them here works,
// and the migrate/seed child processes inherit them.
env.TOKIO_WORKER_THREADS ||= '2';
env.UV_THREADPOOL_SIZE ||= '2';
if (env.DATABASE_URL && !/[?&]connection_limit=/.test(env.DATABASE_URL)) {
  env.DATABASE_URL += `${env.DATABASE_URL.includes('?') ? '&' : '?'}connection_limit=5`;
}

const buildId = fs.readFileSync(path.join(__dirname, 'BUILD_ID'), 'utf8').trim();
const marker = path.join(__dirname, 'tmp', 'migrated-build');
const done = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').trim() : '';
if (done !== buildId) {
  const run = (args) => execFileSync(process.execPath, args, { cwd: __dirname, env, stdio: 'inherit' });
  run([path.join(__dirname, 'node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy']);
  run([path.join(__dirname, 'dist', 'seed.js')]);
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, buildId);
}

import('./dist/index.js');
