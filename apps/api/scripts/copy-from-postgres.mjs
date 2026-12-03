// One-off move of all data from the old PostgreSQL database (Neon) to MySQL / MariaDB.
//
//   1. put both connection strings in apps/api/.env (never commit them):
//        COPY_FROM_POSTGRES_URL=postgresql://…   (the old production database)
//        COPY_TO_MYSQL_URL=mysql://…             (the new, empty database)
//   2. pnpm --filter @emotionfix/api exec prisma generate
//   3. node apps/api/scripts/copy-from-postgres.mjs            (from the repo root)
//      add --replace to wipe whatever the MySQL database already holds first
//
// It migrates the MySQL database, copies every table in one transaction (all or nothing,
// ids kept, so every link between rows stays the same), then compares row counts and the
// sum of every money (…Cents) column table by table. Nothing is written to PostgreSQL.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import prismaPkg from '@prisma/client';

const { PrismaClient, Prisma } = prismaPkg;
const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(apiDir, '.env') });

const FROM = process.env.COPY_FROM_POSTGRES_URL;
const TO = process.env.COPY_TO_MYSQL_URL;
const replace = process.argv.includes('--replace');
if (!FROM?.startsWith('postgres') || !TO?.startsWith('mysql')) {
  console.error('Set COPY_FROM_POSTGRES_URL (postgresql://…) and COPY_TO_MYSQL_URL (mysql://…) in apps/api/.env');
  process.exit(1);
}

// Read PostgreSQL values exactly: DATE as a calendar day, timestamp(3) (no zone) as UTC —
// Prisma stores UTC there — numeric as a string (no float rounding), bigint as a number.
pg.types.setTypeParser(1082, (s) => new Date(`${s}T00:00:00Z`));
pg.types.setTypeParser(1114, (s) => new Date(`${s.replace(' ', 'T')}Z`));
pg.types.setTypeParser(1700, (s) => s);
pg.types.setTypeParser(20, (s) => Number(s));

console.log('1/4 migrating the MySQL database…');
execFileSync(process.execPath, [path.join(apiDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
  cwd: apiDir,
  env: { ...process.env, DATABASE_URL: TO },
  stdio: 'inherit',
});

const source = new pg.Client({ connectionString: FROM });
await source.connect();
const target = new PrismaClient({ datasourceUrl: TO });

const sourceTables = new Set(
  (
    await source.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()`,
    )
  ).rows.map((r) => r.table_name),
);
const models = Prisma.dmmf.datamodel.models.map((m) => ({
  name: m.name,
  delegate: m.name[0].toLowerCase() + m.name.slice(1),
  table: m.dbName ?? m.name,
  scalars: m.fields.filter((f) => f.kind === 'scalar' || f.kind === 'enum'),
}));

const counts = async (model) => target[model.delegate].count();
const nonEmpty = [];
for (const m of models) if ((await counts(m)) > 0) nonEmpty.push(m.table);
if (nonEmpty.length && !replace) {
  console.error(`The MySQL database already has data (${nonEmpty.join(', ')}). Re-run with --replace to wipe it first.`);
  process.exit(1);
}

console.log('2/4 reading PostgreSQL…');
const data = new Map();
for (const m of models) {
  if (!sourceTables.has(m.table)) {
    console.log(`   ${m.table}: not in PostgreSQL (new table) — left empty`);
    continue;
  }
  const cols = m.scalars.map((f) => `"${f.name}"`).join(', ');
  const { rows } = await source.query(`SELECT ${cols} FROM "${m.table}" ORDER BY 1`);
  const jsonFields = m.scalars.filter((f) => f.type === 'Json').map((f) => f.name);
  for (const row of rows) for (const f of jsonFields) if (row[f] === null) row[f] = Prisma.DbNull;
  data.set(m, rows);
}

console.log('3/4 writing MySQL (one transaction)…');
await target.$transaction(
  async (tx) => {
    // rows are inserted table by table, so links are checked only once everything is in
    await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
    if (replace) for (const m of models) await tx.$executeRawUnsafe(`DELETE FROM \`${m.table}\``);
    for (const [m, rows] of data) {
      for (let i = 0; i < rows.length; i += 500) {
        await tx[m.delegate].createMany({ data: rows.slice(i, i + 500) });
      }
      console.log(`   ${m.table}: ${rows.length}`);
    }
    await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
  },
  { maxWait: 60_000, timeout: 30 * 60_000 },
);

console.log('4/4 checking…');
let problems = 0;
for (const [m, rows] of data) {
  const n = await counts(m);
  const moneyFields = m.scalars.filter((f) => f.type === 'Int' && f.name.endsWith('Cents')).map((f) => f.name);
  const sums = [];
  for (const f of moneyFields) {
    const want = rows.reduce((s, r) => s + (r[f] ?? 0), 0);
    const got = (await target[m.delegate].aggregate({ _sum: { [f]: true } }))._sum[f] ?? 0;
    if (want !== got) sums.push(`${f} ${want} ≠ ${got}`);
  }
  if (n !== rows.length || sums.length) {
    problems++;
    console.log(`   ✗ ${m.table}: rows ${rows.length} → ${n} ${sums.join('; ')}`);
  }
}
await source.end();
await target.$disconnect();
if (problems) {
  console.error(`${problems} table(s) differ — see above.`);
  process.exit(1);
}
console.log(`Done: ${data.size} tables copied, row counts and money totals match.`);
