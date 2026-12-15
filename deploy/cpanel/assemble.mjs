// Assemble the cPanel bundle (the `deploy` branch) from a finished `pnpm build`:
//   node deploy/cpanel/assemble.mjs <outDir> [buildId]
// Output is self-contained — no pnpm, no workspace packages: the API + seed bundles,
// the built web app, the Prisma schema/migrations, app.cjs, update.sh and a package.json
// listing the API's runtime dependencies pinned to the exact versions CI built with.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.resolve(process.argv[2] ?? '.deploy');
const buildId = process.argv[3] ?? new Date().toISOString();
const api = path.join(root, 'apps/api');

// tsx only runs the TypeScript seeds in the monorepo; here the seed is bundled (dist/seed.js)
const SKIP = new Set(['tsx']);

const copy = (from, to) => fs.cpSync(from, path.join(out, to), { recursive: true });

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
copy(path.join(api, 'dist'), 'dist');
copy(path.join(root, 'apps/web/dist'), 'web');
// public website for the main domain; update.sh copies it into ~/public_html
copy(path.join(root, 'apps/site/dist'), 'site');
copy(path.join(api, 'prisma/schema.prisma'), 'prisma/schema.prisma');
copy(path.join(api, 'prisma/migrations'), 'prisma/migrations');
copy(path.join(root, 'deploy/cpanel/app.cjs'), 'app.cjs');
copy(path.join(root, 'deploy/cpanel/update.sh'), 'update.sh');
fs.writeFileSync(path.join(out, 'BUILD_ID'), `${buildId}\n`);

const apiPkg = JSON.parse(fs.readFileSync(path.join(api, 'package.json'), 'utf8'));
const dependencies = {};
for (const name of Object.keys(apiPkg.dependencies).sort()) {
  if (SKIP.has(name) || apiPkg.dependencies[name].startsWith('workspace:')) continue;
  const installed = JSON.parse(
    fs.readFileSync(path.join(api, 'node_modules', name, 'package.json'), 'utf8'),
  );
  dependencies[name] = installed.version;
}
fs.writeFileSync(
  path.join(out, 'package.json'),
  `${JSON.stringify(
    {
      name: 'emotionworks-app',
      private: true,
      type: 'module',
      engines: { node: '>=20' },
      // listed in cPanel → Setup Node.js App → "Run JS script" (runs with the app's env vars)
      scripts: {
        'demo-data-add': 'node dist/demo-seed.js',
        'demo-data-remove': 'node dist/demo-seed.js --remove',
      },
      dependencies,
    },
    null,
    2,
  )}\n`,
);
console.log(`cPanel bundle ready in ${out} (${Object.keys(dependencies).length} dependencies)`);
