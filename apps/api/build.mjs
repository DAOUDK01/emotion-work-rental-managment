// Production build: bundle the API (and the shared workspace package) with esbuild.
// Everything from node_modules stays external; @emotionfix/shared is aliased to its
// TypeScript source so it compiles into the bundle. The base seed is bundled too
// (dist/seed.js, plus the optional dist/demo-seed.js), so hosts without tsx or the monorepo (cPanel) can run it.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

const common = {
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: true,
  packages: 'external',
  alias: {
    '@emotionfix/shared': path.join(here, '../../packages/shared/src/index.ts'),
  },
  banner: {
    // some CJS deps (pdfmake) expect require(); provide it in the ESM bundle
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
};

await build({
  ...common,
  entryPoints: [path.join(here, 'src/index.ts')],
  outfile: path.join(here, 'dist/index.js'),
});
await build({
  ...common,
  entryPoints: [path.join(here, 'prisma/seed.ts')],
  outfile: path.join(here, 'dist/seed.js'),
});
// optional [DEMO] sample data — run on cPanel via the app's "Run JS script" menu
await build({
  ...common,
  entryPoints: [path.join(here, 'prisma/demo-seed.ts')],
  outfile: path.join(here, 'dist/demo-seed.js'),
});
console.log('API build complete: dist/index.js, dist/seed.js, dist/demo-seed.js');
