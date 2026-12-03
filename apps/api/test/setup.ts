/**
 * Test setup (runs before every test file): point the API at the TEST database —
 * TEST_DATABASE_URL, or else DATABASE_URL with the database name `emotionfix` → `emotionfix_test`.
 * The test DB is migrated + seeded once by global-setup.ts. Tests wipe it, so never point
 * it at real data.
 */
import 'dotenv/config';
import { testDatabaseUrl } from './test-db.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret';

const testUrl = testDatabaseUrl();
if (testUrl) process.env.DATABASE_URL = testUrl;
