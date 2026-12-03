/** The test database URL: TEST_DATABASE_URL, or DATABASE_URL with `emotionfix` → `emotionfix_test`. */
export function testDatabaseUrl(): string | undefined {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const url = process.env.DATABASE_URL;
  if (!url?.includes('/emotionfix')) return undefined;
  return url.replace('/emotionfix?', '/emotionfix_test?').replace(/\/emotionfix$/, '/emotionfix_test');
}
