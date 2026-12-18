import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/env.ts
import "dotenv/config";
import { z } from "zod";
var EnvSchema, parsed, env, isProd, isTest, corsOrigins;
var init_env = __esm({
  "src/env.ts"() {
    "use strict";
    EnvSchema = z.object({
      NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
      PORT: z.coerce.number().int().positive().default(4e3),
      DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
      CORS_ORIGINS: z.string().default("http://localhost:5173"),
      JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
      JWT_ACCESS_MINUTES: z.coerce.number().int().positive().default(15),
      JWT_REFRESH_DAYS: z.coerce.number().int().positive().default(30),
      COOKIE_SECURE: z.string().default("false").transform((v) => v === "true" || v === "1"),
      UPLOAD_DIR: z.string().default("./uploads"),
      /** Built web app (apps/web/dist) to serve next to /api — single-process hosts like cPanel. */
      WEB_DIST: z.string().optional().default(""),
      SEED_ADMIN_PASSWORD: z.string().default("ChangeMe!123"),
      WHATSAPP_VERIFY_TOKEN: z.string().optional().default(""),
      WHATSAPP_APP_SECRET: z.string().optional().default(""),
      WHATSAPP_ACCESS_TOKEN: z.string().optional().default(""),
      WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(""),
      GOOGLE_SERVICE_ACCOUNT_FILE: z.string().optional().default(""),
      GOOGLE_SHEET_ID: z.string().optional().default(""),
      SMTP_HOST: z.string().optional().default(""),
      SMTP_PORT: z.coerce.number().int().positive().default(587),
      SMTP_SECURE: z.string().default("false").transform((v) => v === "true" || v === "1"),
      SMTP_USER: z.string().optional().default(""),
      SMTP_PASS: z.string().optional().default(""),
      SMTP_FROM: z.string().optional().default("E Motion Works Oy <noreply@example.com>")
    });
    parsed = EnvSchema.safeParse(process.env);
    if (!parsed.success) {
      console.error("Invalid environment configuration:");
      for (const issue of parsed.error.issues) {
        console.error(`  ${issue.path.join(".")}: ${issue.message}`);
      }
      process.exit(1);
    }
    env = parsed.data;
    isProd = env.NODE_ENV === "production";
    isTest = env.NODE_ENV === "test";
    corsOrigins = env.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean);
  }
});

// src/logger.ts
import pino from "pino";
var logger;
var init_logger = __esm({
  "src/logger.ts"() {
    "use strict";
    init_env();
    logger = pino({
      level: isTest ? "warn" : env.NODE_ENV === "development" ? "debug" : "info",
      transport: !isProd && !isTest ? { target: "pino-pretty", options: { colorize: true } } : void 0,
      redact: {
        paths: [
          "req.headers.authorization",
          "req.headers.cookie",
          // login/refresh responses carry the session tokens in Set-Cookie
          'res.headers["set-cookie"]',
          'req.headers["x-csrf-token"]',
          "password",
          "*.password",
          "*.passwordHash"
        ],
        censor: "[redacted]"
      }
    });
  }
});

// src/errors.ts
var AppError, badRequest, unauthorized, forbidden, notFound, conflict;
var init_errors = __esm({
  "src/errors.ts"() {
    "use strict";
    AppError = class extends Error {
      constructor(status, code, message, details) {
        super(message ?? code);
        this.status = status;
        this.code = code;
        this.details = details;
      }
    };
    badRequest = (code, message, details) => new AppError(400, code, message, details);
    unauthorized = (message = "Not signed in") => new AppError(401, "UNAUTHORIZED", message);
    forbidden = (message = "Not allowed") => new AppError(403, "FORBIDDEN", message);
    notFound = (what = "Record") => new AppError(404, "NOT_FOUND", `${what} not found`);
    conflict = (code, message) => new AppError(409, code, message);
  }
});

// src/context.ts
import { AsyncLocalStorage } from "node:async_hooks";
function currentUserId() {
  return requestContext.getStore()?.userId;
}
function currentIp() {
  return requestContext.getStore()?.ip;
}
var requestContext;
var init_context = __esm({
  "src/context.ts"() {
    "use strict";
    requestContext = new AsyncLocalStorage();
  }
});

// src/db.ts
import { PrismaClient } from "@prisma/client";
async function nextNumber(tx, key) {
  await tx.$executeRaw`
    INSERT INTO number_sequences (\`key\`, nextValue) VALUES (${key}, 2)
    ON DUPLICATE KEY UPDATE nextValue = nextValue + 1`;
  const rows = await tx.$queryRaw`
    SELECT nextValue - 1 AS value FROM number_sequences WHERE \`key\` = ${key}`;
  return Number(rows[0].value);
}
var prisma;
var init_db = __esm({
  "src/db.ts"() {
    "use strict";
    init_logger();
    prisma = new PrismaClient({
      // Prisma's 5 s default is tight when the database is far away (dev over the SSH tunnel)
      transactionOptions: { maxWait: 1e4, timeout: 3e4 },
      log: [
        { emit: "event", level: "error" },
        { emit: "event", level: "warn" }
      ]
    });
    prisma.$on("error", (e) => logger.error({ prisma: e }, "prisma error"));
    prisma.$on("warn", (e) => logger.warn({ prisma: e }, "prisma warning"));
  }
});

// src/services/audit.ts
async function audit(action, entity, entityId, before, after) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: currentUserId() ?? null,
        action,
        entity,
        entityId: entityId === null ? null : String(entityId),
        before: before === void 0 ? void 0 : JSON.parse(JSON.stringify(before)),
        after: after === void 0 ? void 0 : JSON.parse(JSON.stringify(after)),
        ip: currentIp() ?? null
      }
    });
  } catch (err2) {
    logger.error({ err: err2, action, entity, entityId }, "audit log write failed");
  }
}
var init_audit = __esm({
  "src/services/audit.ts"() {
    "use strict";
    init_db();
    init_context();
    init_logger();
  }
});

// src/services/settings.ts
async function getSetting(key, fallback) {
  if (!cacheLoaded) await reloadSettings();
  return cache.has(key) ? cache.get(key) : fallback;
}
async function getAllSettings() {
  if (!cacheLoaded) await reloadSettings();
  return Object.fromEntries(cache);
}
async function setSetting(key, value) {
  const before = await prisma.setting.findUnique({ where: { key } });
  await prisma.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value }
  });
  cache.set(key, value);
  await audit("UPDATE", "settings", key, before?.value, value);
}
async function reloadSettings() {
  const rows = await prisma.setting.findMany();
  cache.clear();
  for (const row of rows) cache.set(row.key, row.value);
  cacheLoaded = true;
}
var cache, cacheLoaded, SECRET_SETTING_KEYS;
var init_settings = __esm({
  "src/services/settings.ts"() {
    "use strict";
    init_db();
    init_audit();
    cache = /* @__PURE__ */ new Map();
    cacheLoaded = false;
    SECRET_SETTING_KEYS = /* @__PURE__ */ new Set([
      "smtp",
      "whatsapp.allowedNumbers",
      "googleSheets"
    ]);
  }
});

// ../../packages/shared/src/money.ts
function roundHalfAwayFromZero(value) {
  if (!Number.isFinite(value)) throw new Error(`Cannot round non-finite value: ${value}`);
  const sign = value < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(value));
}
function toCents(euros) {
  if (!Number.isFinite(euros)) throw new Error(`Invalid amount: ${euros}`);
  return roundHalfAwayFromZero(euros * 100);
}
function fromCents(cents2) {
  assertCents(cents2);
  return cents2 / 100;
}
function assertCents(cents2) {
  if (!Number.isInteger(cents2)) throw new Error(`Amount must be integer cents, got ${cents2}`);
  if (!Number.isSafeInteger(cents2)) throw new Error(`Amount out of safe range: ${cents2}`);
}
function parseAmountToCents(input) {
  if (input === null || input === void 0) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return toCents(input);
  }
  let s = String(input).trim();
  if (s === "") return null;
  s = s.replace(/[€\s  ]/g, "");
  let negative = false;
  if (s.startsWith("-") || s.startsWith("\u2212")) {
    negative = true;
    s = s.slice(1);
  }
  if (s === "") return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let decimalSep = null;
  if (lastComma >= 0 && lastDot >= 0) {
    decimalSep = lastComma > lastDot ? "," : ".";
  } else if (lastComma >= 0) {
    const parts = s.split(",");
    decimalSep = parts.length === 2 && parts[1].length === 3 && parts[0].length > 0 && /^\d+$/.test(parts[0]) && parts[0].length <= 3 ? null : ",";
    if (parts.length > 2) decimalSep = null;
  } else if (lastDot >= 0) {
    const parts = s.split(".");
    decimalSep = parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3 && /^\d+$/.test(parts[0]) ? null : ".";
    if (parts.length > 2) decimalSep = null;
  }
  let intPart = s;
  let fracPart = "";
  if (decimalSep) {
    const idx = s.lastIndexOf(decimalSep);
    intPart = s.slice(0, idx);
    fracPart = s.slice(idx + 1);
  }
  intPart = intPart.replace(/[.,]/g, "");
  if (intPart === "") intPart = "0";
  if (!/^\d+$/.test(intPart) || fracPart !== "" && !/^\d+$/.test(fracPart)) return null;
  if (fracPart.length > 2) {
    const whole = Number(intPart);
    const frac = Number(`0.${fracPart}`);
    const cents3 = roundHalfAwayFromZero((whole + frac) * 100);
    return negative ? -cents3 : cents3;
  }
  const fracCents = fracPart === "" ? 0 : Number(fracPart.padEnd(2, "0"));
  const cents2 = Number(intPart) * 100 + fracCents;
  if (!Number.isSafeInteger(cents2)) return null;
  return negative ? -cents2 : cents2;
}
function formatEUR(cents2, locale = "fi", opts) {
  assertCents(cents2);
  const negative = cents2 < 0;
  const abs = Math.abs(cents2);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  const groupSep = locale === "fi" ? "\xA0" : ",";
  const decSep = locale === "fi" ? "," : ".";
  let wholeStr = String(whole);
  let grouped = "";
  while (wholeStr.length > 3) {
    grouped = groupSep + wholeStr.slice(-3) + grouped;
    wholeStr = wholeStr.slice(0, -3);
  }
  grouped = wholeStr + grouped;
  const num = `${grouped}${decSep}${frac}`;
  const signStr = negative ? "\u2212" : opts?.sign && cents2 > 0 ? "+" : "";
  return locale === "fi" ? `${signStr}${num}\xA0\u20AC` : `${signStr}\u20AC${num}`;
}
function sumCents(values) {
  let total = 0;
  for (const v of values) {
    assertCents(v);
    total += v;
  }
  assertCents(total);
  return total;
}
var init_money = __esm({
  "../../packages/shared/src/money.ts"() {
    "use strict";
  }
});

// ../../packages/shared/src/vat.ts
function assertRateBp(rateBp) {
  if (!Number.isInteger(rateBp) || rateBp < 0 || rateBp > 1e4) {
    throw new Error(`Invalid VAT rate (basis points): ${rateBp}`);
  }
}
function pctToBp(pct) {
  const bp = roundHalfAwayFromZero(pct * 100);
  assertRateBp(bp);
  return bp;
}
function bpToPct(rateBp) {
  assertRateBp(rateBp);
  return rateBp / 100;
}
function splitGross(grossCents, rateBp) {
  assertCents(grossCents);
  assertRateBp(rateBp);
  const vatCents = rateBp === 0 ? 0 : roundHalfAwayFromZero(grossCents * rateBp / (1e4 + rateBp));
  return { grossCents, vatCents, netCents: grossCents - vatCents, rateBp };
}
function addVatToNet(netCents, rateBp) {
  assertCents(netCents);
  assertRateBp(rateBp);
  const grossCents = roundHalfAwayFromZero(netCents * (1e4 + rateBp) / 1e4);
  return { grossCents, vatCents: grossCents - netCents, netCents, rateBp };
}
function reclaimableVat(params) {
  const { grossCents, rateBp, hasValidReceipt } = params;
  const businessUsePct = params.businessUsePct ?? 100;
  assertCents(grossCents);
  assertRateBp(rateBp);
  if (!Number.isFinite(businessUsePct) || businessUsePct < 0 || businessUsePct > 100) {
    throw new Error(`Invalid business use %: ${businessUsePct}`);
  }
  if (!hasValidReceipt || rateBp === 0 || grossCents === 0) return 0;
  const fullVat = grossCents * rateBp / (1e4 + rateBp);
  return roundHalfAwayFromZero(fullVat * businessUsePct / 100);
}
function incomeVat(grossCents, rateBp, vatInvoice) {
  if (!vatInvoice) {
    assertCents(grossCents);
    return { grossCents, vatCents: 0, netCents: grossCents, rateBp, nonVatCents: grossCents };
  }
  return { ...splitGross(grossCents, rateBp), nonVatCents: 0 };
}
function vatPayable(collectedCents, reclaimableCents) {
  assertCents(collectedCents);
  assertCents(reclaimableCents);
  return collectedCents - reclaimableCents;
}
function rateOnDate(rates, isoDate19) {
  const applicable = rates.filter((r) => r.validFrom <= isoDate19).sort((a, b) => a.validFrom < b.validFrom ? 1 : -1);
  return applicable[0] ?? null;
}
var init_vat = __esm({
  "../../packages/shared/src/vat.ts"() {
    "use strict";
    init_money();
  }
});

// ../../packages/shared/src/refnum.ts
function finnishReferenceCheckDigit(base) {
  if (!/^\d{3,19}$/.test(base)) {
    throw new Error(`Reference base must be 3-19 digits, got "${base}"`);
  }
  const weights = [7, 3, 1];
  let sum = 0;
  const digits = base.split("").reverse();
  for (let i = 0; i < digits.length; i++) {
    sum += Number(digits[i]) * weights[i % 3];
  }
  return (10 - sum % 10) % 10;
}
function makeFinnishReference(base) {
  const b = String(base).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return `${b}${finnishReferenceCheckDigit(b)}`;
}
function isValidFinnishReference(ref) {
  const clean = ref.replace(/\s/g, "");
  if (!/^\d{4,20}$/.test(clean)) return false;
  const base = clean.slice(0, -1);
  const check = Number(clean.slice(-1));
  try {
    return finnishReferenceCheckDigit(base) === check;
  } catch {
    return false;
  }
}
function formatFinnishReference(ref) {
  const clean = ref.replace(/\s/g, "");
  const groups = [];
  for (let i = clean.length; i > 0; i -= 5) {
    groups.unshift(clean.slice(Math.max(0, i - 5), i));
  }
  return groups.join(" ");
}
function isValidBusinessId(businessId) {
  const m = /^(\d{7})-(\d)$/.exec(businessId.trim());
  if (!m) return false;
  const digits = m[1].split("").map(Number);
  const weights = [7, 9, 10, 5, 8, 4, 2];
  const sum = digits.reduce((acc, d, i) => acc + d * weights[i], 0);
  const mod = sum % 11;
  if (mod === 1) return false;
  const check = mod === 0 ? 0 : 11 - mod;
  return check === Number(m[2]);
}
var init_refnum = __esm({
  "../../packages/shared/src/refnum.ts"() {
    "use strict";
  }
});

// ../../packages/shared/src/barcode.ts
function ean13CheckDigit(first12) {
  if (!/^\d{12}$/.test(first12)) throw new Error(`EAN-13 base must be 12 digits, got "${first12}"`);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = Number(first12[i]);
    sum += i % 2 === 0 ? d : d * 3;
  }
  return (10 - sum % 10) % 10;
}
function isValidEan13(code) {
  if (!/^\d{13}$/.test(code)) return false;
  return ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);
}
function makeEan13(first12) {
  return `${first12}${ean13CheckDigit(first12)}`;
}
function internalProductCode(productId) {
  if (!Number.isInteger(productId) || productId <= 0) throw new Error(`Invalid product id: ${productId}`);
  return `EMF${String(productId).padStart(6, "0")}`;
}
function parseInternalProductCode(code) {
  const m = /^EMF(\d{6,})$/i.exec(code.trim());
  return m ? Number(m[1]) : null;
}
function classifyBarcode(code) {
  const c = code.trim();
  if (/^\d{13}$/.test(c) && isValidEan13(c)) return "EAN13";
  if (parseInternalProductCode(c) !== null) return "INTERNAL";
  return "OTHER";
}
var init_barcode = __esm({
  "../../packages/shared/src/barcode.ts"() {
    "use strict";
  }
});

// ../../packages/shared/src/dates.ts
function assertISODate(d) {
  if (!ISO_DATE_RE.test(d)) throw new Error(`Invalid ISO date: "${d}"`);
}
function atNoon(d) {
  assertISODate(d);
  return /* @__PURE__ */ new Date(`${d}T12:00:00Z`);
}
function toISO(dt) {
  return dt.toISOString().slice(0, 10);
}
function todayInHelsinki(now = /* @__PURE__ */ new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" }).format(now);
}
function addDays(d, days) {
  const dt = atNoon(d);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toISO(dt);
}
function addMonths(d, months) {
  const dt = atNoon(d);
  const day = dt.getUTCDate();
  dt.setUTCDate(1);
  dt.setUTCMonth(dt.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(day, lastDay));
  return toISO(dt);
}
function compareISO(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function isoDayOfWeek(d) {
  const dow = atNoon(d).getUTCDay();
  return dow === 0 ? 7 : dow;
}
function startOfIsoWeek(d) {
  return addDays(d, 1 - isoDayOfWeek(d));
}
function startOfMonth(d) {
  return `${d.slice(0, 7)}-01`;
}
function endOfMonth(d) {
  const dt = atNoon(startOfMonth(d));
  dt.setUTCMonth(dt.getUTCMonth() + 1);
  dt.setUTCDate(0);
  return toISO(dt);
}
function startOfYear(d) {
  return `${d.slice(0, 4)}-01-01`;
}
function endOfYear(d) {
  return `${d.slice(0, 4)}-12-31`;
}
function isoWeek(d) {
  const thursday = atNoon(addDays(d, 4 - isoDayOfWeek(d)));
  const year = thursday.getUTCFullYear();
  const jan1 = new Date(Date.UTC(year, 0, 1, 12));
  const week = Math.ceil(((thursday.getTime() - jan1.getTime()) / 864e5 + 1) / 7);
  return { year, week };
}
function isoWeekKey(d) {
  const { year, week } = isoWeek(d);
  return `${year}-W${String(week).padStart(2, "0")}`;
}
function isoWeekLabel(d) {
  return `W${isoWeek(d).week}`;
}
function monthKey(d) {
  return d.slice(0, 7);
}
function yearKey(d) {
  return d.slice(0, 4);
}
function monthLabel(key, locale = "en") {
  const [y, m] = key.split("-").map(Number);
  const name = locale === "fi" ? `${MONTHS_FI[m - 1]}kuu` : MONTHS_EN[m - 1];
  return `${name} ${y}`;
}
function periodRange(period, today = todayInHelsinki()) {
  if (period === "week") {
    const from = startOfIsoWeek(today);
    return { from, to: addDays(from, 6) };
  }
  if (period === "month") return { from: startOfMonth(today), to: endOfMonth(today) };
  return { from: startOfYear(today), to: endOfYear(today) };
}
function parseFlexibleDate(input) {
  if (input instanceof Date && !isNaN(input.getTime())) {
    return input.toISOString().slice(0, 10);
  }
  if (typeof input !== "string") return null;
  const s = input.trim();
  if (s === "") return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) {
    const iso3 = `${m[1]}-${m[2]}-${m[3]}`;
    return isRealDate(iso3) ? iso3 : null;
  }
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) {
    const iso3 = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return isRealDate(iso3) ? iso3 : null;
  }
  return null;
}
function isRealDate(iso3) {
  if (!ISO_DATE_RE.test(iso3)) return false;
  const dt = /* @__PURE__ */ new Date(`${iso3}T12:00:00Z`);
  return !isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === iso3;
}
function yymmdd(d) {
  assertISODate(d);
  return d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10);
}
var ISO_DATE_RE, MONTHS_EN, MONTHS_FI;
var init_dates = __esm({
  "../../packages/shared/src/dates.ts"() {
    "use strict";
    ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
    MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    MONTHS_FI = ["tammi", "helmi", "maalis", "huhti", "touko", "kes\xE4", "hein\xE4", "elo", "syys", "loka", "marras", "joulu"];
  }
});

// ../../packages/shared/src/growth.ts
function lastBuckets(endDate, granularity, count) {
  if (count < 1 || count > 60) throw new Error(`Bucket count out of range: ${count}`);
  const buckets = [];
  if (granularity === "weekly") {
    let start = startOfIsoWeek(endDate);
    for (let i = 0; i < count; i++) {
      const { year, week } = isoWeek(start);
      buckets.unshift({
        key: `${year}-W${String(week).padStart(2, "0")}`,
        label: `W${week}`,
        from: start,
        to: addDays(start, 6)
      });
      start = addDays(start, -7);
    }
  } else if (granularity === "monthly") {
    let start = startOfMonth(endDate);
    for (let i = 0; i < count; i++) {
      buckets.unshift({ key: monthKey(start), label: monthLabel(monthKey(start)), from: start, to: endOfMonth(start) });
      start = startOfMonth(addMonths(start, -1));
    }
  } else {
    let start = startOfYear(endDate);
    for (let i = 0; i < count; i++) {
      buckets.unshift({ key: yearKey(start), label: yearKey(start), from: start, to: endOfYear(start) });
      start = startOfYear(addDays(start, -366));
    }
  }
  return buckets;
}
function pctChange(previousCents, currentCents) {
  if (previousCents === 0) return null;
  return roundHalfAwayFromZero((currentCents - previousCents) / Math.abs(previousCents) * 100);
}
function buildGrowthSeries(rows, granularity, count, endDate) {
  const buckets = lastBuckets(endDate, granularity, count);
  const sums = new Map(buckets.map((b) => [b.key, 0]));
  const first = buckets[0].from;
  const last = buckets[buckets.length - 1].to;
  for (const row of rows) {
    if (row.date < first || row.date > last) continue;
    for (const b of buckets) {
      if (row.date >= b.from && row.date <= b.to) {
        sums.set(b.key, (sums.get(b.key) ?? 0) + row.amountCents);
        break;
      }
    }
  }
  return buckets.map((b, i) => {
    const valueCents = sums.get(b.key) ?? 0;
    const prev = i > 0 ? sums.get(buckets[i - 1].key) ?? 0 : null;
    return { ...b, valueCents, pctChange: prev === null ? null : pctChange(prev, valueCents) };
  });
}
var init_growth = __esm({
  "../../packages/shared/src/growth.ts"() {
    "use strict";
    init_dates();
    init_money();
  }
});

// ../../packages/shared/src/payback.ts
function paybackPct(earnedCents, costCents) {
  assertCents(earnedCents);
  if (costCents === null || costCents === void 0 || costCents <= 0) return null;
  assertCents(costCents);
  return Math.floor(earnedCents / costCents * 100);
}
function isPaidBack(earnedCents, costCents) {
  const pct = paybackPct(earnedCents, costCents);
  return pct !== null && pct >= 100;
}
function remainingToPayback(earnedCents, costCents) {
  if (costCents === null || costCents === void 0 || costCents <= 0) return null;
  assertCents(earnedCents);
  assertCents(costCents);
  return Math.max(0, costCents - earnedCents);
}
function saleProfit(salePriceCents, purchaseCostCents) {
  assertCents(salePriceCents);
  assertCents(purchaseCostCents);
  return salePriceCents - purchaseCostCents;
}
function lifetimeResult(params) {
  const { earnedCents } = params;
  assertCents(earnedCents);
  return earnedCents + (params.saleCents ?? 0) - (params.costCents ?? 0) - (params.partsCents ?? 0);
}
var init_payback = __esm({
  "../../packages/shared/src/payback.ts"() {
    "use strict";
    init_money();
  }
});

// ../../packages/shared/src/pnl.ts
function netProfit(params) {
  assertCents(params.revenueNetCents);
  const cogs = params.cogsCents ?? 0;
  const exp = params.expensesCents ?? 0;
  const sal = params.salariesCents ?? 0;
  assertCents(cogs);
  assertCents(exp);
  assertCents(sal);
  return params.revenueNetCents - cogs - exp - sal;
}
function profitMarginPct(profitCents, revenueCents) {
  if (revenueCents === 0) return null;
  return roundHalfAwayFromZero(profitCents / revenueCents * 1e3) / 10;
}
function taxEstimate(profitCents, rateBp) {
  assertCents(profitCents);
  assertRateBp(rateBp);
  if (profitCents <= 0) return 0;
  return roundHalfAwayFromZero(profitCents * rateBp / 1e4);
}
function profitAfterTax(profitCents, rateBp) {
  return profitCents - taxEstimate(profitCents, rateBp);
}
function splitFiftyFifty(profitCents) {
  assertCents(profitCents);
  const half = profitCents >= 0 ? Math.floor(profitCents / 2) : Math.ceil(profitCents / 2);
  return [profitCents - half, half];
}
var init_pnl = __esm({
  "../../packages/shared/src/pnl.ts"() {
    "use strict";
    init_money();
    init_vat();
  }
});

// ../../packages/shared/src/types.ts
function normalizeHolderName(raw) {
  if (!raw) return null;
  const s = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (s === "") return null;
  if (/^ahm/.test(s)) return "Ahmed";
  if (/^sal(a?)m/.test(s)) return "Salman";
  if (/^(company( account)?|account|firma|yritys(tili)?|company bank)$/.test(s)) return "Company Account";
  if (s === "cash" || s === "k\xE4teinen" || s === "kateinen") return "Cash";
  return null;
}
function normalizePaymentMethod(raw) {
  if (!raw) return null;
  const s = raw.trim().toLowerCase().replace(/[\s-]+/g, "");
  if (s === "") return null;
  const map = {
    bank: "Bank transfer",
    banktransfer: "Bank transfer",
    transfer: "Bank transfer",
    tilisiirto: "Bank transfer",
    card: "Card",
    kortti: "Card",
    mobilepay: "MobilePay",
    mobile: "MobilePay",
    revolut: "Revolut",
    wise: "Wise",
    paypal: "PayPal",
    cash: "Cash",
    kateinen: "Cash",
    k\u00E4teinen: "Cash"
  };
  return map[s] ?? null;
}
var MODEL_CODES, DEFAULT_MODELS, DEFAULT_RECEIVED_BY, DEFAULT_PAYMENT_METHODS, DEFAULT_EXPENSE_CATEGORIES, DEFAULT_UNIT_PREFIXES, UNIT_CATEGORIES, PAYMENT_STATUSES, PAYMENT_STATUS_LABELS, OUTSTANDING_STATUSES, ENTRY_SOURCES;
var init_types = __esm({
  "../../packages/shared/src/types.ts"() {
    "use strict";
    MODEL_CODES = {
      RENTAL: "RENTAL",
      REPAIR: "REPAIR",
      SPARE_PARTS: "SPARE_PARTS",
      UNIT_SALES: "UNIT_SALES",
      MISC: "MISC",
      CONTRACT: "CONTRACT"
    };
    DEFAULT_MODELS = [
      { code: "RENTAL", nameEn: "Rental", nameFi: "Vuokraus", sortOrder: 1 },
      { code: "REPAIR", nameEn: "Repair & maintenance", nameFi: "Korjaus ja huolto", sortOrder: 2 },
      { code: "SPARE_PARTS", nameEn: "Spare parts", nameFi: "Varaosat", sortOrder: 3 },
      { code: "UNIT_SALES", nameEn: "Unit sales", nameFi: "Laitemyynti", sortOrder: 4 },
      { code: "MISC", nameEn: "Miscellaneous", nameFi: "Muut", sortOrder: 5 },
      { code: "CONTRACT", nameEn: "Contract work", nameFi: "Sopimusty\xF6t", sortOrder: 6 }
    ];
    DEFAULT_RECEIVED_BY = ["Ahmed", "Salman", "Company Account", "Cash"];
    DEFAULT_PAYMENT_METHODS = [
      "Bank transfer",
      "Card",
      "MobilePay",
      "Revolut",
      "Wise",
      "PayPal",
      "Cash"
    ];
    DEFAULT_EXPENSE_CATEGORIES = [
      { nameEn: "Rent", nameFi: "Vuokra" },
      { nameEn: "Utilities", nameFi: "S\xE4hk\xF6 ja vesi" },
      { nameEn: "Subscriptions", nameFi: "Tilaukset" },
      { nameEn: "Accounting", nameFi: "Kirjanpito" },
      { nameEn: "Marketing", nameFi: "Markkinointi" },
      { nameEn: "Tools", nameFi: "Ty\xF6kalut" },
      { nameEn: "Spare parts (stock)", nameFi: "Varaosat (varasto)" },
      { nameEn: "Unit purchases", nameFi: "Laitehankinnat" },
      { nameEn: "Import / shipping", nameFi: "Tuonti / rahti" },
      { nameEn: "Customs duties", nameFi: "Tullimaksut" },
      { nameEn: "Insurance", nameFi: "Vakuutukset" },
      { nameEn: "Salaries", nameFi: "Palkat" },
      { nameEn: "Other", nameFi: "Muut" }
    ];
    DEFAULT_UNIT_PREFIXES = [
      { prefix: "EE", brandName: "Ego Evo" },
      { prefix: "EE2", brandName: "Ego Evo 2" },
      { prefix: "EW", brandName: "Engwe" },
      { prefix: "FF", brandName: "Faafres" }
    ];
    UNIT_CATEGORIES = ["E-Scooter", "E-Bike", "Moped"];
    PAYMENT_STATUSES = ["PAID", "INVOICED", "PENDING", "NOT_YET_BILLED"];
    PAYMENT_STATUS_LABELS = {
      PAID: { en: "Paid", fi: "Maksettu" },
      INVOICED: { en: "Invoiced", fi: "Laskutettu" },
      PENDING: { en: "Pending", fi: "Odottaa" },
      NOT_YET_BILLED: { en: "Not yet billed", fi: "Ei viel\xE4 laskutettu" }
    };
    OUTSTANDING_STATUSES = ["INVOICED", "PENDING"];
    ENTRY_SOURCES = ["POS", "WEB", "WHATSAPP", "IMPORT", "SYSTEM"];
  }
});

// ../../packages/shared/src/whatsapp.ts
function err(message, format) {
  return { ok: false, error: format ? `${message}
Format: ${format}` : message };
}
function parseAmountSegment(seg) {
  const m = /^(.+?)(?:\s+disc(?:ount)?\s+(\S+))?$/i.exec(seg.trim());
  if (!m) return null;
  const gross = parseAmountToCents(m[1]);
  if (gross === null || gross < 0) return null;
  let discount = 0;
  if (m[2] !== void 0) {
    const d = parseAmountToCents(m[2]);
    if (d === null || d < 0) return null;
    discount = d;
  }
  return { grossCents: gross, discountCents: discount };
}
function parseWhatsAppMessage(text2) {
  const raw = (text2 ?? "").replace(/\r/g, "").trim();
  if (raw === "") return err("Empty message. Send HELP for the entry format.");
  const lines = raw.split("\n");
  const commandLine = lines[0].trim();
  const notes = lines.slice(1).join("\n").trim() || void 0;
  const firstWord = commandLine.split(/[\s|]+/)[0]?.toUpperCase();
  if (firstWord === "HELP" || firstWord === "?") return { ok: true, entry: { kind: "help" } };
  if (firstWord === "UNDO" || firstWord === "CANCEL") return { ok: true, entry: { kind: "undo" } };
  const segments = commandLine.split("|").map((s) => s.trim()).filter((s) => s !== "");
  if (segments.length < 2) {
    return err(
      "I could not read that. Separate fields with | (vertical bar).",
      "RENT | EE2-251001 | 45 | cash | Salman \u2014 or send HELP"
    );
  }
  const keywordRaw = segments[0].toUpperCase();
  const keywordMap = {
    RENT: "RENTAL",
    RENTAL: "RENTAL",
    REPAIR: "REPAIR",
    FIX: "REPAIR",
    PART: "SPARE_PARTS",
    PARTS: "SPARE_PARTS",
    SALE: "UNIT_SALES",
    SELL: "UNIT_SALES",
    SOLD: "UNIT_SALES",
    EXP: "EXPENSE",
    EXPENSE: "EXPENSE",
    COST: "EXPENSE"
  };
  const type = keywordMap[keywordRaw];
  if (!type) {
    return err(
      `Unknown entry type "${segments[0]}". Use RENT, REPAIR, PART, SALE or EXP.`,
      "Send HELP for all formats."
    );
  }
  let vatOverride;
  let extraDiscount = 0;
  const rest = [];
  for (const seg of segments.slice(1)) {
    const u = seg.toUpperCase();
    if (u === "VAT") {
      vatOverride = true;
      continue;
    }
    if (u === "NOVAT" || u === "NO VAT") {
      vatOverride = false;
      continue;
    }
    const disc = /^DISC(?:OUNT)?\s+(\S+)$/i.exec(seg);
    if (disc) {
      const d = parseAmountToCents(disc[1]);
      if (d === null || d < 0) return err(`I could not read the discount "${seg}".`, FORMAT_OF[type]);
      extraDiscount += d;
      continue;
    }
    rest.push(seg);
  }
  if (type === "EXPENSE") {
    if (rest.length < 2) return err("An expense needs a vendor and an amount.", FORMAT_OF.EXPENSE);
    const vendor = rest[0];
    const amount2 = parseAmountSegment(rest[1]);
    if (!amount2) return err(`"${rest[1]}" is not an amount.`, FORMAT_OF.EXPENSE);
    let paidBy;
    let category;
    for (const seg of rest.slice(2)) {
      const holder = normalizeHolderName(seg);
      if (holder && !paidBy) {
        paidBy = holder;
        continue;
      }
      if (!category) {
        category = seg;
        continue;
      }
      return err(`I did not understand "${seg}".`, FORMAT_OF.EXPENSE);
    }
    return {
      ok: true,
      entry: { kind: "expense", vendor, grossCents: amount2.grossCents, paidBy, category, notes }
    };
  }
  let unitCode;
  let itemName;
  let amount = null;
  let tail;
  if (type === "REPAIR") {
    if (rest.length < 1) return err("A repair needs an amount.", FORMAT_OF.REPAIR);
    amount = parseAmountSegment(rest[0]);
    if (!amount) return err(`"${rest[0]}" is not an amount.`, FORMAT_OF.REPAIR);
    tail = rest.slice(1);
  } else {
    if (rest.length < 2) {
      return err(
        type === "SPARE_PARTS" ? "A part sale needs an item name and an amount." : "Needs a unit and an amount.",
        FORMAT_OF[type]
      );
    }
    if (type === "SPARE_PARTS") itemName = rest[0];
    else unitCode = rest[0];
    amount = parseAmountSegment(rest[1]);
    if (!amount) return err(`"${rest[1]}" is not an amount.`, FORMAT_OF[type]);
    tail = rest.slice(2);
  }
  let paymentMethod;
  let receivedBy;
  let labourCents;
  let partsCents;
  for (const seg of tail) {
    const breakdown = /labou?r\s+([\d.,]+)|parts?\s+([\d.,]+)/gi;
    let bm;
    let matchedBreakdown = false;
    if (type === "REPAIR") {
      while ((bm = breakdown.exec(seg)) !== null) {
        matchedBreakdown = true;
        if (bm[1] !== void 0) labourCents = parseAmountToCents(bm[1]) ?? void 0;
        if (bm[2] !== void 0) partsCents = parseAmountToCents(bm[2]) ?? void 0;
      }
      if (matchedBreakdown) continue;
    }
    const method = normalizePaymentMethod(seg);
    const holder = normalizeHolderName(seg);
    if (method && !paymentMethod && !(holder === "Ahmed" || holder === "Salman" || holder === "Company Account")) {
      paymentMethod = method;
      continue;
    }
    if (holder && !receivedBy) {
      receivedBy = holder;
      continue;
    }
    if (method && !paymentMethod) {
      paymentMethod = method;
      continue;
    }
    return err(
      `I did not understand "${seg}". Use a payment (cash, bank, card, mobilepay, revolut, wise, paypal) and a receiver (Ahmed, Salman, Company Account, Cash).`,
      FORMAT_OF[type]
    );
  }
  if (type === "REPAIR" && labourCents !== void 0 && partsCents !== void 0) {
    const sum = labourCents + partsCents;
    if (sum !== amount.grossCents) {
      return err(
        `Labour + parts (${(labourCents / 100).toFixed(2)} + ${(partsCents / 100).toFixed(2)}) does not equal the amount ${(amount.grossCents / 100).toFixed(2)}.`,
        FORMAT_OF.REPAIR
      );
    }
  }
  return {
    ok: true,
    entry: {
      kind: "income",
      model: type,
      unitCode,
      itemName,
      grossCents: amount.grossCents,
      discountCents: amount.discountCents + extraDiscount,
      vatOverride,
      paymentMethod,
      receivedBy,
      labourCents,
      partsCents,
      notes
    }
  };
}
var WHATSAPP_HELP_TEXT, FORMAT_OF;
var init_whatsapp = __esm({
  "../../packages/shared/src/whatsapp.ts"() {
    "use strict";
    init_money();
    init_types();
    WHATSAPP_HELP_TEXT = [
      "Entry format (one line, fields separated by | ):",
      "RENT | unit | amount | payment | received by",
      "REPAIR | amount | labour 50 parts 30 | payment | received by",
      "PART | item name | amount | payment | received by",
      "SALE | unit | amount | payment | received by",
      "EXP | vendor | amount | paid by | category",
      "",
      "Payment: cash, bank, card, mobilepay, revolut, wise, paypal",
      "Received by / paid by: Ahmed, Salman, Company Account, Cash",
      'Discount: add "DISC 5" after the amount. VAT / NOVAT overrides the VAT flag.',
      "Write notes on the next line. UNDO cancels your last entry (within 10 minutes)."
    ].join("\n");
    FORMAT_OF = {
      RENTAL: "RENT | unit | amount | payment | received by",
      REPAIR: "REPAIR | amount | labour 50 parts 30 | payment | received by",
      SPARE_PARTS: "PART | item name | amount | payment | received by",
      UNIT_SALES: "SALE | unit | amount | payment | received by",
      EXPENSE: "EXP | vendor | amount | paid by | category"
    };
  }
});

// ../../packages/shared/src/index.ts
var src_exports = {};
__export(src_exports, {
  DEFAULT_EXPENSE_CATEGORIES: () => DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_MODELS: () => DEFAULT_MODELS,
  DEFAULT_PAYMENT_METHODS: () => DEFAULT_PAYMENT_METHODS,
  DEFAULT_RECEIVED_BY: () => DEFAULT_RECEIVED_BY,
  DEFAULT_UNIT_PREFIXES: () => DEFAULT_UNIT_PREFIXES,
  ENTRY_SOURCES: () => ENTRY_SOURCES,
  MODEL_CODES: () => MODEL_CODES,
  OUTSTANDING_STATUSES: () => OUTSTANDING_STATUSES,
  PAYMENT_STATUSES: () => PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS: () => PAYMENT_STATUS_LABELS,
  UNIT_CATEGORIES: () => UNIT_CATEGORIES,
  WHATSAPP_HELP_TEXT: () => WHATSAPP_HELP_TEXT,
  addDays: () => addDays,
  addMonths: () => addMonths,
  addVatToNet: () => addVatToNet,
  assertCents: () => assertCents,
  assertISODate: () => assertISODate,
  assertRateBp: () => assertRateBp,
  bpToPct: () => bpToPct,
  buildGrowthSeries: () => buildGrowthSeries,
  classifyBarcode: () => classifyBarcode,
  compareISO: () => compareISO,
  ean13CheckDigit: () => ean13CheckDigit,
  endOfMonth: () => endOfMonth,
  endOfYear: () => endOfYear,
  finnishReferenceCheckDigit: () => finnishReferenceCheckDigit,
  formatEUR: () => formatEUR,
  formatFinnishReference: () => formatFinnishReference,
  fromCents: () => fromCents,
  incomeVat: () => incomeVat,
  internalProductCode: () => internalProductCode,
  isPaidBack: () => isPaidBack,
  isValidBusinessId: () => isValidBusinessId,
  isValidEan13: () => isValidEan13,
  isValidFinnishReference: () => isValidFinnishReference,
  isoDayOfWeek: () => isoDayOfWeek,
  isoWeek: () => isoWeek,
  isoWeekKey: () => isoWeekKey,
  isoWeekLabel: () => isoWeekLabel,
  lastBuckets: () => lastBuckets,
  lifetimeResult: () => lifetimeResult,
  makeEan13: () => makeEan13,
  makeFinnishReference: () => makeFinnishReference,
  monthKey: () => monthKey,
  monthLabel: () => monthLabel,
  netProfit: () => netProfit,
  normalizeHolderName: () => normalizeHolderName,
  normalizePaymentMethod: () => normalizePaymentMethod,
  parseAmountToCents: () => parseAmountToCents,
  parseFlexibleDate: () => parseFlexibleDate,
  parseInternalProductCode: () => parseInternalProductCode,
  parseWhatsAppMessage: () => parseWhatsAppMessage,
  paybackPct: () => paybackPct,
  pctChange: () => pctChange,
  pctToBp: () => pctToBp,
  periodRange: () => periodRange,
  profitAfterTax: () => profitAfterTax,
  profitMarginPct: () => profitMarginPct,
  rateOnDate: () => rateOnDate,
  reclaimableVat: () => reclaimableVat,
  remainingToPayback: () => remainingToPayback,
  roundHalfAwayFromZero: () => roundHalfAwayFromZero,
  saleProfit: () => saleProfit,
  splitFiftyFifty: () => splitFiftyFifty,
  splitGross: () => splitGross,
  startOfIsoWeek: () => startOfIsoWeek,
  startOfMonth: () => startOfMonth,
  startOfYear: () => startOfYear,
  sumCents: () => sumCents,
  taxEstimate: () => taxEstimate,
  toCents: () => toCents,
  todayInHelsinki: () => todayInHelsinki,
  vatPayable: () => vatPayable,
  yearKey: () => yearKey,
  yymmdd: () => yymmdd
});
var init_src = __esm({
  "../../packages/shared/src/index.ts"() {
    "use strict";
    init_money();
    init_vat();
    init_refnum();
    init_barcode();
    init_dates();
    init_growth();
    init_payback();
    init_pnl();
    init_types();
    init_whatsapp();
  }
});

// src/services/entries.ts
async function createEntry(tx, input) {
  const discount = input.discountCents ?? 0;
  if (discount < 0) throw badRequest("BAD_DISCOUNT", "Discount cannot be negative");
  const grossAfterDiscount = input.grossBeforeDiscountCents - discount;
  if (grossAfterDiscount < 0) {
    throw badRequest("DISCOUNT_EXCEEDS_AMOUNT", "Discount is larger than the amount");
  }
  let paymentStatus = input.paymentStatus;
  let paidNowCents = input.paidNowCents ?? 0;
  if (paidNowCents < 0) throw badRequest("BAD_PAID_NOW", "The amount paid now cannot be negative");
  if (paidNowCents > 0) {
    if (paymentStatus !== "PENDING" && paymentStatus !== "INVOICED") {
      throw badRequest("BAD_PAID_NOW", "A part-payment can only be recorded on an unpaid (pending or invoiced) entry");
    }
    if (paidNowCents > grossAfterDiscount) {
      throw badRequest("PAID_NOW_EXCEEDS_AMOUNT", "The amount paid now is more than the total");
    }
    if (paidNowCents === grossAfterDiscount) {
      paymentStatus = "PAID";
      paidNowCents = 0;
    }
  }
  if ((paymentStatus === "PAID" || paidNowCents > 0) && !input.receivedById) {
    throw badRequest("RECEIVED_BY_REQUIRED", '"Amount received by" is required for received money');
  }
  const vat = incomeVat(grossAfterDiscount, input.vatRateBp, input.vatInvoice);
  let segment = "INDIVIDUAL";
  if (input.customerId) {
    const customer = await tx.customer.findUnique({ where: { id: input.customerId } });
    if (!customer) throw badRequest("BAD_CUSTOMER", "Customer not found");
    segment = customer.type;
  }
  const entry = await tx.entry.create({
    data: {
      entryDate: /* @__PURE__ */ new Date(`${input.entryDate}T00:00:00Z`),
      modelId: input.modelId,
      unitId: input.unitId ?? null,
      customerId: input.customerId ?? null,
      customerName: input.customerName ?? null,
      description: input.description ?? null,
      grossCents: grossAfterDiscount,
      discountCents: discount,
      discountReason: input.discountReason ?? null,
      vatInvoice: input.vatInvoice,
      vatRateBp: input.vatRateBp,
      vatCents: vat.vatCents,
      netCents: vat.netCents,
      labourCents: input.labourCents ?? null,
      partsCents: input.partsCents ?? null,
      paymentStatus,
      paymentMethodId: input.paymentMethodId ?? null,
      receivedById: input.receivedById ?? null,
      segment,
      source: input.source,
      saleId: input.saleId ?? null,
      rentalId: input.rentalId ?? null,
      invoiceId: input.invoiceId ?? null,
      whatsappMessageId: input.whatsappMessageId ?? null,
      importBatchId: input.importBatchId ?? null,
      needsReview: input.needsReview ?? false,
      reviewReason: input.reviewReason ?? null,
      createdById: currentUserId() ?? null
    }
  });
  if (discount > 0) {
    await tx.discountRecord.create({
      data: {
        date: entry.entryDate,
        amountCents: discount,
        reason: input.discountReason ?? null,
        modelId: input.modelId,
        entryId: entry.id,
        saleId: input.saleId ?? null,
        invoiceId: input.invoiceId ?? null
      }
    });
  }
  const receivedNowCents = paymentStatus === "PAID" ? grossAfterDiscount : paidNowCents;
  if ((paymentStatus === "PAID" || receivedNowCents > 0) && input.receivedById) {
    await tx.payment.create({
      data: {
        date: entry.entryDate,
        amountCents: receivedNowCents,
        methodId: input.paymentMethodId ?? null,
        receivedById: input.receivedById,
        entryId: entry.id,
        saleId: input.saleId ?? null,
        invoiceId: input.invoiceId ?? null,
        createdById: currentUserId() ?? null
      }
    });
  }
  return entry;
}
async function voidEntry(tx, entryId, reason) {
  const entry = await tx.entry.findUnique({ where: { id: entryId } });
  if (!entry) throw badRequest("NOT_FOUND", "Entry not found");
  if (entry.status === "VOID") return entry;
  const updated = await tx.entry.update({
    where: { id: entryId },
    data: { status: "VOID", voidReason: reason }
  });
  await tx.payment.updateMany({ where: { entryId }, data: { status: "VOID" } });
  await tx.discountRecord.deleteMany({ where: { entryId } });
  return updated;
}
async function defaultVatInvoice(receivedById, paymentMethodId) {
  const defaults = await getSetting("vatDefaults", {
    byHolder: {}
  });
  if (receivedById) {
    const holder = await prisma.moneyHolder.findUnique({ where: { id: receivedById } });
    if (holder && holder.name in defaults.byHolder) return defaults.byHolder[holder.name];
  }
  if (paymentMethodId) {
    const method = await prisma.paymentMethod.findUnique({ where: { id: paymentMethodId } });
    if (method) return method.defaultVatInvoice;
  }
  return false;
}
async function vatRateOn(date) {
  const rate = await prisma.vatRate.findFirst({
    where: { isDefault: true, validFrom: { lte: /* @__PURE__ */ new Date(`${date}T00:00:00Z`) } },
    orderBy: { validFrom: "desc" }
  });
  return rate?.rateBp ?? 2550;
}
async function taxRateOn(date) {
  const rate = await prisma.taxRate.findFirst({
    where: { validFrom: { lte: /* @__PURE__ */ new Date(`${date}T00:00:00Z`) } },
    orderBy: { validFrom: "desc" }
  });
  return rate?.rateBp ?? 2e3;
}
var init_entries = __esm({
  "src/services/entries.ts"() {
    "use strict";
    init_src();
    init_db();
    init_errors();
    init_settings();
    init_context();
  }
});

// src/services/balances.ts
function isOpenStatus(status) {
  return OPEN_STATUSES.includes(status);
}
async function paidCentsByEntryIds(entryIds, tx = prisma) {
  const map = /* @__PURE__ */ new Map();
  if (entryIds.length === 0) return map;
  const grouped = await tx.payment.groupBy({
    by: ["entryId"],
    where: { entryId: { in: entryIds }, status: "ACTIVE" },
    _sum: { amountCents: true }
  });
  for (const row of grouped) {
    if (row.entryId !== null) map.set(row.entryId, row._sum.amountCents ?? 0);
  }
  return map;
}
function receivedCentsOf(e, paidCents) {
  if (e.paymentStatus === "PAID") return e.grossCents;
  if (isOpenStatus(e.paymentStatus)) return Math.min(paidCents, e.grossCents);
  return 0;
}
function outstandingCentsOf(e, paidCents) {
  if (!isOpenStatus(e.paymentStatus)) return 0;
  if (e.grossCents < 0) return e.grossCents;
  return Math.max(0, e.grossCents - paidCents);
}
async function withBalances(entries, tx = prisma) {
  const openIds = entries.filter((e) => isOpenStatus(e.paymentStatus)).map((e) => e.id);
  const paid = await paidCentsByEntryIds(openIds, tx);
  return entries.map((e) => {
    const p = paid.get(e.id) ?? 0;
    return {
      ...e,
      receivedCents: receivedCentsOf(e, p),
      outstandingCents: outstandingCentsOf(e, p)
    };
  });
}
var OPEN_STATUSES;
var init_balances = __esm({
  "src/services/balances.ts"() {
    "use strict";
    init_db();
    OPEN_STATUSES = ["INVOICED", "PENDING"];
  }
});

// src/modules/rentals/service.ts
function serializeEntry(e) {
  return {
    id: e.id,
    entryDate: fromDbDate(e.entryDate),
    description: e.description,
    grossCents: e.grossCents,
    discountCents: e.discountCents,
    discountReason: e.discountReason,
    vatInvoice: e.vatInvoice,
    vatRateBp: e.vatRateBp,
    vatCents: e.vatCents,
    netCents: e.netCents,
    paymentStatus: e.paymentStatus,
    paymentMethod: e.paymentMethod,
    receivedBy: e.receivedBy,
    source: e.source,
    status: e.status,
    voidReason: e.voidReason
  };
}
function serializeRental(r) {
  return {
    id: r.id,
    unit: { id: r.unit.id, code: r.unit.code, brand: r.unit.brand },
    customer: r.customer,
    customerName: r.customerName,
    handOverDate: isoOrNull(r.handOverDate),
    startDate: fromDbDate(r.startDate),
    endDate: isoOrNull(r.endDate),
    periodText: r.periodText,
    amountCents: r.amountCents,
    depositCents: r.depositCents,
    recurring: r.recurring,
    parentId: r.parentId,
    agreementSigned: r.agreementSigned,
    notes: r.notes,
    paymentStatus: r.entry?.paymentStatus ?? null,
    receivedBy: r.entry?.receivedBy ?? null,
    vatInvoice: r.entry?.vatInvoice ?? false,
    entryId: r.entry?.id ?? null,
    needsReview: r.needsReview,
    reviewReason: r.reviewReason,
    source: r.source,
    status: r.status,
    createdAt: r.createdAt.toISOString()
  };
}
function serializeRentalDetail(r) {
  return {
    ...serializeRental(r),
    entry: r.entry ? serializeEntry(r.entry) : null,
    attachments: r.attachments.map((a) => ({
      id: a.id,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      createdAt: a.createdAt.toISOString()
    })),
    children: r.children.map(serializeRental)
  };
}
function formatPeriodText(start, end) {
  const fmt = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  return `${fmt(start)} TO ${fmt(end)}`;
}
function impliedPeriodEnd(start) {
  return addDays(addMonths(start, 1), -1);
}
function computeNextPeriod(startDate, endDate) {
  const nextStart = addMonths(startDate, 1);
  const nextEnd = endDate ? addMonths(endDate, 1) : null;
  return {
    startDate: nextStart,
    endDate: nextEnd,
    periodText: formatPeriodText(nextStart, nextEnd ?? impliedPeriodEnd(nextStart))
  };
}
async function rentalModelId(tx) {
  const model = await tx.businessModel.findUnique({ where: { code: "RENTAL" } });
  if (!model) throw new AppError(500, "MODEL_MISSING", "Business model RENTAL is not seeded");
  return model.id;
}
function entryDescription(unitCode, periodText) {
  return periodText ? `Rental ${unitCode} ${periodText}` : `Rental ${unitCode}`;
}
async function assertRentableUnit(unitId) {
  const unit = await prisma.unit.findUnique({ where: { id: unitId } });
  if (!unit) throw notFound("Unit");
  if (!unit.active || unit.status === "SOLD" || unit.status === "DISPOSED") {
    throw badRequest("UNIT_NOT_RENTABLE", `Unit ${unit.code} can no longer be rented out`);
  }
  return unit;
}
async function occupyUnit(tx, unitId) {
  const unit = await tx.unit.findUnique({ where: { id: unitId } });
  if (unit && unit.status === "AVAILABLE") {
    await tx.unit.update({ where: { id: unitId }, data: { status: "ON_RENT" } });
  }
}
async function releaseUnitIfIdle(tx, unitId, excludeRentalId) {
  const unit = await tx.unit.findUnique({ where: { id: unitId } });
  if (!unit || unit.status !== "ON_RENT") return;
  const today = toDbDate(todayInHelsinki());
  const covering = await tx.rental.findFirst({
    where: {
      unitId,
      status: "ACTIVE",
      id: { not: excludeRentalId },
      startDate: { lte: today },
      OR: [{ endDate: null }, { endDate: { gte: today } }]
    },
    select: { id: true }
  });
  if (!covering) {
    await tx.unit.update({ where: { id: unitId }, data: { status: "AVAILABLE" } });
  }
}
async function segmentFor(customerId) {
  if (!customerId) return "INDIVIDUAL";
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) throw badRequest("BAD_CUSTOMER", "Customer not found");
  return customer.type;
}
async function createRental(body, source) {
  const unit = await assertRentableUnit(body.unitId);
  if (body.endDate && body.endDate < body.startDate) {
    throw badRequest("BAD_PERIOD", "End date is before start date");
  }
  const vatInvoice = body.vatInvoice ?? await defaultVatInvoice(body.receivedById, body.paymentMethodId);
  const vatRateBp = body.vatRateBp ?? await vatRateOn(body.startDate);
  const periodText = body.periodText ?? formatPeriodText(body.startDate, body.endDate ?? impliedPeriodEnd(body.startDate));
  const rentalId = await prisma.$transaction(async (tx) => {
    const modelId = await rentalModelId(tx);
    const rental = await tx.rental.create({
      data: {
        unitId: body.unitId,
        customerId: body.customerId ?? null,
        customerName: body.customerName ?? null,
        handOverDate: body.handOverDate ? toDbDate(body.handOverDate) : null,
        startDate: toDbDate(body.startDate),
        endDate: body.endDate ? toDbDate(body.endDate) : null,
        periodText,
        amountCents: body.amountCents,
        depositCents: body.depositCents,
        recurring: body.recurring,
        agreementSigned: body.agreementSigned,
        notes: body.notes ?? null,
        source,
        createdById: currentUserId() ?? null
      }
    });
    await createEntry(tx, {
      entryDate: body.startDate,
      modelId,
      unitId: body.unitId,
      customerId: body.customerId ?? null,
      customerName: body.customerName ?? null,
      description: entryDescription(unit.code, periodText),
      grossBeforeDiscountCents: body.amountCents,
      discountCents: body.discountCents,
      discountReason: body.discountReason ?? null,
      vatInvoice,
      vatRateBp,
      paymentStatus: body.paymentStatus,
      paymentMethodId: body.paymentMethodId ?? null,
      receivedById: body.receivedById ?? null,
      source,
      rentalId: rental.id
    });
    await occupyUnit(tx, body.unitId);
    return rental.id;
  });
  const created = await prisma.rental.findUnique({
    where: { id: rentalId },
    include: { entry: true }
  });
  await audit("CREATE", "rentals", rentalId, void 0, created);
  return rentalId;
}
async function updateRental(id, body) {
  const rental = await prisma.rental.findUnique({
    where: { id },
    include: { entry: true, unit: true }
  });
  if (!rental) throw notFound("Rental");
  if (rental.status === "VOID") throw conflict("RENTAL_VOID", "A voided rental cannot be edited");
  const entry = rental.entry;
  if (entry?.invoiceId != null) {
    const financial = [
      "unitId",
      "customerId",
      "customerName",
      "startDate",
      "amountCents",
      "discountCents",
      "discountReason",
      "vatInvoice",
      "vatRateBp",
      "paymentStatus",
      "paymentMethodId",
      "receivedById"
    ];
    const touched = financial.filter((k) => body[k] !== void 0);
    if (touched.length > 0) {
      throw conflict(
        "LINKED_ENTRY",
        `This rental is invoiced \u2014 change ${touched.join(", ")} through the invoice (payments or a credit note)`
      );
    }
  }
  const unitId = body.unitId ?? rental.unitId;
  let unitCode = rental.unit.code;
  if (unitId !== rental.unitId) {
    unitCode = (await assertRentableUnit(unitId)).code;
  }
  const origStart = fromDbDate(rental.startDate);
  const origEnd = rental.endDate ? fromDbDate(rental.endDate) : null;
  const startDate = body.startDate ?? origStart;
  const endDate = body.endDate === void 0 ? origEnd : body.endDate;
  if (endDate && endDate < startDate)
    throw badRequest("BAD_PERIOD", "End date is before start date");
  const datesChanged = startDate !== origStart || endDate !== origEnd;
  const customerId = body.customerId === void 0 ? rental.customerId : body.customerId;
  const customerName = body.customerName === void 0 ? rental.customerName : body.customerName;
  const amountCents = body.amountCents ?? rental.amountCents;
  const periodText = body.periodText !== void 0 ? body.periodText : datesChanged ? formatPeriodText(startDate, endDate ?? impliedPeriodEnd(startDate)) : rental.periodText;
  const discountCents = body.discountCents ?? entry?.discountCents ?? 0;
  const discountReason = body.discountReason === void 0 ? entry?.discountReason ?? null : body.discountReason;
  const receivedById = body.receivedById === void 0 ? entry?.receivedById ?? null : body.receivedById;
  const paymentMethodId = body.paymentMethodId === void 0 ? entry?.paymentMethodId ?? null : body.paymentMethodId;
  const vatInvoice = body.vatInvoice ?? entry?.vatInvoice ?? await defaultVatInvoice(receivedById, paymentMethodId);
  const vatRateBp = body.vatRateBp ?? entry?.vatRateBp ?? await vatRateOn(startDate);
  const paymentStatus = body.paymentStatus ?? entry?.paymentStatus ?? "NOT_YET_BILLED";
  const grossCents = amountCents - discountCents;
  if (grossCents < 0) {
    throw badRequest("DISCOUNT_EXCEEDS_AMOUNT", "Discount is larger than the amount");
  }
  if (paymentStatus === "PAID" && !receivedById) {
    throw badRequest("RECEIVED_BY_REQUIRED", '"Amount received by" is required for received money');
  }
  const vat = incomeVat(grossCents, vatRateBp, vatInvoice);
  const segment = await segmentFor(customerId);
  const description = entryDescription(unitCode, periodText);
  await prisma.$transaction(async (tx) => {
    await tx.rental.update({
      where: { id },
      data: {
        unitId,
        customerId,
        customerName,
        handOverDate: body.handOverDate === void 0 ? void 0 : body.handOverDate ? toDbDate(body.handOverDate) : null,
        startDate: toDbDate(startDate),
        endDate: endDate ? toDbDate(endDate) : null,
        periodText,
        amountCents,
        depositCents: body.depositCents,
        recurring: body.recurring,
        agreementSigned: body.agreementSigned,
        notes: body.notes === void 0 ? void 0 : body.notes
      }
    });
    if (entry) {
      await tx.entry.update({
        where: { id: entry.id },
        data: {
          entryDate: toDbDate(startDate),
          unitId,
          customerId,
          customerName,
          description,
          grossCents,
          discountCents,
          discountReason,
          vatInvoice,
          vatRateBp,
          vatCents: vat.vatCents,
          netCents: vat.netCents,
          paymentStatus,
          paymentMethodId,
          receivedById,
          segment
        }
      });
      await tx.discountRecord.deleteMany({ where: { entryId: entry.id } });
      if (discountCents > 0) {
        await tx.discountRecord.create({
          data: {
            date: toDbDate(startDate),
            amountCents: discountCents,
            reason: discountReason,
            modelId: entry.modelId,
            entryId: entry.id
          }
        });
      }
      const activePayments = await tx.payment.findMany({
        where: { entryId: entry.id, status: "ACTIVE" },
        orderBy: { id: "asc" }
      });
      if (paymentStatus === "PAID") {
        if (!receivedById) {
          throw badRequest(
            "RECEIVED_BY_REQUIRED",
            '"Amount received by" is required for received money'
          );
        }
        if (activePayments.length === 0) {
          await tx.payment.create({
            data: {
              date: toDbDate(startDate),
              amountCents: grossCents,
              methodId: paymentMethodId,
              receivedById,
              entryId: entry.id,
              createdById: currentUserId() ?? null
            }
          });
        } else if (entry.paymentStatus !== "PAID") {
          const received = activePayments.reduce((acc, p) => acc + p.amountCents, 0);
          const remainder = grossCents - received;
          if (remainder < 0) {
            throw badRequest(
              "AMOUNT_BELOW_PAID",
              "More money was already received than the amount of this rental"
            );
          }
          if (remainder > 0) {
            await tx.payment.create({
              data: {
                date: toDbDate(todayInHelsinki()),
                amountCents: remainder,
                methodId: paymentMethodId,
                receivedById,
                entryId: entry.id,
                createdById: currentUserId() ?? null
              }
            });
          }
        } else if (activePayments.length === 1) {
          await tx.payment.update({
            where: { id: activePayments[0].id },
            data: { amountCents: grossCents, receivedById, methodId: paymentMethodId }
          });
        } else {
          const last = activePayments[activePayments.length - 1];
          const earlier = activePayments.slice(0, -1).reduce((acc, p) => acc + p.amountCents, 0);
          if (grossCents - earlier <= 0) {
            throw badRequest(
              "AMOUNT_BELOW_PAID",
              "The new amount is not more than the part-payments already received"
            );
          }
          await tx.payment.update({
            where: { id: last.id },
            data: { amountCents: grossCents - earlier }
          });
        }
      } else if (entry.paymentStatus === "PAID") {
        await tx.payment.updateMany({
          where: { entryId: entry.id, status: "ACTIVE" },
          data: { status: "VOID" }
        });
      }
    } else {
      await createEntry(tx, {
        entryDate: startDate,
        modelId: await rentalModelId(tx),
        unitId,
        customerId,
        customerName,
        description,
        grossBeforeDiscountCents: amountCents,
        discountCents,
        discountReason,
        vatInvoice,
        vatRateBp,
        paymentStatus,
        paymentMethodId,
        receivedById,
        source: "WEB",
        rentalId: id
      });
    }
    if (unitId !== rental.unitId) {
      await occupyUnit(tx, unitId);
      await releaseUnitIfIdle(tx, rental.unitId, id);
    }
  });
  const after = await prisma.rental.findUnique({ where: { id }, include: { entry: true } });
  await audit("UPDATE", "rentals", id, rental, after);
}
async function voidRental(id, reason) {
  const rental = await prisma.rental.findUnique({ where: { id }, include: { entry: true } });
  if (!rental) throw notFound("Rental");
  if (rental.status === "VOID") throw conflict("ALREADY_VOID", "Rental is already voided");
  if (rental.entry?.invoiceId != null && rental.entry.status === "ACTIVE") {
    throw conflict(
      "LINKED_ENTRY",
      "This rental is invoiced \u2014 cancel it with a credit note on the invoice"
    );
  }
  await prisma.$transaction(async (tx) => {
    await tx.rental.update({ where: { id }, data: { status: "VOID" } });
    if (rental.entry) await voidEntry(tx, rental.entry.id, reason);
    await releaseUnitIfIdle(tx, rental.unitId, id);
  });
  await audit("VOID", "rentals", id, rental, { status: "VOID", reason });
}
async function generateNextRental(id, source) {
  const original = await prisma.rental.findUnique({
    where: { id },
    include: { entry: true, unit: true }
  });
  if (!original) throw notFound("Rental");
  if (original.status === "VOID") {
    throw conflict("RENTAL_VOID", "Cannot generate the next period from a voided rental");
  }
  if (!original.unit.active || original.unit.status === "SOLD" || original.unit.status === "DISPOSED") {
    throw badRequest(
      "UNIT_NOT_RENTABLE",
      `Unit ${original.unit.code} can no longer be rented out \u2014 turn off recurring or void the rental`
    );
  }
  const next = computeNextPeriod(
    fromDbDate(original.startDate),
    original.endDate ? fromDbDate(original.endDate) : null
  );
  const seriesRootId = original.parentId ?? original.id;
  const vatInvoice = original.entry?.vatInvoice ?? false;
  const vatRateBp = await vatRateOn(next.startDate);
  const createdId = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.rental.findFirst({
      where: {
        status: "ACTIVE",
        startDate: toDbDate(next.startDate),
        OR: [{ parentId: seriesRootId }, { id: seriesRootId }]
      },
      select: { id: true }
    });
    if (duplicate) {
      throw conflict(
        "PERIOD_EXISTS",
        `A rental for the period starting ${next.startDate} already exists in this series`
      );
    }
    const modelId = await rentalModelId(tx);
    const rental = await tx.rental.create({
      data: {
        unitId: original.unitId,
        customerId: original.customerId,
        customerName: original.customerName,
        startDate: toDbDate(next.startDate),
        endDate: next.endDate ? toDbDate(next.endDate) : null,
        periodText: next.periodText,
        amountCents: original.amountCents,
        depositCents: 0,
        // the deposit is held once per series, on the first period
        recurring: original.recurring,
        parentId: seriesRootId,
        agreementSigned: original.agreementSigned,
        source,
        createdById: currentUserId() ?? null
      }
    });
    await createEntry(tx, {
      entryDate: next.startDate,
      modelId,
      unitId: original.unitId,
      customerId: original.customerId,
      customerName: original.customerName,
      description: entryDescription(original.unit.code, next.periodText),
      grossBeforeDiscountCents: original.amountCents,
      discountCents: 0,
      vatInvoice,
      vatRateBp,
      paymentStatus: "NOT_YET_BILLED",
      source,
      rentalId: rental.id
    });
    await occupyUnit(tx, original.unitId);
    return rental.id;
  });
  const created = await prisma.rental.findUnique({
    where: { id: createdId },
    include: { entry: true }
  });
  await audit("CREATE", "rentals", createdId, void 0, created);
  return createdId;
}
var rentalInclude, rentalDetailInclude, toDbDate, fromDbDate, isoOrNull;
var init_service = __esm({
  "src/modules/rentals/service.ts"() {
    "use strict";
    init_src();
    init_db();
    init_errors();
    init_context();
    init_audit();
    init_entries();
    rentalInclude = {
      unit: { select: { id: true, code: true, brand: true, status: true } },
      customer: { select: { id: true, name: true, type: true } },
      entry: {
        include: {
          receivedBy: { select: { id: true, name: true } },
          paymentMethod: { select: { id: true, name: true } }
        }
      }
    };
    rentalDetailInclude = {
      ...rentalInclude,
      attachments: {
        select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true }
      },
      children: { include: rentalInclude, orderBy: { startDate: "asc" } }
    };
    toDbDate = (d) => /* @__PURE__ */ new Date(`${d}T00:00:00Z`);
    fromDbDate = (d) => d.toISOString().slice(0, 10);
    isoOrNull = (d) => d ? fromDbDate(d) : null;
  }
});

// src/services/pdf.ts
import PdfPrinter from "pdfmake";
async function getPrinter() {
  if (printer) return printer;
  const mod = await import("pdfmake/build/vfs_fonts.js");
  const vfs = mod?.pdfMake?.vfs ?? mod?.default?.pdfMake?.vfs ?? mod?.vfs ?? mod?.default?.vfs ?? mod?.default ?? mod;
  const font = (name) => {
    const b64 = vfs[name];
    if (!b64) throw new Error(`pdfmake font missing from vfs: ${name}`);
    return Buffer.from(b64, "base64");
  };
  printer = new PdfPrinter({
    Roboto: {
      normal: font("Roboto-Regular.ttf"),
      bold: font("Roboto-Medium.ttf"),
      italics: font("Roboto-Italic.ttf"),
      bolditalics: font("Roboto-MediumItalic.ttf")
    }
  });
  return printer;
}
async function buildPdf(docDefinition) {
  const p = await getPrinter();
  const doc = p.createPdfKitDocument({
    pageSize: "A4",
    pageMargins: [40, 40, 40, 50],
    defaultStyle: { font: "Roboto", fontSize: 9 },
    ...docDefinition
  });
  const chunks = [];
  return await new Promise((resolve, reject) => {
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
function pdfMoney(cents2, locale = "en") {
  return formatEUR(cents2, locale).replace(/ /g, " ");
}
function hBarChartSvg(rows, opts) {
  const width = opts?.width ?? 460;
  const barHeight = opts?.barHeight ?? 16;
  const gap = 10;
  const labelWidth = 130;
  const valueWidth = 80;
  const chartWidth = width - labelWidth - valueWidth;
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  const height = rows.length * (barHeight + gap) + 4;
  const esc2 = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
  rows.forEach((r, i) => {
    const y = i * (barHeight + gap) + 2;
    const w = Math.max(2, Math.round(Math.abs(r.value) / maxAbs * chartWidth));
    const color = r.color ?? (r.value < 0 ? opts?.negativeColor ?? COLORS.red : COLORS.navy);
    svg += `<text x="${labelWidth - 6}" y="${y + barHeight - 4}" font-size="9" font-family="Helvetica" text-anchor="end" fill="#333">${esc2(r.label)}</text>`;
    svg += `<rect x="${labelWidth}" y="${y}" width="${w}" height="${barHeight}" rx="2" fill="${color}"/>`;
    svg += `<text x="${labelWidth + w + 5}" y="${y + barHeight - 4}" font-size="9" font-family="Helvetica" fill="#111">${esc2(r.display)}</text>`;
  });
  return svg + "</svg>";
}
function vBarChartSvg(points, opts) {
  const width = opts?.width ?? 460;
  const height = opts?.height ?? 150;
  const bottom = 26;
  const top = 16;
  const n = Math.max(1, points.length);
  const slot = width / n;
  const barWidth = Math.min(44, slot * 0.6);
  const maxAbs = Math.max(1, ...points.map((p) => Math.abs(p.value)));
  const esc2 = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
  points.forEach((p, i) => {
    const h = Math.max(2, Math.round(Math.abs(p.value) / maxAbs * (height - bottom - top - 14)));
    const x = i * slot + (slot - barWidth) / 2;
    const y = height - bottom - h;
    const color = p.value < 0 ? COLORS.red : opts?.color ?? COLORS.navy;
    svg += `<rect x="${x.toFixed(1)}" y="${y}" width="${barWidth.toFixed(1)}" height="${h}" rx="2" fill="${color}"/>`;
    svg += `<text x="${(x + barWidth / 2).toFixed(1)}" y="${y - 4}" font-size="8.5" font-family="Helvetica" text-anchor="middle" fill="#111">${esc2(p.display)}</text>`;
    svg += `<text x="${(x + barWidth / 2).toFixed(1)}" y="${height - bottom + 12}" font-size="8.5" font-family="Helvetica" text-anchor="middle" fill="#333">${esc2(p.label)}</text>`;
    if (p.subLabel) {
      svg += `<text x="${(x + barWidth / 2).toFixed(1)}" y="${height - bottom + 23}" font-size="8" font-family="Helvetica" text-anchor="middle" fill="${p.subLabel.startsWith("-") || p.subLabel.startsWith("\u2212") ? COLORS.red : COLORS.green}">${esc2(p.subLabel)}</text>`;
    }
  });
  return svg + "</svg>";
}
function pdfHeader(companyName4, title, subtitle) {
  return [
    { text: companyName4, fontSize: 14, bold: true, color: COLORS.navy },
    { text: title, fontSize: 11, bold: true, margin: [0, 6, 0, 0] },
    ...subtitle ? [{ text: subtitle, fontSize: 9, color: "#555", margin: [0, 2, 0, 0] }] : [],
    { canvas: [{ type: "line", x1: 0, y1: 6, x2: 515, y2: 6, lineWidth: 1, lineColor: COLORS.lightGrey }], margin: [0, 0, 0, 10] }
  ];
}
var printer, COLORS, PDF_COLORS;
var init_pdf = __esm({
  "src/services/pdf.ts"() {
    "use strict";
    init_src();
    printer = null;
    COLORS = {
      navy: "#0b2545",
      teal: "#2a9d8f",
      green: "#2e7d32",
      red: "#c62828",
      grey: "#9e9e9e",
      lightGrey: "#eeeeee"
    };
    PDF_COLORS = COLORS;
  }
});

// src/services/email.ts
var email_exports = {};
__export(email_exports, {
  handleEmailOutboxJob: () => handleEmailOutboxJob,
  queueEmail: () => queueEmail,
  smtpConfig: () => smtpConfig
});
import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
async function smtpConfig() {
  const fromSettings = await getSetting("smtp", {});
  const host = fromSettings.host || env.SMTP_HOST;
  if (!host) return null;
  return {
    host,
    port: fromSettings.port ?? env.SMTP_PORT,
    secure: fromSettings.secure ?? env.SMTP_SECURE,
    user: fromSettings.user ?? env.SMTP_USER,
    pass: fromSettings.pass ?? env.SMTP_PASS,
    from: fromSettings.from || env.SMTP_FROM
  };
}
async function queueEmail(params) {
  const row = await prisma.emailOutbox.create({
    data: {
      toAddress: params.to,
      subject: params.subject,
      bodyHtml: params.bodyHtml,
      attachmentId: params.attachmentId ?? null
    }
  });
  void handleEmailOutboxJob().catch(() => {
  });
  return row.id;
}
async function handleEmailOutboxJob() {
  if (flushing) return;
  flushing = true;
  try {
    const config = await smtpConfig();
    if (!config) return;
    const pending = await prisma.emailOutbox.findMany({ where: { status: "PENDING" }, take: 20 });
    if (pending.length === 0) return;
    const transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.user ? { user: config.user, pass: config.pass } : void 0
    });
    for (const mail of pending) {
      try {
        const attachments = [];
        if (mail.attachmentId) {
          const att = await prisma.attachment.findUnique({ where: { id: mail.attachmentId } });
          if (att) {
            const filePath = path.join(path.resolve(env.UPLOAD_DIR), att.path);
            if (fs.existsSync(filePath)) {
              attachments.push({ filename: att.fileName, path: filePath, contentType: att.mimeType });
            }
          }
        }
        await transport.sendMail({
          from: config.from,
          to: mail.toAddress,
          subject: mail.subject,
          html: mail.bodyHtml,
          attachments
        });
        await prisma.emailOutbox.update({
          where: { id: mail.id },
          data: { status: "SENT", sentAt: /* @__PURE__ */ new Date(), error: null }
        });
      } catch (err2) {
        logger.error({ err: err2, mailId: mail.id }, "email send failed");
        await prisma.emailOutbox.update({
          where: { id: mail.id },
          data: { status: "ERROR", error: String(err2.message ?? err2).slice(0, 500) }
        });
      }
    }
  } finally {
    flushing = false;
  }
}
var flushing;
var init_email = __esm({
  "src/services/email.ts"() {
    "use strict";
    init_db();
    init_env();
    init_logger();
    init_settings();
    flushing = false;
  }
});

// src/modules/invoices/pdf.ts
function creditedOf(inv) {
  return inv.creditNotes.reduce((s, cn) => s + cn.totalGrossCents, 0);
}
function qtyText(qty, lang) {
  const s = Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100);
  return lang === "FI" ? s.replace(".", ",") : s;
}
function vatPctText(rateBp, lang) {
  const s = String(bpToPct(rateBp));
  return `${lang === "FI" ? s.replace(".", ",") : s} %`;
}
function vatBreakdown(lines) {
  const map = /* @__PURE__ */ new Map();
  for (const l of lines) {
    const row = map.get(l.vatRateBp) ?? { rateBp: l.vatRateBp, grossCents: 0, vatCents: 0, netCents: 0 };
    row.grossCents += l.lineGrossCents;
    row.vatCents += l.lineVatCents;
    row.netCents += l.lineNetCents;
    map.set(l.vatRateBp, row);
  }
  return [...map.values()].sort((a, b) => b.rateBp - a.rateBp);
}
function sellerBlock(company, lang) {
  const lines = [{ text: company.name, fontSize: 13, bold: true, color: PDF_COLORS.navy }];
  if (company.address) lines.push({ text: company.address, fontSize: 8.5 });
  const cityLine = [company.postalCode, company.city].filter(Boolean).join(" ");
  if (cityLine) lines.push({ text: cityLine, fontSize: 8.5 });
  if (company.country) lines.push({ text: company.country, fontSize: 8.5 });
  if (company.businessId) lines.push({ text: `${t("businessId", lang)}: ${company.businessId}`, fontSize: 8.5, margin: [0, 3, 0, 0] });
  if (company.vatNumber) lines.push({ text: `${t("vatNumber", lang)}: ${company.vatNumber}`, fontSize: 8.5 });
  if (company.phone) lines.push({ text: `${t("phone", lang)}: ${company.phone}`, fontSize: 8.5 });
  if (company.email) lines.push({ text: `${t("email", lang)}: ${company.email}`, fontSize: 8.5 });
  return { stack: lines };
}
function buyerBlock(customer, lang) {
  const lines = [{ text: t("buyer", lang), fontSize: 8, color: "#777" }];
  if (!customer) {
    lines.push({ text: "\u2014", fontSize: 10 });
    return { stack: lines, margin: [0, 14, 0, 0] };
  }
  lines.push({ text: customer.name, fontSize: 11, bold: true });
  if (customer.businessId) lines.push({ text: `${t("businessId", lang)}: ${customer.businessId}`, fontSize: 8.5 });
  if (customer.address) lines.push({ text: customer.address, fontSize: 8.5 });
  const cityLine = [customer.postalCode, customer.city].filter(Boolean).join(" ");
  if (cityLine) lines.push({ text: cityLine, fontSize: 8.5 });
  if (customer.country && customer.country !== "FI") lines.push({ text: customer.country, fontSize: 8.5 });
  return { stack: lines, margin: [0, 14, 0, 0] };
}
function metaTable(rows) {
  return {
    table: {
      widths: ["auto", "*"],
      body: rows.map(([label, value]) => [
        { text: label, fontSize: 8.5, color: "#555" },
        { text: value, fontSize: 8.5, bold: true, alignment: "right" }
      ])
    },
    layout: "noBorders"
  };
}
function footerFn(company, lang) {
  const parts = [
    company.name,
    company.businessId ? `${t("businessId", lang)} ${company.businessId}` : "",
    company.vatNumber ? `${t("vatNumber", lang)} ${company.vatNumber}` : ""
  ].filter(Boolean);
  return (currentPage, pageCount) => ({
    columns: [
      { text: parts.join(" \xB7 "), fontSize: 7, color: "#999" },
      {
        text: `${t("pageOf", lang)} ${currentPage}/${pageCount}`,
        fontSize: 7,
        color: "#999",
        alignment: "right"
      }
    ],
    margin: [40, 10, 40, 0]
  });
}
function linesTable(lines, lang, sign, exclVat) {
  const body = [
    [
      th3(t("description", lang)),
      th3(t("qty", lang), true),
      th3(t(exclVat ? "unitPriceExclVat" : "unitPrice", lang), true),
      th3(t("discount", lang), true),
      th3(t("vatShort", lang), true),
      th3(t("lineTotal", lang), true)
    ],
    ...lines.map((l) => [
      td3(l.description),
      td3(qtyText(l.qty, lang), { right: true }),
      td3(money(l.unitPriceCents, lang), { right: true }),
      td3(l.discountCents > 0 ? money(-l.discountCents, lang) : "", { right: true }),
      td3(vatPctText(l.vatRateBp, lang), { right: true }),
      td3(money(sign * l.lineGrossCents, lang), { right: true })
    ])
  ];
  return {
    table: { headerRows: 1, widths: ["*", 32, 62, 56, 38, 68], body },
    layout: {
      hLineColor: () => "#e5e5e5",
      vLineColor: () => "#fff",
      hLineWidth: () => 0.5,
      vLineWidth: () => 0
    },
    margin: [0, 14, 0, 0]
  };
}
function totalsBlock(args) {
  const { lang, sign } = args;
  const rows = [];
  for (const rate of vatBreakdown(args.lines)) {
    rows.push([
      td3(`${t("net", lang)} (${t("vat", lang)} ${vatPctText(rate.rateBp, lang)})`),
      td3(money(sign * rate.netCents, lang), { right: true })
    ]);
    rows.push([
      td3(`${t("vat", lang)} ${vatPctText(rate.rateBp, lang)}`),
      td3(money(sign * rate.vatCents, lang), { right: true })
    ]);
  }
  if (args.discountCents && args.discountCents > 0) {
    rows.push([
      td3(t("totalDiscount", lang), { color: "#777" }),
      td3(money(args.discountCents, lang), { right: true, color: "#777" })
    ]);
  }
  const totalRowIndex = rows.length;
  rows.push([
    { ...td3(t("totalDue", lang), { bold: true }), fontSize: 10.5 },
    { ...td3(money(sign * args.totalGrossCents, lang), { bold: true, right: true }), fontSize: 10.5 }
  ]);
  const paid = args.paidCents ?? 0;
  const credited = args.creditedCents ?? 0;
  if (credited > 0) {
    rows.push([td3(t("credited", lang)), td3(money(-credited, lang), { right: true })]);
  }
  if (paid > 0) {
    rows.push([td3(t("paid", lang)), td3(money(paid, lang), { right: true })]);
  }
  if ((paid > 0 || credited > 0) && args.showOutstanding) {
    rows.push([
      td3(t("outstanding", lang), { bold: true }),
      td3(money(Math.max(0, args.totalGrossCents - credited - paid), lang), { bold: true, right: true })
    ]);
  }
  return {
    columns: [
      { width: "*", text: "" },
      {
        width: 250,
        table: { widths: ["*", "auto"], body: rows },
        layout: {
          hLineColor: () => "#e5e5e5",
          vLineColor: () => "#fff",
          hLineWidth: (i) => i === totalRowIndex ? 1 : 0.5,
          vLineWidth: () => 0
        }
      }
    ],
    margin: [0, 6, 0, 0]
  };
}
async function buildInvoicePdf(inv, company, texts) {
  const lang = inv.language;
  const open = inv.status === "SENT" || inv.status === "PARTIALLY_PAID";
  const meta = [[t("invoiceNumber", lang), inv.numberFormatted]];
  meta.push([t("invoiceDate", lang), dmy(inv.issueDate)]);
  if (inv.deliveryDate) meta.push([t("deliveryDate", lang), dmy(inv.deliveryDate)]);
  if (inv.periodText) meta.push([t("period", lang), inv.periodText]);
  meta.push([t("dueDate", lang), dmy(inv.dueDate)]);
  meta.push([t("terms", lang), `${inv.termsDays} ${t("daysNet", lang)}`]);
  meta.push([t("reference", lang), formatFinnishReference(inv.referenceNumber)]);
  const docLines = inv.lines.map((l) => ({
    description: l.description,
    qty: Number(l.qty),
    unitPriceCents: l.unitPriceCents,
    discountCents: l.discountCents,
    vatRateBp: l.vatRateBp,
    lineGrossCents: l.lineGrossCents,
    lineVatCents: l.lineVatCents,
    lineNetCents: l.lineNetCents
  }));
  const discountTotal = docLines.reduce((s, l) => s + l.discountCents, 0);
  const paymentRows = [[td3(t("recipient", lang)), td3(company.name, { bold: true })]];
  if (company.iban) paymentRows.push([td3("IBAN"), td3(company.iban, { bold: true })]);
  if (company.bic) paymentRows.push([td3("BIC"), td3(company.bic, { bold: true })]);
  paymentRows.push([td3(t("reference", lang)), td3(formatFinnishReference(inv.referenceNumber), { bold: true })]);
  paymentRows.push([td3(t("dueDate", lang)), td3(dmy(inv.dueDate), { bold: true })]);
  paymentRows.push([
    td3(t("amount", lang)),
    td3(money(open ? Math.max(0, inv.totalGrossCents - creditedOf(inv) - inv.paidCents) : inv.totalGrossCents, lang), {
      bold: true
    })
  ]);
  const statusNote = inv.status === "DRAFT" ? [{ text: t("draftNote", lang), color: PDF_COLORS.red, bold: true, fontSize: 10, alignment: "right", margin: [0, 2, 0, 0] }] : inv.status === "CANCELLED" ? [{ text: t("cancelledNote", lang), color: PDF_COLORS.red, bold: true, fontSize: 10, alignment: "right", margin: [0, 2, 0, 0] }] : [];
  const content = [
    {
      columns: [
        { width: "*", ...sellerBlock(company, lang) },
        {
          width: 230,
          stack: [
            { text: t("invoiceTitle", lang), fontSize: 16, bold: true, alignment: "right", color: PDF_COLORS.navy },
            { text: inv.numberFormatted, fontSize: 12, bold: true, alignment: "right", margin: [0, 2, 0, 8] },
            ...statusNote,
            metaTable(meta)
          ]
        }
      ],
      columnGap: 20
    },
    buyerBlock(inv.customer, lang),
    linesTable(docLines, lang, 1, inv.pricesExclVat),
    totalsBlock({
      lines: docLines,
      totalGrossCents: inv.totalGrossCents,
      lang,
      sign: 1,
      discountCents: discountTotal,
      paidCents: inv.paidCents,
      creditedCents: creditedOf(inv),
      showOutstanding: open
    }),
    {
      table: {
        widths: ["auto", "*"],
        body: [
          [
            { text: t("paymentDetails", lang), bold: true, fontSize: 9, colSpan: 2, fillColor: PDF_COLORS.navy, color: "#fff", margin: [4, 3, 4, 3] },
            {}
          ],
          ...paymentRows.map((r) => r.map((c) => ({ ...c, fillColor: PDF_COLORS.lightGrey, margin: [4, 2, 4, 2] })))
        ]
      },
      layout: { hLineColor: () => "#fff", vLineColor: () => "#fff" },
      margin: [0, 18, 0, 0]
    },
    { text: lang === "FI" ? texts.lateInterestTextFi : texts.lateInterestTextEn, fontSize: 8, color: "#555", margin: [0, 12, 0, 0] },
    ...inv.notes ? [{ text: inv.notes, fontSize: 8.5, italics: true, color: "#555", margin: [0, 6, 0, 0] }] : [],
    { text: lang === "FI" ? texts.footerFi : texts.footerEn, fontSize: 8.5, margin: [0, 10, 0, 0] }
  ];
  const doc = { content, footer: footerFn(company, lang) };
  return buildPdf(doc);
}
async function buildCreditNotePdf(cn, company, texts) {
  const customer = cn.invoice?.customer ?? cn.sale?.customer ?? null;
  const lang = cn.invoice?.language ?? customer?.language ?? "EN";
  const meta = [
    [t("creditNoteNumber", lang), cn.numberFormatted],
    [t("invoiceDate", lang), dmy(cn.issueDate)]
  ];
  if (cn.invoice) {
    meta.push([t("creditedInvoice", lang), `${cn.invoice.numberFormatted} (${dmy(cn.invoice.issueDate)})`]);
    meta.push([t("reference", lang), formatFinnishReference(cn.invoice.referenceNumber)]);
  }
  if (cn.sale) meta.push([t("creditedReceipt", lang), cn.sale.number]);
  const docLines = cn.lines.map((l) => ({
    description: l.description,
    qty: Number(l.qty),
    unitPriceCents: l.unitPriceCents,
    discountCents: 0,
    vatRateBp: l.vatRateBp,
    lineGrossCents: l.lineGrossCents,
    lineVatCents: l.lineVatCents,
    lineNetCents: l.lineNetCents
  }));
  const content = [
    {
      columns: [
        { width: "*", ...sellerBlock(company, lang) },
        {
          width: 240,
          stack: [
            { text: t("creditNoteTitle", lang), fontSize: 16, bold: true, alignment: "right", color: PDF_COLORS.navy },
            { text: cn.numberFormatted, fontSize: 12, bold: true, alignment: "right", margin: [0, 2, 0, 8] },
            metaTable(meta)
          ]
        }
      ],
      columnGap: 20
    },
    buyerBlock(customer, lang),
    { text: `${t("reason", lang)}: ${cn.reason}`, fontSize: 9, italics: true, margin: [0, 10, 0, 0] },
    linesTable(docLines, lang, -1, cn.invoice?.pricesExclVat ?? cn.sale?.pricesExclVat ?? false),
    totalsBlock({ lines: docLines, totalGrossCents: cn.totalGrossCents, lang, sign: -1 }),
    ...cn.restocked ? [{ text: t("restocked", lang), fontSize: 8, color: "#555", margin: [0, 10, 0, 0] }] : [],
    { text: lang === "FI" ? texts.footerFi : texts.footerEn, fontSize: 8.5, margin: [0, 14, 0, 0] }
  ];
  const doc = { content, footer: footerFn(company, lang) };
  return buildPdf(doc);
}
function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function invoiceThermalHtml(inv, company, texts, width) {
  const lang = inv.language;
  const locale = localeOf(lang);
  const paper = width === 58 ? { page: "58mm", body: "48mm" } : { page: "80mm", body: "72mm" };
  const m = (cents2) => esc(formatEUR(cents2, locale));
  const open = inv.status === "SENT" || inv.status === "PARTIALLY_PAID";
  const headerLines = [
    company.address,
    [company.postalCode, company.city].filter(Boolean).join(" "),
    company.phone ? `${t("phone", lang)} ${company.phone}` : "",
    company.email,
    company.businessId ? `${t("businessId", lang)} ${company.businessId}` : "",
    company.vatNumber ? `${t("vatNumber", lang)} ${company.vatNumber}` : ""
  ].filter(Boolean).map((line) => `<div>${esc(line)}</div>`).join("");
  const lineRows = inv.lines.map((l) => {
    const qty = qtyText(Number(l.qty), lang);
    const discount = l.discountCents > 0 ? `<div class="row sub"><span>${esc(t("discount", lang))}</span><span>${m(-l.discountCents)}</span></div>` : "";
    return `<div class="line"><div>${esc(l.description)}</div><div class="row sub"><span>${esc(qty)} \xD7 ${m(l.unitPriceCents)}${inv.pricesExclVat ? ` ${esc(t("exclVatShort", lang))}` : ""} \xB7 ${esc(t("vat", lang))} ${esc(vatPctText(l.vatRateBp, lang))}</span><span>${m(l.lineGrossCents)}</span></div>${discount}</div>`;
  }).join("");
  const vatRows = vatBreakdown(
    inv.lines.map((l) => ({
      vatRateBp: l.vatRateBp,
      lineGrossCents: l.lineGrossCents,
      lineVatCents: l.lineVatCents,
      lineNetCents: l.lineNetCents
    }))
  ).map(
    (r) => `<div class="row"><span>${esc(t("vat", lang))} ${esc(vatPctText(r.rateBp, lang))} (${esc(t("net", lang))} ${m(r.netCents)})</span><span>${m(r.vatCents)}</span></div>`
  ).join("");
  const paidBlock = inv.paidCents > 0 ? `<div class="row"><span>${esc(t("paid", lang))}</span><span>${m(inv.paidCents)}</span></div>` + (open ? `<div class="row b"><span>${esc(t("outstanding", lang))}</span><span>${m(Math.max(0, inv.totalGrossCents - creditedOf(inv) - inv.paidCents))}</span></div>` : "") : "";
  const payRows = [
    company.iban ? `<div class="row"><span>IBAN</span><span>${esc(company.iban)}</span></div>` : "",
    company.bic ? `<div class="row"><span>BIC</span><span>${esc(company.bic)}</span></div>` : "",
    `<div class="row"><span>${esc(t("reference", lang))}</span><span>${esc(formatFinnishReference(inv.referenceNumber))}</span></div>`,
    `<div class="row"><span>${esc(t("dueDate", lang))}</span><span>${esc(dmy(inv.dueDate))}</span></div>`
  ].filter(Boolean).join("");
  const statusNote = inv.status === "DRAFT" ? `<div class="center b">${esc(t("draftNote", lang))}</div>` : inv.status === "CANCELLED" ? `<div class="center b">${esc(t("cancelledNote", lang))}</div>` : "";
  return `<!doctype html>
<html lang="${lang === "FI" ? "fi" : "en"}">
<head>
<meta charset="utf-8">
<title>${esc(t("invoiceTitle", lang))} ${esc(inv.numberFormatted)}</title>
<style>
  @page { size: ${paper.page} auto; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; }
  body { width: ${paper.body}; margin: 0 auto; padding: 4mm 0 8mm; font-family: "Courier New", Courier, monospace; font-size: 10px; line-height: 1.35; }
  .center { text-align: center; }
  .b { font-weight: 700; }
  .title { font-size: 12px; }
  .row { display: flex; justify-content: space-between; gap: 4px; }
  .row span:last-child { text-align: right; white-space: nowrap; }
  .sub { padding-left: 2mm; }
  .line { margin-bottom: 2px; }
  .total { font-size: 12px; }
  hr { border: none; border-top: 1px dashed #000; margin: 4px 0; }
  .small { font-size: 8.5px; }
  @media print { body { width: ${paper.body}; } }
</style>
</head>
<body>
  <div class="center b title">${esc(company.name)}</div>
  <div class="center small">${headerLines}</div>
  <hr>
  <div class="center b title">${esc(t("invoiceTitle", lang))} ${esc(inv.numberFormatted)}</div>
  ${statusNote}
  <div class="row"><span>${esc(t("invoiceDate", lang))}</span><span>${esc(dmy(inv.issueDate))}</span></div>
  ${inv.periodText ? `<div class="row"><span>${esc(t("period", lang))}</span><span>${esc(inv.periodText)}</span></div>` : ""}
  <div class="row b"><span>${esc(t("dueDate", lang))}</span><span>${esc(dmy(inv.dueDate))}</span></div>
  <hr>
  <div>${esc(t("buyer", lang))}: <span class="b">${esc(inv.customer.name)}</span></div>
  ${inv.customer.businessId ? `<div class="small">${esc(t("businessId", lang))} ${esc(inv.customer.businessId)}</div>` : ""}
  <hr>
  ${lineRows}
  <hr>
  ${vatRows}
  <div class="row b total"><span>${esc(t("totalDue", lang))}</span><span>${m(inv.totalGrossCents)}</span></div>
  ${paidBlock}
  <hr>
  <div class="b">${esc(t("paymentDetails", lang))}</div>
  ${payRows}
  <hr>
  <div class="small">${esc(lang === "FI" ? texts.lateInterestTextFi : texts.lateInterestTextEn)}</div>
  <div class="center small" style="margin-top:4px">${esc(lang === "FI" ? texts.footerFi : texts.footerEn)}</div>
</body>
</html>`;
}
var L, t, localeOf, dmy, money, th3, td3;
var init_pdf2 = __esm({
  "src/modules/invoices/pdf.ts"() {
    "use strict";
    init_src();
    init_pdf();
    L = {
      invoiceTitle: { EN: "INVOICE", FI: "LASKU" },
      creditNoteTitle: { EN: "CREDIT NOTE", FI: "HYVITYSLASKU" },
      draftNote: { EN: "DRAFT \u2014 not sent", FI: "LUONNOS \u2014 ei l\xE4hetetty" },
      cancelledNote: { EN: "CANCELLED by credit note", FI: "MIT\xC4T\xD6ITY hyvityslaskulla" },
      seller: { EN: "Seller", FI: "Myyj\xE4" },
      buyer: { EN: "Bill to", FI: "Laskutettava" },
      businessId: { EN: "Business ID (Y-tunnus)", FI: "Y-tunnus" },
      vatNumber: { EN: "VAT number", FI: "ALV-tunnus" },
      phone: { EN: "Phone", FI: "Puhelin" },
      email: { EN: "Email", FI: "S\xE4hk\xF6posti" },
      invoiceNumber: { EN: "Invoice number", FI: "Laskun numero" },
      creditNoteNumber: { EN: "Credit note number", FI: "Hyvityslaskun numero" },
      invoiceDate: { EN: "Invoice date", FI: "P\xE4iv\xE4ys" },
      deliveryDate: { EN: "Delivery date", FI: "Toimitusp\xE4iv\xE4" },
      period: { EN: "Period", FI: "Ajanjakso" },
      dueDate: { EN: "Due date", FI: "Er\xE4p\xE4iv\xE4" },
      terms: { EN: "Payment terms", FI: "Maksuehto" },
      daysNet: { EN: "days net", FI: "pv netto" },
      reference: { EN: "Reference number", FI: "Viitenumero" },
      creditedInvoice: { EN: "Credits invoice", FI: "Hyvitett\xE4v\xE4 lasku" },
      creditedReceipt: { EN: "Credits receipt", FI: "Hyvitett\xE4v\xE4 kuitti" },
      reason: { EN: "Reason", FI: "Syy" },
      description: { EN: "Description", FI: "Kuvaus" },
      qty: { EN: "Qty", FI: "M\xE4\xE4r\xE4" },
      unitPrice: { EN: "Unit price", FI: "\xC0-hinta" },
      unitPriceExclVat: { EN: "Unit price excl. VAT", FI: "\xC0-hinta alv 0 %" },
      exclVatShort: { EN: "excl. VAT", FI: "alv 0 %" },
      discount: { EN: "Discount", FI: "Alennus" },
      vatShort: { EN: "VAT %", FI: "ALV %" },
      vat: { EN: "VAT", FI: "ALV" },
      lineTotal: { EN: "Total", FI: "Yhteens\xE4" },
      net: { EN: "Net", FI: "Veroton" },
      totalDiscount: { EN: "Total discount (included)", FI: "Alennukset yhteens\xE4 (sis\xE4ltyy)" },
      totalDue: { EN: "TOTAL", FI: "YHTEENS\xC4" },
      paid: { EN: "Paid", FI: "Maksettu" },
      outstanding: { EN: "Outstanding", FI: "Avoinna" },
      credited: { EN: "Credited", FI: "Hyvitetty" },
      paymentDetails: { EN: "Payment details", FI: "Maksutiedot" },
      recipient: { EN: "Recipient", FI: "Saaja" },
      amount: { EN: "Amount", FI: "Summa" },
      restocked: { EN: "Returned items taken back to stock", FI: "Palautetut tuotteet otettu takaisin varastoon" },
      pageOf: { EN: "Page", FI: "Sivu" }
    };
    t = (key, lang) => L[key][lang];
    localeOf = (lang) => lang === "FI" ? "fi" : "en";
    dmy = (d) => {
      const iso3 = d.toISOString().slice(0, 10);
      return `${iso3.slice(8, 10)}.${iso3.slice(5, 7)}.${iso3.slice(0, 4)}`;
    };
    money = (cents2, lang) => pdfMoney(cents2, localeOf(lang));
    th3 = (text2, right = false) => ({
      text: text2,
      bold: true,
      fontSize: 8,
      color: "#fff",
      fillColor: PDF_COLORS.navy,
      alignment: right ? "right" : "left"
    });
    td3 = (text2, opts) => ({
      text: text2,
      fontSize: 8.5,
      bold: opts?.bold ?? false,
      alignment: opts?.right ? "right" : "left",
      ...opts?.color ? { color: opts.color } : {}
    });
  }
});

// src/modules/invoices/service.ts
import crypto3 from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";
async function companySetting() {
  const raw = await getSetting("company", {});
  return {
    name: raw.name ?? "E Motion Works Oy",
    businessId: raw.businessId ?? "",
    vatNumber: raw.vatNumber ?? "",
    address: raw.address ?? "",
    postalCode: raw.postalCode ?? "",
    city: raw.city ?? "",
    country: raw.country ?? "Finland",
    phone: raw.phone ?? "",
    email: raw.email ?? "",
    iban: raw.iban ?? "",
    bic: raw.bic ?? ""
  };
}
async function invoiceTexts() {
  const raw = await getSetting("invoice", {});
  return {
    termsDaysDefault: raw.termsDaysDefault ?? 14,
    lateInterestTextEn: raw.lateInterestTextEn ?? "Late payment interest according to the Finnish Interest Act (korkolaki).",
    lateInterestTextFi: raw.lateInterestTextFi ?? "Viiv\xE4styskorko korkolain mukaan.",
    footerEn: raw.footerEn ?? "Thank you for your business!",
    footerFi: raw.footerFi ?? "Kiitos!",
    reminderDays: raw.reminderDays ?? 7
  };
}
function escapeHtml2(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function formatInvoiceNumber(issueDate, number) {
  return `${issueDate.slice(0, 4)}-${String(number).padStart(4, "0")}`;
}
function dominantRateBp(lines) {
  const byRate = /* @__PURE__ */ new Map();
  for (const line of lines) {
    byRate.set(line.vatRateBp, (byRate.get(line.vatRateBp) ?? 0) + Math.abs(line.lineGrossCents));
  }
  let best = 2550;
  let bestSum = -1;
  for (const [rate, sum] of byRate) {
    if (sum > bestSum || sum === bestSum && rate > best) {
      best = rate;
      bestSum = sum;
    }
  }
  return best;
}
async function sparePartsModelId(tx) {
  const model = await tx.businessModel.findUnique({ where: { code: "SPARE_PARTS" } });
  if (!model) throw new AppError(500, "MODEL_MISSING", "Business model SPARE_PARTS is not seeded");
  return model.id;
}
async function creditedCentsOf(tx, invoiceId) {
  const agg = await tx.creditNote.aggregate({
    where: { invoiceId },
    _sum: { totalGrossCents: true }
  });
  return agg._sum.totalGrossCents ?? 0;
}
function outstandingOf(inv) {
  const credited = inv.creditNotes.reduce((s, cn) => s + cn.totalGrossCents, 0);
  return Math.max(0, inv.totalGrossCents - credited - inv.paidCents);
}
async function outstandingSum(where) {
  const [agg, credits] = await Promise.all([
    prisma.invoice.aggregate({ where, _sum: { totalGrossCents: true, paidCents: true } }),
    prisma.creditNote.aggregate({ where: { invoice: { is: where } }, _sum: { totalGrossCents: true } })
  ]);
  return Math.max(
    0,
    (agg._sum.totalGrossCents ?? 0) - (agg._sum.paidCents ?? 0) - (credits._sum.totalGrossCents ?? 0)
  );
}
function isInvoiceOverdue(status, dueDate, today) {
  return (status === "SENT" || status === "PARTIALLY_PAID") && fromDbDate2(dueDate) < today;
}
function serializeInvoice(inv, today) {
  const open = inv.status === "SENT" || inv.status === "PARTIALLY_PAID";
  return {
    id: inv.id,
    number: inv.number,
    numberFormatted: inv.numberFormatted,
    customer: { id: inv.customer.id, name: inv.customer.name, type: inv.customer.type },
    model: inv.model,
    unit: inv.unit,
    rentalId: inv.rentalId,
    language: inv.language,
    pricesExclVat: inv.pricesExclVat,
    issueDate: fromDbDate2(inv.issueDate),
    deliveryDate: isoOrNull3(inv.deliveryDate),
    periodText: inv.periodText,
    dueDate: fromDbDate2(inv.dueDate),
    termsDays: inv.termsDays,
    referenceNumber: inv.referenceNumber,
    referenceNumberFormatted: formatFinnishReference(inv.referenceNumber),
    status: inv.status,
    isOverdue: isInvoiceOverdue(inv.status, inv.dueDate, today),
    totalGrossCents: inv.totalGrossCents,
    totalVatCents: inv.totalVatCents,
    totalNetCents: inv.totalNetCents,
    paidCents: inv.paidCents,
    outstandingCents: open ? outstandingOf(inv) : 0,
    notes: inv.notes,
    sentAt: inv.sentAt ? inv.sentAt.toISOString() : null,
    emailedTo: inv.emailedTo,
    createdAt: inv.createdAt.toISOString()
  };
}
function serializeInvoiceDetail(inv, today) {
  return {
    ...serializeInvoice(inv, today),
    rental: inv.rental ? {
      id: inv.rental.id,
      periodText: inv.rental.periodText,
      startDate: fromDbDate2(inv.rental.startDate),
      endDate: isoOrNull3(inv.rental.endDate),
      entryId: inv.rental.entry?.id ?? null
    } : null,
    lines: inv.lines.map((l) => ({
      id: l.id,
      productId: l.productId,
      product: l.product ? { id: l.product.id, sku: l.product.sku, nameEn: l.product.nameEn, nameFi: l.product.nameFi } : null,
      description: l.description,
      qty: Number(l.qty),
      unitPriceCents: l.unitPriceCents,
      discountCents: l.discountCents,
      discountReason: l.discountReason,
      vatRateBp: l.vatRateBp,
      lineGrossCents: l.lineGrossCents,
      lineVatCents: l.lineVatCents,
      lineNetCents: l.lineNetCents,
      isLabour: l.isLabour,
      sortOrder: l.sortOrder
    })),
    payments: inv.payments.map((p) => ({
      id: p.id,
      date: fromDbDate2(p.date),
      amountCents: p.amountCents,
      method: p.method,
      receivedBy: p.receivedBy,
      reference: p.reference,
      note: p.note,
      status: p.status,
      createdAt: p.createdAt.toISOString()
    })),
    creditNotes: inv.creditNotes.map((cn) => ({
      id: cn.id,
      number: cn.number,
      numberFormatted: cn.numberFormatted,
      issueDate: fromDbDate2(cn.issueDate),
      reason: cn.reason,
      totalGrossCents: cn.totalGrossCents,
      totalVatCents: cn.totalVatCents,
      totalNetCents: cn.totalNetCents,
      restocked: cn.restocked,
      createdAt: cn.createdAt.toISOString()
    })),
    entry: inv.entry ? {
      id: inv.entry.id,
      entryDate: fromDbDate2(inv.entry.entryDate),
      description: inv.entry.description,
      grossCents: inv.entry.grossCents,
      discountCents: inv.entry.discountCents,
      vatInvoice: inv.entry.vatInvoice,
      vatRateBp: inv.entry.vatRateBp,
      vatCents: inv.entry.vatCents,
      netCents: inv.entry.netCents,
      paymentStatus: inv.entry.paymentStatus,
      paymentMethod: inv.entry.paymentMethod,
      receivedBy: inv.entry.receivedBy,
      status: inv.entry.status,
      voidReason: inv.entry.voidReason
    } : null,
    attachments: inv.attachments.map((a) => ({
      id: a.id,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      createdAt: a.createdAt.toISOString()
    }))
  };
}
async function loadInvoiceDetail(id) {
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: invoiceDetailInclude });
  if (!invoice) throw notFound("Invoice");
  return invoice;
}
async function computeLines(inputs, issueDate, language, exclVat) {
  const defaultRate = await vatRateOn(issueDate);
  const productIds = [
    ...new Set(inputs.flatMap((l) => l.productId != null ? [l.productId] : []))
  ];
  const products = productIds.length ? await prisma.product.findMany({ where: { id: { in: productIds } } }) : [];
  const productById = new Map(products.map((p) => [p.id, p]));
  const lines = [];
  let totalGross = 0;
  let totalVat = 0;
  let totalNet = 0;
  let totalDiscount = 0;
  inputs.forEach((input, i) => {
    let description = input.description ?? null;
    let unitPrice = input.unitPriceCents ?? null;
    let rate = input.vatRateBp ?? null;
    let productId = null;
    if (input.productId != null) {
      const product = productById.get(input.productId);
      if (!product) {
        throw badRequest("BAD_PRODUCT", `Line ${i + 1}: product ${input.productId} not found`);
      }
      productId = product.id;
      description = description ?? (language === "FI" ? product.nameFi ?? product.nameEn : product.nameEn);
      unitPrice = unitPrice ?? (exclVat ? product.priceCents : addVatToNet(product.priceCents, product.vatRateBp).grossCents);
      rate = rate ?? product.vatRateBp;
    }
    if (!description) throw badRequest("LINE_DESCRIPTION_REQUIRED", `Line ${i + 1}: description missing`);
    if (unitPrice == null) throw badRequest("LINE_PRICE_REQUIRED", `Line ${i + 1}: unit price missing`);
    const rateBp = rate ?? defaultRate;
    const base = round(input.qty * unitPrice);
    if (input.discountCents > base) {
      throw badRequest(
        "DISCOUNT_EXCEEDS_AMOUNT",
        `Line ${i + 1}: discount is larger than the line amount`
      );
    }
    const amount = base - input.discountCents;
    const vat = exclVat ? addVatToNet(amount, rateBp) : splitGross(amount, rateBp);
    const gross = vat.grossCents;
    lines.push({
      productId,
      description,
      qty: input.qty,
      unitPriceCents: unitPrice,
      discountCents: input.discountCents,
      discountReason: input.discountReason ?? null,
      vatRateBp: rateBp,
      lineGrossCents: gross,
      lineVatCents: vat.vatCents,
      lineNetCents: vat.netCents,
      isLabour: input.isLabour,
      sortOrder: i
    });
    totalGross += gross;
    totalVat += vat.vatCents;
    totalNet += vat.netCents;
    totalDiscount += input.discountCents;
  });
  return {
    lines,
    totals: {
      totalGrossCents: totalGross,
      totalVatCents: totalVat,
      totalNetCents: totalNet,
      discountCents: totalDiscount
    }
  };
}
async function assertRefsExist(body) {
  if (body.modelId != null) {
    const model = await prisma.businessModel.findUnique({ where: { id: body.modelId } });
    if (!model) throw notFound("Business model");
  }
  if (body.unitId != null) {
    const unit = await prisma.unit.findUnique({ where: { id: body.unitId } });
    if (!unit) throw notFound("Unit");
  }
}
async function loadRentalForInvoice(rentalId) {
  const rental = await prisma.rental.findUnique({ where: { id: rentalId } });
  if (!rental) throw notFound("Rental");
  if (rental.status === "VOID") throw conflict("RENTAL_VOID", "Cannot invoice a voided rental");
  return rental;
}
async function createInvoice(body) {
  const customer = await prisma.customer.findUnique({ where: { id: body.customerId } });
  if (!customer) throw notFound("Customer");
  await assertRefsExist(body);
  const rental = body.rentalId != null ? await loadRentalForInvoice(body.rentalId) : null;
  const language = body.language ?? customer.language;
  const texts = await invoiceTexts();
  const termsDays = body.termsDays ?? texts.termsDaysDefault;
  const dueDate = body.dueDate ?? addDays(body.issueDate, termsDays);
  if (dueDate < body.issueDate) {
    throw badRequest("BAD_DUE_DATE", "Due date is before the issue date");
  }
  const { lines, totals } = await computeLines(body.lines, body.issueDate, language, true);
  const id = await prisma.$transaction(async (tx) => {
    const number = await nextNumber(tx, "INVOICE");
    const invoice = await tx.invoice.create({
      data: {
        number,
        numberFormatted: formatInvoiceNumber(body.issueDate, number),
        customerId: body.customerId,
        modelId: body.modelId ?? null,
        unitId: body.unitId ?? rental?.unitId ?? null,
        rentalId: body.rentalId ?? null,
        language,
        issueDate: toDbDate5(body.issueDate),
        deliveryDate: body.deliveryDate ? toDbDate5(body.deliveryDate) : null,
        periodText: body.periodText ?? rental?.periodText ?? null,
        dueDate: toDbDate5(dueDate),
        termsDays,
        // reference base = year + zero-padded sequence (e.g. 20260001): always >= 3 digits
        // as the 7-3-1 standard requires, and unique across years
        referenceNumber: makeFinnishReference(
          `${body.issueDate.slice(0, 4)}${String(number).padStart(4, "0")}`
        ),
        status: "DRAFT",
        pricesExclVat: true,
        totalGrossCents: totals.totalGrossCents,
        totalVatCents: totals.totalVatCents,
        totalNetCents: totals.totalNetCents,
        notes: body.notes ?? null,
        createdById: currentUserId() ?? null,
        lines: { create: lines }
      }
    });
    return invoice.id;
  });
  const created = await prisma.invoice.findUnique({ where: { id }, include: { lines: true } });
  await audit("CREATE", "invoices", id, void 0, created);
  return id;
}
async function updateInvoice(id, body) {
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { lines: true, customer: true }
  });
  if (!invoice) throw notFound("Invoice");
  if (invoice.status !== "DRAFT") {
    throw conflict("NOT_DRAFT", "Only draft invoices can be edited \u2014 issue a credit note instead");
  }
  let customer = invoice.customer;
  if (body.customerId != null && body.customerId !== invoice.customerId) {
    const found = await prisma.customer.findUnique({ where: { id: body.customerId } });
    if (!found) throw notFound("Customer");
    customer = found;
  }
  await assertRefsExist(body);
  const rental = body.rentalId != null && body.rentalId !== invoice.rentalId ? await loadRentalForInvoice(body.rentalId) : null;
  const issueDate = body.issueDate ?? fromDbDate2(invoice.issueDate);
  const termsDays = body.termsDays ?? invoice.termsDays;
  const dueDate = body.dueDate ?? (body.issueDate !== void 0 || body.termsDays !== void 0 ? addDays(issueDate, termsDays) : fromDbDate2(invoice.dueDate));
  if (dueDate < issueDate) throw badRequest("BAD_DUE_DATE", "Due date is before the issue date");
  const language = body.language ?? invoice.language;
  const recomputed = body.lines ? await computeLines(body.lines, issueDate, language, invoice.pricesExclVat) : null;
  await prisma.$transaction(async (tx) => {
    if (recomputed) {
      await tx.invoiceLine.deleteMany({ where: { invoiceId: id } });
      await tx.invoiceLine.createMany({
        data: recomputed.lines.map((l) => ({ ...l, invoiceId: id }))
      });
    }
    await tx.invoice.update({
      where: { id },
      data: {
        // the sequential number never changes; the year prefix follows the issue date
        numberFormatted: formatInvoiceNumber(issueDate, invoice.number),
        customerId: body.customerId ?? void 0,
        modelId: body.modelId === void 0 ? void 0 : body.modelId,
        unitId: body.unitId === void 0 ? rental ? rental.unitId : void 0 : body.unitId,
        rentalId: body.rentalId === void 0 ? void 0 : body.rentalId,
        language,
        issueDate: toDbDate5(issueDate),
        deliveryDate: body.deliveryDate === void 0 ? void 0 : body.deliveryDate ? toDbDate5(body.deliveryDate) : null,
        periodText: body.periodText === void 0 ? void 0 : body.periodText,
        dueDate: toDbDate5(dueDate),
        termsDays,
        notes: body.notes === void 0 ? void 0 : body.notes,
        ...recomputed ? {
          totalGrossCents: recomputed.totals.totalGrossCents,
          totalVatCents: recomputed.totals.totalVatCents,
          totalNetCents: recomputed.totals.totalNetCents
        } : {}
      }
    });
  });
  const after = await prisma.invoice.findUnique({ where: { id }, include: { lines: true } });
  await audit("UPDATE", "invoices", id, invoice, after);
}
function invoiceSubject(language, numberFormatted, companyName4) {
  return `${language === "FI" ? "Lasku" : "Invoice"} ${numberFormatted} \u2014 ${companyName4}`;
}
function reminderTag(numberFormatted) {
  return `[Reminder ${numberFormatted}]`;
}
function invoiceEmailHtml(inv, company, texts, kind) {
  const fi = inv.language === "FI";
  const locale = fi ? "fi" : "en";
  const dmy2 = (d) => {
    const iso3 = fromDbDate2(d);
    return `${iso3.slice(8, 10)}.${iso3.slice(5, 7)}.${iso3.slice(0, 4)}`;
  };
  const outstanding = outstandingOf(inv);
  const intro = kind === "invoice" ? fi ? `Ohessa lasku ${inv.numberFormatted}.` : `Please find attached invoice ${inv.numberFormatted}.` : fi ? `Maksumuistutus: lasku ${inv.numberFormatted} on avoinna.` : `Payment reminder: invoice ${inv.numberFormatted} is still open.`;
  const row = (label, value) => `<tr><td style="padding:2px 12px 2px 0;color:#555">${label}</td><td style="padding:2px 0"><strong>${value}</strong></td></tr>`;
  const rows = [
    row(fi ? "Laskun numero" : "Invoice number", escapeHtml2(inv.numberFormatted)),
    row(fi ? "P\xE4iv\xE4ys" : "Invoice date", dmy2(inv.issueDate)),
    row(fi ? "Er\xE4p\xE4iv\xE4" : "Due date", dmy2(inv.dueDate)),
    row(fi ? "Viitenumero" : "Reference number", formatFinnishReference(inv.referenceNumber)),
    row(fi ? "Summa" : "Amount", formatEUR(inv.totalGrossCents, locale)),
    ...kind === "reminder" ? [row(fi ? "Avoinna" : "Outstanding", formatEUR(outstanding, locale))] : [],
    ...company.iban ? [row("IBAN", escapeHtml2(company.iban))] : [],
    ...company.bic ? [row("BIC", escapeHtml2(company.bic))] : []
  ].join("");
  const footer = fi ? texts.footerFi : texts.footerEn;
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222"><p>${fi ? "Hei" : "Hello"} ${escapeHtml2(inv.customer.name)},</p><p>${escapeHtml2(intro)}</p><table style="border-collapse:collapse">${rows}</table><p>${escapeHtml2(fi ? texts.lateInterestTextFi : texts.lateInterestTextEn)}</p><p>${escapeHtml2(footer)}</p><p style="color:#555">${escapeHtml2(company.name)}${company.phone ? ` \xB7 ${escapeHtml2(company.phone)}` : ""}${company.email ? ` \xB7 ${escapeHtml2(company.email)}` : ""}</p></div>`;
}
async function storeInvoicePdfAttachment(buffer, fileName, invoiceId) {
  const uploadDir2 = path2.resolve(env.UPLOAD_DIR);
  fs2.mkdirSync(uploadDir2, { recursive: true });
  const diskName = `${crypto3.randomUUID()}.pdf`;
  fs2.writeFileSync(path2.join(uploadDir2, diskName), buffer);
  const attachment = await prisma.attachment.create({
    data: {
      fileName,
      mimeType: "application/pdf",
      sizeBytes: buffer.length,
      path: diskName,
      sha256: crypto3.createHash("sha256").update(buffer).digest("hex"),
      uploadedById: currentUserId() ?? null,
      invoiceId
    }
  });
  return { id: attachment.id };
}
function invoicePdfFileName(language, numberFormatted) {
  return `${language === "FI" ? "Lasku" : "Invoice"}-${numberFormatted}.pdf`;
}
async function sendInvoice(id, emailOverride) {
  const invoice = await loadInvoiceDetail(id);
  if (invoice.status === "CANCELLED") {
    throw conflict("INVOICE_CANCELLED", "A cancelled invoice cannot be sent");
  }
  if (invoice.status !== "DRAFT" || invoice.entry) {
    throw conflict("ALREADY_SENT", "The invoice was already sent");
  }
  if (invoice.lines.length === 0) throw badRequest("NO_LINES", "The invoice has no lines");
  const rate = dominantRateBp(invoice.lines);
  const discountTotal = invoice.lines.reduce((sum, l) => sum + l.discountCents, 0);
  const to = emailOverride ?? invoice.customer.email ?? null;
  const [company, texts] = await Promise.all([companySetting(), invoiceTexts()]);
  const pdf = await buildInvoicePdf(invoice, company, texts);
  await prisma.$transaction(async (tx) => {
    const rentalEntry = invoice.rental?.entry ?? null;
    if (rentalEntry && rentalEntry.status === "ACTIVE") {
      if (rentalEntry.invoiceId != null) {
        throw conflict("RENTAL_ALREADY_INVOICED", "The rental is already linked to another invoice");
      }
      if (rentalEntry.paymentStatus === "PAID") {
        throw conflict("RENTAL_ALREADY_PAID", "The rental income is already received \u2014 nothing to invoice");
      }
      await tx.entry.update({
        where: { id: rentalEntry.id },
        data: {
          paymentStatus: "INVOICED",
          invoiceId: id,
          customerId: invoice.customerId,
          segment: invoice.customer.type,
          grossCents: invoice.totalGrossCents,
          discountCents: discountTotal,
          vatInvoice: true,
          vatRateBp: rate,
          vatCents: invoice.totalVatCents,
          netCents: invoice.totalNetCents
        }
      });
      await tx.discountRecord.deleteMany({ where: { entryId: rentalEntry.id } });
      if (discountTotal > 0) {
        await tx.discountRecord.create({
          data: {
            date: rentalEntry.entryDate,
            amountCents: discountTotal,
            reason: null,
            modelId: rentalEntry.modelId,
            entryId: rentalEntry.id,
            invoiceId: id
          }
        });
      }
    } else {
      const modelId = invoice.modelId ?? await sparePartsModelId(tx);
      const created = await createEntry(tx, {
        entryDate: fromDbDate2(invoice.issueDate),
        modelId,
        unitId: invoice.unitId,
        customerId: invoice.customerId,
        description: `Invoice ${invoice.numberFormatted}`,
        grossBeforeDiscountCents: invoice.totalGrossCents + discountTotal,
        discountCents: discountTotal,
        vatInvoice: true,
        // an invoice is ALWAYS a VAT invoice
        vatRateBp: rate,
        paymentStatus: "INVOICED",
        source: "WEB",
        invoiceId: id,
        // restore the rental↔entry invariant only when no entry row (even a VOID one) holds the slot
        rentalId: invoice.rentalId != null && !rentalEntry ? invoice.rentalId : null
      });
      if (created.vatCents !== invoice.totalVatCents) {
        await tx.entry.update({
          where: { id: created.id },
          data: { vatCents: invoice.totalVatCents, netCents: invoice.totalNetCents }
        });
      }
    }
    await tx.invoice.update({
      where: { id },
      data: { status: "SENT", sentAt: /* @__PURE__ */ new Date(), emailedTo: to }
    });
  });
  let emailQueued = false;
  try {
    const attachment = await storeInvoicePdfAttachment(
      pdf,
      invoicePdfFileName(invoice.language, invoice.numberFormatted),
      id
    );
    if (to) {
      await queueEmail({
        to,
        subject: invoiceSubject(invoice.language, invoice.numberFormatted, company.name),
        bodyHtml: invoiceEmailHtml(invoice, company, texts, "invoice"),
        attachmentId: attachment.id
      });
      emailQueued = true;
    }
  } catch (err2) {
    logger.error({ err: err2, invoiceId: id }, "invoice send: storing PDF / queueing email failed");
  }
  await audit("SEND", "invoices", id, { status: "DRAFT" }, { status: "SENT", emailedTo: to, emailQueued });
  return { emailQueued };
}
async function addInvoicePayment(id, body) {
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { entry: true } });
  if (!invoice) throw notFound("Invoice");
  if (invoice.status === "DRAFT") {
    throw conflict("NOT_SENT", "Send the invoice before recording payments");
  }
  if (invoice.status === "CANCELLED") {
    throw conflict("INVOICE_CANCELLED", "A cancelled invoice cannot receive payments");
  }
  if (invoice.status === "PAID") {
    throw conflict("ALREADY_PAID", "The invoice is already fully paid");
  }
  const holder = await prisma.moneyHolder.findUnique({ where: { id: body.receivedById } });
  if (!holder) throw badRequest("BAD_HOLDER", '"Amount received by" holder not found');
  if (body.methodId != null) {
    const method = await prisma.paymentMethod.findUnique({ where: { id: body.methodId } });
    if (!method) throw badRequest("BAD_METHOD", "Payment method not found");
  }
  let paidCents = 0;
  let fullyPaid = false;
  const paymentId = await prisma.$transaction(async (tx) => {
    const fresh = await tx.invoice.findUniqueOrThrow({ where: { id } });
    const creditedCents = await creditedCentsOf(tx, id);
    const remaining = fresh.totalGrossCents - creditedCents - fresh.paidCents;
    if (body.amountCents > remaining) {
      throw badRequest(
        "OVERPAYMENT",
        `The payment is more than the ${(remaining / 100).toFixed(2)} \u20AC still open on this invoice`,
        { remainingCents: remaining }
      );
    }
    paidCents = fresh.paidCents + body.amountCents;
    fullyPaid = paidCents >= fresh.totalGrossCents - creditedCents;
    const payment = await tx.payment.create({
      data: {
        date: toDbDate5(body.date),
        amountCents: body.amountCents,
        methodId: body.methodId ?? null,
        receivedById: body.receivedById,
        invoiceId: id,
        entryId: invoice.entry?.id ?? null,
        reference: body.reference ?? null,
        createdById: currentUserId() ?? null
      }
    });
    await tx.invoice.update({
      where: { id },
      data: { paidCents: { increment: body.amountCents }, status: fullyPaid ? "PAID" : "PARTIALLY_PAID" }
    });
    if (invoice.entry && invoice.entry.status === "ACTIVE") {
      await tx.entry.update({
        where: { id: invoice.entry.id },
        data: fullyPaid ? { paymentStatus: "PAID", receivedById: body.receivedById } : { paymentStatus: "INVOICED" }
      });
    }
    return payment.id;
  });
  await audit("CREATE", "payments", paymentId, void 0, { invoiceId: id, ...body });
  await audit(
    "UPDATE",
    "invoices",
    id,
    { paidCents: invoice.paidCents, status: invoice.status },
    { paidCents, status: fullyPaid ? "PAID" : "PARTIALLY_PAID" }
  );
}
async function queueInvoiceReminder(id, emailOverride) {
  const invoice = await loadInvoiceDetail(id);
  if (invoice.status !== "SENT" && invoice.status !== "PARTIALLY_PAID") {
    throw conflict("NOT_OPEN", "Only sent, unpaid invoices can be reminded");
  }
  const to = emailOverride ?? invoice.customer.email ?? invoice.emailedTo;
  if (!to) {
    throw badRequest("NO_EMAIL", "The customer has no email address \u2014 pass { email } or add one");
  }
  const [company, texts] = await Promise.all([companySetting(), invoiceTexts()]);
  let attachment = await prisma.attachment.findFirst({
    where: { invoiceId: id, mimeType: "application/pdf" },
    orderBy: { id: "desc" },
    select: { id: true }
  });
  if (!attachment) {
    const pdf = await buildInvoicePdf(invoice, company, texts);
    attachment = await storeInvoicePdfAttachment(
      pdf,
      invoicePdfFileName(invoice.language, invoice.numberFormatted),
      id
    );
  }
  const subject = `${reminderTag(invoice.numberFormatted)} ${invoiceSubject(invoice.language, invoice.numberFormatted, company.name)}`;
  await queueEmail({
    to,
    subject,
    bodyHtml: invoiceEmailHtml(invoice, company, texts, "reminder"),
    attachmentId: attachment.id
  });
  await audit("SEND", "invoices", id, void 0, { reminder: true, to, subject });
  return { to };
}
var toDbDate5, fromDbDate2, isoOrNull3, invoiceListInclude, invoiceDetailInclude, round;
var init_service2 = __esm({
  "src/modules/invoices/service.ts"() {
    "use strict";
    init_src();
    init_db();
    init_env();
    init_errors();
    init_context();
    init_logger();
    init_audit();
    init_email();
    init_entries();
    init_settings();
    init_pdf2();
    toDbDate5 = (d) => /* @__PURE__ */ new Date(`${d}T00:00:00Z`);
    fromDbDate2 = (d) => d.toISOString().slice(0, 10);
    isoOrNull3 = (d) => d ? fromDbDate2(d) : null;
    invoiceListInclude = {
      customer: { select: { id: true, name: true, type: true } },
      model: { select: { id: true, code: true, nameEn: true, nameFi: true } },
      unit: { select: { id: true, code: true, brand: true } },
      creditNotes: { select: { totalGrossCents: true } }
    };
    invoiceDetailInclude = {
      customer: true,
      model: { select: { id: true, code: true, nameEn: true, nameFi: true } },
      unit: { select: { id: true, code: true, brand: true } },
      rental: { include: { entry: true } },
      lines: {
        include: {
          product: { select: { id: true, sku: true, nameEn: true, nameFi: true, trackStock: true } }
        },
        orderBy: { sortOrder: "asc" }
      },
      payments: {
        include: {
          method: { select: { id: true, name: true } },
          receivedBy: { select: { id: true, name: true } }
        },
        orderBy: { id: "asc" }
      },
      creditNotes: { orderBy: { id: "asc" } },
      entry: {
        include: {
          receivedBy: { select: { id: true, name: true } },
          paymentMethod: { select: { id: true, name: true } }
        }
      },
      attachments: {
        select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true }
      }
    };
    round = (v) => v < 0 ? -Math.round(Math.abs(v)) : Math.round(v);
  }
});

// src/modules/whatsapp/jobs.ts
var jobs_exports = {};
__export(jobs_exports, {
  handleWhatsAppDailySummary: () => handleWhatsAppDailySummary,
  handleWhatsAppReplyJob: () => handleWhatsAppReplyJob,
  sendWhatsAppText: () => sendWhatsAppText
});
async function sendWhatsAppText(to, body) {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    logger.info({ to, body }, "whatsapp send skipped \u2014 no access token configured (dev mode)");
    return false;
  }
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: to.replace(/^\+/, ""),
      text: { body }
    })
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`WhatsApp send to ${to} failed (${response.status}): ${detail.slice(0, 500)}`);
  }
  return true;
}
async function handleWhatsAppReplyJob(data) {
  const message = await prisma.whatsAppMessage.findUnique({ where: { id: data.messageId } });
  if (!message) {
    logger.warn({ messageId: data.messageId }, "whatsapp reply job: message not found");
    return;
  }
  if (!message.replyText || message.repliedAt) return;
  const sent = await sendWhatsAppText(message.senderPhone, message.replyText);
  await prisma.whatsAppMessage.update({
    where: { id: message.id },
    data: { repliedAt: /* @__PURE__ */ new Date() }
  });
  if (sent) {
    await audit("SEND", "whatsapp_messages", message.id, void 0, {
      to: message.senderPhone,
      replyText: message.replyText
    });
  }
}
async function handleWhatsAppDailySummary() {
  const enabled = (await getSetting("whatsapp", {})).dailySummary === true;
  if (!enabled) return;
  const numbers = await getAllowedNumbers();
  if (numbers.length === 0) return;
  const today = todayInHelsinki();
  const entries = await prisma.entry.findMany({
    where: { entryDate: /* @__PURE__ */ new Date(`${today}T00:00:00Z`), status: "ACTIVE" },
    include: { model: { select: { nameEn: true } } }
  });
  let totalCents = 0;
  const byModel = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    totalCents += entry.grossCents;
    const agg = byModel.get(entry.model.nameEn) ?? { count: 0, grossCents: 0 };
    agg.count += 1;
    agg.grossCents += entry.grossCents;
    byModel.set(entry.model.nameEn, agg);
  }
  const lines = [`E Motion Works \u2014 daily summary ${today}`];
  if (entries.length === 0) {
    lines.push("No entries today.");
  } else {
    lines.push(`${entries.length} entries, EUR ${fmtEur(totalCents)} total.`);
    for (const [name, agg] of byModel) {
      lines.push(`${name}: ${agg.count} \xD7 EUR ${fmtEur(agg.grossCents)}`);
    }
  }
  const body = lines.join("\n");
  let delivered = 0;
  for (const to of numbers) {
    try {
      if (await sendWhatsAppText(to, body)) delivered += 1;
    } catch (err2) {
      logger.error({ err: err2, to }, "whatsapp daily summary send failed");
    }
  }
  if (delivered > 0) {
    await audit("SEND", "whatsapp_messages", null, void 0, {
      kind: "daily-summary",
      date: today,
      recipients: delivered
    });
  }
}
var GRAPH_VERSION;
var init_jobs = __esm({
  "src/modules/whatsapp/jobs.ts"() {
    "use strict";
    init_src();
    init_db();
    init_env();
    init_logger();
    init_audit();
    init_settings();
    init_service4();
    GRAPH_VERSION = "v21.0";
  }
});

// src/modules/sheets/tabs.ts
async function buildEntriesTab() {
  const where = { status: "ACTIVE" };
  const [entries, totalRows] = await Promise.all([
    prisma.entry.findMany({
      where,
      orderBy: [{ entryDate: "desc" }, { id: "desc" }],
      take: MAX_ROWS_PER_TAB,
      select: {
        entryDate: true,
        description: true,
        grossCents: true,
        discountCents: true,
        vatCents: true,
        netCents: true,
        vatInvoice: true,
        paymentStatus: true,
        source: true,
        customerName: true,
        model: { select: { nameEn: true } },
        unit: { select: { code: true } },
        customer: { select: { name: true } },
        paymentMethod: { select: { name: true } },
        receivedBy: { select: { name: true } }
      }
    }),
    prisma.entry.count({ where })
  ]);
  return {
    title: "Entries",
    header: [
      "Date",
      "Model",
      "Unit",
      "Customer",
      "Description",
      "Gross \u20AC",
      "Discount \u20AC",
      "VAT \u20AC",
      "Net \u20AC",
      "VAT invoice",
      "Status",
      "Method",
      "Received by",
      "Source"
    ],
    rows: entries.map((e) => [
      isoOrBlank(e.entryDate),
      e.model.nameEn,
      text(e.unit?.code),
      e.customer?.name ?? text(e.customerName),
      text(e.description),
      eur(e.grossCents),
      eur(e.discountCents),
      eur(e.vatCents),
      eur(e.netCents),
      yesNo3(e.vatInvoice),
      e.paymentStatus,
      text(e.paymentMethod?.name),
      text(e.receivedBy?.name),
      e.source
    ]),
    totalRows
  };
}
async function buildExpensesTab() {
  const where = { status: "ACTIVE" };
  const [expenses, totalRows] = await Promise.all([
    prisma.expense.findMany({
      where,
      orderBy: [{ expenseDate: { sort: "desc", nulls: "last" } }, { id: "desc" }],
      take: MAX_ROWS_PER_TAB,
      select: {
        expenseDate: true,
        vendor: true,
        description: true,
        grossCents: true,
        reclaimableVatCents: true,
        hasValidReceipt: true,
        category: { select: { nameEn: true } },
        paidBy: { select: { name: true } }
      }
    }),
    prisma.expense.count({ where })
  ]);
  return {
    title: "Expenses",
    header: [
      "Date",
      "Category",
      "Vendor",
      "Description",
      "Gross \u20AC",
      "Reclaimable VAT \u20AC",
      "Paid by",
      "Receipt"
    ],
    rows: expenses.map((x) => [
      isoOrBlank(x.expenseDate),
      x.category.nameEn,
      text(x.vendor),
      x.description,
      eurOrBlank(x.grossCents),
      eur(x.reclaimableVatCents),
      text(x.paidBy?.name),
      yesNo3(x.hasValidReceipt)
    ]),
    totalRows
  };
}
async function buildRentalsTab() {
  const where = { status: "ACTIVE" };
  const [rentals, totalRows] = await Promise.all([
    prisma.rental.findMany({
      where,
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      take: MAX_ROWS_PER_TAB,
      select: {
        handOverDate: true,
        startDate: true,
        endDate: true,
        periodText: true,
        amountCents: true,
        depositCents: true,
        recurring: true,
        agreementSigned: true,
        notes: true,
        customerName: true,
        unit: { select: { code: true } },
        customer: { select: { name: true } },
        entry: {
          select: {
            paymentStatus: true,
            vatInvoice: true,
            receivedBy: { select: { name: true } }
          }
        }
      }
    }),
    prisma.rental.count({ where })
  ]);
  return {
    title: "Rentals",
    header: [
      "Handed over",
      "Start date",
      "End date",
      "Period",
      "Unit",
      "Customer",
      "Amount \u20AC",
      "Deposit \u20AC",
      "Payment status",
      "Received by",
      "VAT invoice",
      "Recurring",
      "Agreement signed",
      "Notes"
    ],
    rows: rentals.map((r) => [
      isoOrBlank(r.handOverDate),
      isoOrBlank(r.startDate),
      isoOrBlank(r.endDate),
      text(r.periodText),
      r.unit.code,
      r.customer?.name ?? text(r.customerName),
      eur(r.amountCents),
      eur(r.depositCents),
      r.entry?.paymentStatus ?? "",
      text(r.entry?.receivedBy?.name),
      r.entry ? yesNo3(r.entry.vatInvoice) : "",
      yesNo3(r.recurring),
      yesNo3(r.agreementSigned),
      text(r.notes)
    ]),
    totalRows
  };
}
async function buildUnitsTab() {
  const where = { active: true };
  const [units, totalRows, unitSettings] = await Promise.all([
    prisma.unit.findMany({
      where,
      orderBy: { code: "asc" },
      take: MAX_ROWS_PER_TAB,
      select: {
        id: true,
        code: true,
        brand: true,
        category: true,
        status: true,
        purchaseCents: true
      }
    }),
    prisma.unit.count({ where }),
    getSetting("units", {
      subtractRepairPartsFromPayback: false
    })
  ]);
  const subtractParts = unitSettings.subtractRepairPartsFromPayback === true;
  const earnedByUnit = /* @__PURE__ */ new Map();
  const partsByUnit = /* @__PURE__ */ new Map();
  const ids = units.map((u) => u.id);
  if (ids.length > 0) {
    const earned = await prisma.entry.groupBy({
      by: ["unitId"],
      where: {
        unitId: { in: ids },
        status: "ACTIVE",
        model: { isNot: { code: "UNIT_SALES" } }
      },
      _sum: { netCents: true }
    });
    for (const row of earned) {
      if (row.unitId !== null) earnedByUnit.set(row.unitId, row._sum.netCents ?? 0);
    }
    if (subtractParts) {
      const movements = await prisma.stockMovement.findMany({
        where: { unitId: { in: ids }, type: "REPAIR_USE" },
        select: {
          unitId: true,
          qty: true,
          unitCostCents: true,
          product: { select: { costCents: true } }
        }
      });
      for (const m of movements) {
        if (m.unitId === null) continue;
        const costPerPiece = m.unitCostCents ?? m.product.costCents ?? 0;
        partsByUnit.set(
          m.unitId,
          (partsByUnit.get(m.unitId) ?? 0) + Math.abs(m.qty) * costPerPiece
        );
      }
    }
  }
  return {
    title: "Units",
    header: ["Code", "Brand", "Category", "Status", "Cost \u20AC", "Earned \u20AC", "Payback %"],
    rows: units.map((u) => {
      const earnedCents = earnedByUnit.get(u.id) ?? 0;
      const paybackBase = earnedCents - (subtractParts ? partsByUnit.get(u.id) ?? 0 : 0);
      const pct = paybackPct(paybackBase, u.purchaseCents);
      return [
        u.code,
        u.brand,
        u.category,
        u.status,
        eurOrBlank(u.purchaseCents),
        eur(earnedCents),
        pct ?? ""
      ];
    }),
    totalRows
  };
}
async function buildPaymentsTab() {
  const where = { status: "ACTIVE" };
  const [payments, totalRows] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: MAX_ROWS_PER_TAB,
      select: {
        date: true,
        amountCents: true,
        reference: true,
        note: true,
        entryId: true,
        method: { select: { name: true } },
        receivedBy: { select: { name: true } },
        invoice: { select: { numberFormatted: true } },
        sale: { select: { number: true } }
      }
    }),
    prisma.payment.count({ where })
  ]);
  return {
    title: "Payments",
    header: ["Date", "Amount \u20AC", "Method", "Received by", "Linked to", "Reference", "Note"],
    rows: payments.map((p) => {
      let linked = "";
      if (p.invoice) linked = `Invoice ${p.invoice.numberFormatted}`;
      else if (p.sale) linked = `Receipt ${p.sale.number}`;
      else if (p.entryId !== null) linked = `Entry #${p.entryId}`;
      return [
        isoOrBlank(p.date),
        eur(p.amountCents),
        text(p.method?.name),
        p.receivedBy.name,
        linked,
        text(p.reference),
        text(p.note)
      ];
    }),
    totalRows
  };
}
async function buildHandoversTab() {
  const where = { status: "ACTIVE" };
  const [handovers, totalRows] = await Promise.all([
    prisma.cashHandover.findMany({
      where,
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: MAX_ROWS_PER_TAB,
      select: {
        date: true,
        amountCents: true,
        note: true,
        fromHolder: { select: { name: true } },
        toHolder: { select: { name: true } }
      }
    }),
    prisma.cashHandover.count({ where })
  ]);
  return {
    title: "Handovers",
    header: ["Date", "From", "To", "Amount \u20AC", "Note"],
    rows: handovers.map((h) => [
      isoOrBlank(h.date),
      h.fromHolder.name,
      h.toHolder.name,
      eur(h.amountCents),
      text(h.note)
    ]),
    totalRows
  };
}
async function collectKpis(range) {
  const entryWhere = {
    status: "ACTIVE",
    ...range ? { entryDate: range } : {}
  };
  const expenseWhere = {
    status: "ACTIVE",
    ...range ? { expenseDate: range } : {}
  };
  const handoverWhere = {
    status: "ACTIVE",
    ...range ? { date: range } : {}
  };
  const [entries, paid, outstanding, nonVat, expenses, handovers] = await Promise.all([
    prisma.entry.aggregate({
      where: entryWhere,
      _count: { _all: true },
      _sum: { grossCents: true, vatCents: true, netCents: true, discountCents: true }
    }),
    prisma.entry.aggregate({
      where: { ...entryWhere, paymentStatus: "PAID" },
      _sum: { grossCents: true }
    }),
    // open items with their part-payments (received part vs. still owed)
    prisma.entry.findMany({
      where: { ...entryWhere, paymentStatus: { in: [...OPEN_STATUSES] } },
      select: { id: true, grossCents: true, paymentStatus: true }
    }).then((rows) => withBalances(rows)),
    prisma.entry.aggregate({
      where: { ...entryWhere, vatInvoice: false },
      _sum: { grossCents: true }
    }),
    prisma.expense.aggregate({
      where: expenseWhere,
      _count: { _all: true },
      _sum: { grossCents: true, reclaimableVatCents: true }
    }),
    prisma.cashHandover.aggregate({ where: handoverWhere, _sum: { amountCents: true } })
  ]);
  return {
    totalSalesCents: entries._sum.grossCents ?? 0,
    receivedCents: (paid._sum.grossCents ?? 0) + outstanding.reduce((a, e) => a + e.receivedCents, 0),
    outstandingCents: outstanding.reduce((a, e) => a + e.outstandingCents, 0),
    netCents: entries._sum.netCents ?? 0,
    vatCents: entries._sum.vatCents ?? 0,
    nonVatCents: nonVat._sum.grossCents ?? 0,
    discountCents: entries._sum.discountCents ?? 0,
    entryCount: entries._count._all,
    expenseCents: expenses._sum.grossCents ?? 0,
    reclaimableVatCents: expenses._sum.reclaimableVatCents ?? 0,
    expenseCount: expenses._count._all,
    handedOverCents: handovers._sum.amountCents ?? 0
  };
}
async function buildSummaryTab() {
  const today = todayInHelsinki();
  const monthRange = {
    gte: /* @__PURE__ */ new Date(`${startOfMonth(today)}T00:00:00Z`),
    lte: /* @__PURE__ */ new Date(`${endOfMonth(today)}T00:00:00Z`)
  };
  const [month, allTime] = await Promise.all([collectKpis(monthRange), collectKpis()]);
  const money2 = (label, pick) => [
    label,
    eur(pick(month)),
    eur(pick(allTime))
  ];
  const count = (label, pick) => [
    label,
    pick(month),
    pick(allTime)
  ];
  const rows = [
    money2("Total sales (incl. VAT) \u20AC", (k) => k.totalSalesCents),
    money2("Revenue received (paid) \u20AC", (k) => k.receivedCents),
    money2("Outstanding (invoiced + pending) \u20AC", (k) => k.outstandingCents),
    money2("Net revenue (excl. VAT) \u20AC", (k) => k.netCents),
    money2("VAT collected \u20AC", (k) => k.vatCents),
    money2("VAT reclaimable on purchases \u20AC", (k) => k.reclaimableVatCents),
    money2("VAT payable \u20AC", (k) => k.vatCents - k.reclaimableVatCents),
    money2("Non-VAT income \u20AC", (k) => k.nonVatCents),
    money2("Discounts given \u20AC", (k) => k.discountCents),
    count("Income entries", (k) => k.entryCount),
    money2("Expenses \u20AC", (k) => k.expenseCents),
    count("Expense rows", (k) => k.expenseCount),
    money2("Cash handed over \u20AC", (k) => k.handedOverCents),
    ["Synced at (UTC)", (/* @__PURE__ */ new Date()).toISOString(), ""]
  ];
  return {
    title: "Summary",
    header: ["KPI", `This month (${monthKey(today)})`, "All time"],
    rows,
    totalRows: rows.length
  };
}
async function buildAllTabs() {
  return Promise.all([
    buildEntriesTab(),
    buildExpensesTab(),
    buildRentalsTab(),
    buildUnitsTab(),
    buildPaymentsTab(),
    buildHandoversTab(),
    buildSummaryTab()
  ]);
}
var MAX_ROWS_PER_TAB, eur, eurOrBlank, isoOrBlank, yesNo3, text;
var init_tabs = __esm({
  "src/modules/sheets/tabs.ts"() {
    "use strict";
    init_src();
    init_db();
    init_settings();
    init_balances();
    MAX_ROWS_PER_TAB = 5e3;
    eur = (cents2) => cents2 / 100;
    eurOrBlank = (cents2) => cents2 === null || cents2 === void 0 ? "" : cents2 / 100;
    isoOrBlank = (d) => d ? d.toISOString().slice(0, 10) : "";
    yesNo3 = (b) => b ? "Yes" : "No";
    text = (s) => s ?? "";
  }
});

// src/modules/sheets/service.ts
async function getSheetsConfig() {
  const raw = await getSetting("googleSheets", {
    enabled: false,
    sheetId: ""
  });
  const settingSheetId = typeof raw.sheetId === "string" ? raw.sheetId.trim() : "";
  return {
    enabled: raw.enabled === true,
    sheetId: settingSheetId !== "" ? settingSheetId : env.GOOGLE_SHEET_ID.trim(),
    keyFile: env.GOOGLE_SERVICE_ACCOUNT_FILE.trim()
  };
}
function configProblemOf(cfg) {
  if (!cfg.enabled) return "sync is disabled (setting googleSheets.enabled)";
  if (cfg.sheetId === "") {
    return "no spreadsheet id (setting googleSheets.sheetId or env GOOGLE_SHEET_ID)";
  }
  if (cfg.keyFile === "") {
    return "no service-account key file (env GOOGLE_SERVICE_ACCOUNT_FILE)";
  }
  return null;
}
async function sheetsConfigProblem() {
  return configProblemOf(await getSheetsConfig());
}
function serializeSyncLog(log) {
  return {
    id: log.id,
    target: log.target,
    startedAt: log.startedAt.toISOString(),
    finishedAt: log.finishedAt ? log.finishedAt.toISOString() : null,
    status: log.status,
    rowsSynced: log.rowsSynced,
    error: log.error
  };
}
async function loadGoogleApis() {
  try {
    return await import("googleapis");
  } catch (err2) {
    throw new Error(
      `The googleapis package could not be loaded: ${err2 instanceof Error ? err2.message : String(err2)}`
    );
  }
}
function sheetRange(title) {
  return `'${title.replace(/'/g, "''")}'`;
}
async function pushTabs(cfg, tabs) {
  const { google } = await loadGoogleApis();
  const auth = new google.auth.GoogleAuth({ keyFile: cfg.keyFile, scopes: [SHEETS_SCOPE] });
  const api = google.sheets({ version: "v4", auth });
  const meta = await api.spreadsheets.get({
    spreadsheetId: cfg.sheetId,
    fields: "sheets.properties"
  });
  const existing = /* @__PURE__ */ new Map();
  for (const sheet of meta.data.sheets ?? []) {
    const props = sheet.properties;
    if (!props?.title) continue;
    existing.set(props.title, {
      sheetId: props.sheetId ?? null,
      rowCount: props.gridProperties?.rowCount ?? 0,
      columnCount: props.gridProperties?.columnCount ?? 0
    });
  }
  const requests = [];
  for (const tab of tabs) {
    const neededRows = tab.rows.length + 2;
    const neededCols = tab.header.length;
    const current = existing.get(tab.title);
    if (!current) {
      requests.push({
        addSheet: {
          properties: {
            title: tab.title,
            gridProperties: {
              rowCount: Math.max(neededRows + ROW_HEADROOM, 200),
              columnCount: Math.max(neededCols, 26)
            }
          }
        }
      });
    } else if (current.sheetId !== null && (current.rowCount < neededRows || current.columnCount < neededCols)) {
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: current.sheetId,
            gridProperties: {
              rowCount: Math.max(current.rowCount, neededRows + ROW_HEADROOM),
              columnCount: Math.max(current.columnCount, neededCols)
            }
          },
          fields: "gridProperties.rowCount,gridProperties.columnCount"
        }
      });
    }
  }
  if (requests.length > 0) {
    await api.spreadsheets.batchUpdate({
      spreadsheetId: cfg.sheetId,
      requestBody: { requests }
    });
  }
  for (const tab of tabs) {
    const range = sheetRange(tab.title);
    await api.spreadsheets.values.clear({ spreadsheetId: cfg.sheetId, range });
    const values = [tab.header, ...tab.rows];
    if (tab.totalRows > tab.rows.length) {
      values.push([
        `NOTE: truncated \u2014 showing ${tab.rows.length} of ${tab.totalRows} rows (full data in the app)`
      ]);
    }
    await api.spreadsheets.values.update({
      spreadsheetId: cfg.sheetId,
      range: `${range}!A1`,
      valueInputOption: "RAW",
      requestBody: { values }
    });
  }
}
async function runSheetsSync() {
  const cfg = await getSheetsConfig();
  const problem = configProblemOf(cfg);
  if (problem) {
    throw badRequest("NOT_CONFIGURED", `Google Sheets sync is not configured: ${problem}`);
  }
  await prisma.syncLog.updateMany({
    where: {
      target: SHEETS_TARGET,
      status: "RUNNING",
      startedAt: { lt: new Date(Date.now() - STALE_RUNNING_MS) }
    },
    data: {
      status: "ERROR",
      finishedAt: /* @__PURE__ */ new Date(),
      error: "Sync never finished (process restarted?) \u2014 superseded by a newer sync"
    }
  });
  const running2 = await prisma.syncLog.findFirst({
    where: { target: SHEETS_TARGET, status: "RUNNING" }
  });
  if (running2) {
    throw conflict("SYNC_IN_PROGRESS", "A Google Sheets sync is already running");
  }
  const log = await prisma.syncLog.create({ data: { target: SHEETS_TARGET } });
  try {
    const tabs = await buildAllTabs();
    await pushTabs(cfg, tabs);
    const rowsSynced = tabs.reduce((sum, tab) => sum + tab.rows.length, 0);
    const finished = await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: "OK", finishedAt: /* @__PURE__ */ new Date(), rowsSynced, error: null }
    });
    logger.info({ rowsSynced, sheetId: cfg.sheetId }, "google sheets sync finished");
    return finished;
  } catch (err2) {
    const message = (err2 instanceof Error ? err2.message : String(err2)).slice(0, 2e3);
    await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: "ERROR", finishedAt: /* @__PURE__ */ new Date(), error: message }
    }).catch(
      (updateErr) => logger.error({ err: updateErr }, "failed to record google sheets sync error")
    );
    logger.error({ err: err2 }, "google sheets sync failed");
    throw err2;
  }
}
var SHEETS_TARGET, SHEETS_SCOPE, STALE_RUNNING_MS, ROW_HEADROOM;
var init_service3 = __esm({
  "src/modules/sheets/service.ts"() {
    "use strict";
    init_db();
    init_env();
    init_errors();
    init_logger();
    init_settings();
    init_tabs();
    SHEETS_TARGET = "GOOGLE_SHEETS";
    SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
    STALE_RUNNING_MS = 30 * 60 * 1e3;
    ROW_HEADROOM = 50;
  }
});

// src/modules/sheets/jobs.ts
var jobs_exports2 = {};
__export(jobs_exports2, {
  handleSheetsSyncJob: () => handleSheetsSyncJob
});
async function handleSheetsSyncJob() {
  try {
    await runSheetsSync();
  } catch (err2) {
    if (err2 instanceof AppError && err2.code === "NOT_CONFIGURED") {
      await prisma.syncLog.create({
        data: {
          target: SHEETS_TARGET,
          status: "ERROR",
          finishedAt: /* @__PURE__ */ new Date(),
          error: err2.message
          // "Google Sheets sync is not configured: …"
        }
      }).catch(
        (logErr) => logger.error({ err: logErr }, 'failed to record "not configured" sheets sync log')
      );
      logger.info({ reason: err2.message }, "sheets sync skipped: not configured");
      return;
    }
    if (err2 instanceof AppError && err2.code === "SYNC_IN_PROGRESS") {
      logger.info("sheets sync skipped: another sync is already running");
      return;
    }
    throw err2;
  }
}
var init_jobs2 = __esm({
  "src/modules/sheets/jobs.ts"() {
    "use strict";
    init_db();
    init_errors();
    init_logger();
    init_service3();
  }
});

// src/modules/rentals/jobs.ts
var jobs_exports3 = {};
__export(jobs_exports3, {
  handleRecurringRentalsJob: () => handleRecurringRentalsJob
});
async function handleRecurringRentalsJob() {
  const today = todayInHelsinki();
  let generated = 0;
  let failures = 0;
  const failedIds = /* @__PURE__ */ new Set();
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const candidates = await prisma.rental.findMany({
      where: { status: "ACTIVE", recurring: true },
      select: { id: true, parentId: true, startDate: true, endDate: true },
      orderBy: { id: "asc" }
    });
    let generatedThisPass = 0;
    for (const rental of candidates) {
      if (failedIds.has(rental.id)) continue;
      const next = computeNextPeriod(
        fromDbDate3(rental.startDate),
        rental.endDate ? fromDbDate3(rental.endDate) : null
      );
      if (compareISO(next.startDate, today) > 0) continue;
      const seriesRootId = rental.parentId ?? rental.id;
      const exists = await prisma.rental.findFirst({
        where: {
          status: "ACTIVE",
          startDate: toDbDate7(next.startDate),
          OR: [{ parentId: seriesRootId }, { id: seriesRootId }]
        },
        select: { id: true }
      });
      if (exists) continue;
      try {
        await generateNextRental(rental.id, "SYSTEM");
        generatedThisPass += 1;
      } catch (err2) {
        if (err2 instanceof AppError && err2.code === "PERIOD_EXISTS") {
          continue;
        }
        failedIds.add(rental.id);
        failures += 1;
        if (err2 instanceof AppError) {
          logger.warn(
            { rentalId: rental.id, code: err2.code, message: err2.message },
            "recurring rentals: next period refused"
          );
        } else {
          logger.error({ err: err2, rentalId: rental.id }, "recurring rentals: generating next period failed");
        }
      }
    }
    generated += generatedThisPass;
    if (generatedThisPass === 0) break;
  }
  logger.info({ date: today, generated, failures }, "recurring rentals job finished");
}
var MAX_PASSES, toDbDate7, fromDbDate3;
var init_jobs3 = __esm({
  "src/modules/rentals/jobs.ts"() {
    "use strict";
    init_src();
    init_db();
    init_errors();
    init_logger();
    init_service();
    MAX_PASSES = 36;
    toDbDate7 = (iso3) => /* @__PURE__ */ new Date(`${iso3}T00:00:00Z`);
    fromDbDate3 = (d) => d.toISOString().slice(0, 10);
  }
});

// src/modules/invoices/jobs.ts
var jobs_exports4 = {};
__export(jobs_exports4, {
  handleInvoiceOverdueJob: () => handleInvoiceOverdueJob
});
async function handleInvoiceOverdueJob() {
  const today = todayInHelsinki();
  const texts = await invoiceTexts();
  const reminderDays = Math.max(1, texts.reminderDays);
  const dueCutoff = addDays(today, -reminderDays);
  const windowStart = new Date(Date.now() - reminderDays * 24 * 3600 * 1e3);
  const overdue = await prisma.invoice.findMany({
    where: { status: { in: ["SENT", "PARTIALLY_PAID"] }, dueDate: { lte: toDbDate5(dueCutoff) } },
    select: { id: true, numberFormatted: true },
    orderBy: { dueDate: "asc" }
  });
  let queued = 0;
  let skipped = 0;
  let failures = 0;
  for (const invoice of overdue) {
    try {
      const recentReminder = await prisma.emailOutbox.findFirst({
        where: {
          subject: { contains: reminderTag(invoice.numberFormatted) },
          createdAt: { gte: windowStart }
        },
        select: { id: true }
      });
      if (recentReminder) {
        skipped += 1;
        continue;
      }
      await queueInvoiceReminder(invoice.id);
      queued += 1;
    } catch (err2) {
      if (err2 instanceof AppError && err2.code === "NO_EMAIL") {
        skipped += 1;
        logger.warn(
          { invoiceId: invoice.id, numberFormatted: invoice.numberFormatted },
          "overdue reminder skipped \u2014 no email address for the customer"
        );
      } else if (err2 instanceof AppError && err2.code === "NOT_OPEN") {
        skipped += 1;
      } else {
        failures += 1;
        logger.error({ err: err2, invoiceId: invoice.id }, "overdue reminder failed");
      }
    }
  }
  logger.info(
    { date: today, overdue: overdue.length, queued, skipped, failures, reminderDays },
    "invoice overdue job finished"
  );
}
var init_jobs4 = __esm({
  "src/modules/invoices/jobs.ts"() {
    "use strict";
    init_src();
    init_db();
    init_errors();
    init_logger();
    init_service2();
  }
});

// src/jobs/runner.ts
async function startJobs() {
  if (isTest) return;
  handlers = await loadHandlers();
  timer = setInterval(() => void tick(), TICK_MS);
  void tick();
  logger.info("job system started");
}
async function stopJobs() {
  if (timer) clearInterval(timer);
  timer = null;
  await running;
  handlers = null;
}
async function enqueue(queue, data) {
  if (!handlers) {
    logger.warn({ queue }, "job system not running \u2014 job skipped");
    return;
  }
  await prisma.job.create({ data: { queue, data } });
  void tick();
}
async function loadHandlers() {
  const { handleWhatsAppReplyJob: handleWhatsAppReplyJob2, handleWhatsAppDailySummary: handleWhatsAppDailySummary2 } = await Promise.resolve().then(() => (init_jobs(), jobs_exports));
  const { handleSheetsSyncJob: handleSheetsSyncJob2 } = await Promise.resolve().then(() => (init_jobs2(), jobs_exports2));
  const { handleRecurringRentalsJob: handleRecurringRentalsJob2 } = await Promise.resolve().then(() => (init_jobs3(), jobs_exports3));
  const { handleInvoiceOverdueJob: handleInvoiceOverdueJob2 } = await Promise.resolve().then(() => (init_jobs4(), jobs_exports4));
  const { handleEmailOutboxJob: handleEmailOutboxJob2 } = await Promise.resolve().then(() => (init_email(), email_exports));
  return {
    "whatsapp-reply": (data) => handleWhatsAppReplyJob2(data),
    "sheets-sync": () => handleSheetsSyncJob2(),
    "recurring-rentals": () => handleRecurringRentalsJob2(),
    "invoice-overdue": () => handleInvoiceOverdueJob2(),
    "whatsapp-daily-summary": () => handleWhatsAppDailySummary2(),
    "email-outbox": () => handleEmailOutboxJob2(),
    "prune-jobs": () => pruneJobs()
  };
}
function tick() {
  if (running) return running;
  running = (async () => {
    try {
      await fireSchedules(/* @__PURE__ */ new Date());
      await runDueJobs();
    } catch (err2) {
      logger.error({ err: err2 }, "job runner pass failed");
    } finally {
      running = null;
    }
  })();
  return running;
}
async function fireSchedules(now) {
  for (const s of SCHEDULES) {
    const due = lastDueTime(s, now);
    const row = await prisma.jobSchedule.findUnique({ where: { name: s.queue } });
    if (!row) {
      await prisma.jobSchedule.create({ data: { name: s.queue, lastRunAt: due } }).catch(() => {
      });
      continue;
    }
    if (row.lastRunAt >= due) continue;
    const claimed = await prisma.jobSchedule.updateMany({
      where: { name: s.queue, lastRunAt: row.lastRunAt },
      data: { lastRunAt: due }
    });
    if (claimed.count !== 1) continue;
    if ("daily" in s && now.getTime() - due.getTime() > s.graceHours * 36e5) {
      logger.warn({ queue: s.queue, due }, "scheduled job skipped \u2014 app was not running at the time");
      continue;
    }
    await prisma.job.create({ data: { queue: s.queue } });
  }
}
async function runDueJobs() {
  for (; ; ) {
    const now = /* @__PURE__ */ new Date();
    const candidates = await prisma.job.findMany({
      where: {
        doneAt: null,
        failedAt: null,
        runAt: { lte: now },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }]
      },
      orderBy: { id: "asc" },
      take: 10
    });
    if (candidates.length === 0) return;
    for (const job of candidates) {
      if (!timer) return;
      await runJob(job);
    }
  }
}
async function runJob(job) {
  const now = /* @__PURE__ */ new Date();
  const claimed = await prisma.job.updateMany({
    where: {
      id: job.id,
      doneAt: null,
      failedAt: null,
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }]
    },
    data: { lockedUntil: new Date(now.getTime() + LOCK_MS), attempts: { increment: 1 } }
  });
  if (claimed.count !== 1) return;
  const attempt = job.attempts + 1;
  const handler = handlers?.[job.queue];
  try {
    if (!handler) throw new Error(`no handler for job queue "${job.queue}"`);
    await handler(job.data);
    await prisma.job.update({
      where: { id: job.id },
      data: { doneAt: /* @__PURE__ */ new Date(), lockedUntil: null, lastError: null }
    });
  } catch (err2) {
    logger.error({ err: err2, queue: job.queue, jobId: job.id, attempt }, `job ${job.queue} failed`);
    const giveUp = attempt > RETRY_LIMIT;
    await prisma.job.update({
      where: { id: job.id },
      data: {
        lockedUntil: null,
        lastError: String(err2 instanceof Error ? err2.stack ?? err2.message : err2).slice(0, 5e3),
        ...giveUp ? { failedAt: /* @__PURE__ */ new Date() } : { runAt: new Date(Date.now() + RETRY_DELAY_MS * 2 ** (attempt - 1)) }
      }
    });
  }
}
async function pruneJobs() {
  const before = new Date(Date.now() - KEEP_DAYS * 864e5);
  await prisma.job.deleteMany({
    where: { OR: [{ doneAt: { lt: before } }, { failedAt: { lt: before } }] }
  });
}
function lastDueTime(s, now) {
  if ("everyMinutes" in s) {
    const step = s.everyMinutes * 6e4;
    return new Date(Math.floor(now.getTime() / step) * step);
  }
  const [hh, mm] = s.daily.split(":").map(Number);
  const today = helsinkiDate(now);
  const at = helsinkiTime(today, hh, mm);
  if (at <= now) return at;
  return helsinkiTime(helsinkiDate(new Date(at.getTime() - 864e5)), hh, mm);
}
function helsinkiDate(d) {
  const [y, m, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" }).format(d).split("-").map(Number);
  return { y, m, day };
}
function helsinkiTime(date, hh, mm) {
  const asUtc = Date.UTC(date.y, date.m - 1, date.day, hh, mm);
  const offset = (t2) => {
    const name = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Helsinki",
      timeZoneName: "longOffset"
    }).formatToParts(new Date(t2)).find((p) => p.type === "timeZoneName").value;
    const m = name.match(/GMT([+-])(\d{2}):(\d{2})/);
    return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 6e4 : 0;
  };
  const guess = asUtc - offset(asUtc);
  return new Date(asUtc - offset(guess));
}
var SCHEDULES, TICK_MS, LOCK_MS, RETRY_LIMIT, RETRY_DELAY_MS, KEEP_DAYS, handlers, timer, running;
var init_runner = __esm({
  "src/jobs/runner.ts"() {
    "use strict";
    init_db();
    init_env();
    init_logger();
    SCHEDULES = [
      { queue: "recurring-rentals", daily: "06:15", graceHours: 18 },
      { queue: "invoice-overdue", daily: "06:30", graceHours: 18 },
      // a summary sent hours late would describe the wrong day
      { queue: "whatsapp-daily-summary", daily: "20:00", graceHours: 3 },
      { queue: "sheets-sync", everyMinutes: 30 },
      { queue: "email-outbox", everyMinutes: 5 },
      { queue: "prune-jobs", daily: "03:00", graceHours: 24 }
    ];
    TICK_MS = 15e3;
    LOCK_MS = 10 * 6e4;
    RETRY_LIMIT = 5;
    RETRY_DELAY_MS = 3e4;
    KEEP_DAYS = 14;
    handlers = null;
    timer = null;
    running = null;
  }
});

// src/modules/whatsapp/service.ts
import { Prisma as Prisma5 } from "@prisma/client";
function fmtEur(cents2) {
  const sign = cents2 < 0 ? "-" : "";
  const abs = Math.abs(cents2);
  if (abs % 100 === 0) return `${sign}${abs / 100}`;
  return `${sign}${(abs / 100).toFixed(2)}`;
}
function barePhone(phone) {
  return phone.trim().replace(/^\+/, "");
}
function phoneVariants(phone) {
  const bare = barePhone(phone);
  return [bare, `+${bare}`];
}
async function getAllowedNumbers() {
  const value = await getSetting("whatsapp.allowedNumbers", []);
  if (!Array.isArray(value)) return [];
  return value.filter((v) => typeof v === "string" && v.trim() !== "").map((v) => v.trim());
}
function isAllowedNumber(senderPhone, allowed) {
  const sender = barePhone(senderPhone);
  return allowed.some((a) => barePhone(a) === sender);
}
function asJson(value) {
  return JSON.parse(JSON.stringify(value));
}
function serializeMessage(m, expense) {
  return {
    id: m.id,
    waMessageId: m.waMessageId,
    senderPhone: m.senderPhone,
    senderName: m.senderName,
    rawText: m.rawText,
    receivedAt: m.receivedAt.toISOString(),
    status: m.status,
    parsed: m.parsed,
    errorText: m.errorText,
    replyText: m.replyText,
    repliedAt: m.repliedAt ? m.repliedAt.toISOString() : null,
    processedAt: m.processedAt ? m.processedAt.toISOString() : null,
    undoneAt: m.undoneAt ? m.undoneAt.toISOString() : null,
    expenseId: m.expenseId,
    entry: m.entry ? {
      id: m.entry.id,
      entryDate: m.entry.entryDate.toISOString().slice(0, 10),
      grossCents: m.entry.grossCents,
      discountCents: m.entry.discountCents,
      vatInvoice: m.entry.vatInvoice,
      vatCents: m.entry.vatCents,
      netCents: m.entry.netCents,
      paymentStatus: m.entry.paymentStatus,
      status: m.entry.status,
      model: m.entry.model,
      unit: m.entry.unit,
      receivedBy: m.entry.receivedBy
    } : null,
    expense: expense ? {
      id: expense.id,
      expenseDate: expense.expenseDate ? expense.expenseDate.toISOString().slice(0, 10) : null,
      description: expense.description,
      vendor: expense.vendor,
      grossCents: expense.grossCents,
      status: expense.status,
      category: expense.category,
      paidBy: expense.paidBy
    } : null
  };
}
async function voidLinkedRecords(tx, message, reason) {
  let summary = null;
  let entryId = null;
  const entry = await tx.entry.findUnique({
    where: { whatsappMessageId: message.id },
    include: { model: { select: { nameEn: true } } }
  });
  if (entry) {
    await voidEntry(tx, entry.id, reason);
    entryId = entry.id;
    summary = `${entry.model.nameEn} EUR ${fmtEur(entry.grossCents)}`;
  }
  let expenseId = null;
  let voidedInvestmentIds = [];
  if (message.expenseId != null) {
    const expense = await tx.expense.findUnique({ where: { id: message.expenseId } });
    if (expense) {
      expenseId = expense.id;
      if (expense.status === "ACTIVE") {
        await tx.expense.update({
          where: { id: expense.id },
          data: { status: "VOID", voidReason: reason }
        });
        const investments = await tx.investment.findMany({
          where: { expenseId: expense.id, status: "ACTIVE" }
        });
        if (investments.length > 0) {
          await tx.investment.updateMany({
            where: { id: { in: investments.map((i) => i.id) } },
            data: { status: "VOID" }
          });
        }
        voidedInvestmentIds = investments.map((i) => i.id);
      }
      summary = summary ?? `expense ${expense.vendor ?? expense.description} EUR ${fmtEur(expense.grossCents ?? 0)}`;
    }
  }
  return { entryId, expenseId, voidedInvestmentIds, summary };
}
async function runPipeline(messageId, opts) {
  const message = await prisma.whatsAppMessage.findUnique({ where: { id: messageId } });
  if (!message) throw notFound("WhatsApp message");
  const allowed = await getAllowedNumbers();
  if (!isAllowedNumber(message.senderPhone, allowed)) {
    return finishMessage(
      message,
      {
        status: "REJECTED",
        errorText: "Sender is not in the allowed numbers list",
        replyText: isProd ? null : "Not authorised."
      },
      opts
    );
  }
  const parsed2 = parseWhatsAppMessage(message.rawText);
  if (!parsed2.ok) {
    return finishMessage(
      message,
      { status: "ERROR", errorText: parsed2.error, replyText: parsed2.error },
      opts
    );
  }
  try {
    const draft = parsed2.entry;
    if (draft.kind === "help") {
      return await finishMessage(
        message,
        { status: "RECEIVED", errorText: null, replyText: WHATSAPP_HELP_TEXT },
        opts
      );
    }
    if (draft.kind === "undo") return await handleUndo(message, opts);
    if (draft.kind === "income") return await handleIncome(message, draft, opts);
    return await handleExpense(message, draft, opts);
  } catch (err2) {
    const text2 = err2 instanceof AppError ? err2.message : "Something went wrong \u2014 nothing was saved. Please try again or contact the admin.";
    logger.error({ err: err2, messageId: message.id }, "whatsapp pipeline failed");
    return finishMessage(message, { status: "ERROR", errorText: text2, replyText: text2 }, opts);
  }
}
async function finishMessage(message, data, opts) {
  const updated = await prisma.whatsAppMessage.update({
    where: { id: message.id },
    data: {
      status: data.status,
      replyText: data.replyText,
      errorText: data.errorText,
      ...data.parsed !== void 0 ? { parsed: data.parsed } : {},
      processedAt: /* @__PURE__ */ new Date()
    }
  });
  await audit("UPDATE", "whatsapp_messages", message.id, message, updated);
  if (opts.sendReply && data.replyText) {
    await enqueue("whatsapp-reply", { messageId: message.id });
  }
  return { status: data.status, reply: data.replyText };
}
async function handleUndo(message, opts) {
  const cutoff = new Date(Date.now() - UNDO_WINDOW_MS);
  const target = await prisma.whatsAppMessage.findFirst({
    where: {
      id: { not: message.id },
      senderPhone: { in: phoneVariants(message.senderPhone) },
      status: "SAVED",
      receivedAt: { gte: cutoff },
      OR: [{ entry: { isNot: null } }, { expenseId: { not: null } }]
    },
    orderBy: { receivedAt: "desc" }
  });
  if (!target) {
    return finishMessage(
      message,
      { status: "RECEIVED", errorText: null, replyText: NOTHING_TO_UNDO },
      opts
    );
  }
  const result = await prisma.$transaction(async (tx) => {
    const voided = await voidLinkedRecords(tx, target, "Cancelled via WhatsApp UNDO");
    const updatedTarget = await tx.whatsAppMessage.update({
      where: { id: target.id },
      data: { status: "UNDONE", undoneAt: /* @__PURE__ */ new Date() }
    });
    const replyText = voided.summary ? `Cancelled: ${voided.summary}.` : NOTHING_TO_UNDO;
    const updatedMessage = await tx.whatsAppMessage.update({
      where: { id: message.id },
      data: { status: "RECEIVED", errorText: null, replyText, processedAt: /* @__PURE__ */ new Date() }
    });
    return { voided, updatedTarget, updatedMessage, replyText };
  });
  if (result.voided.entryId != null) {
    await audit("VOID", "entries", result.voided.entryId, void 0, {
      reason: "Cancelled via WhatsApp UNDO"
    });
  }
  if (result.voided.expenseId != null) {
    await audit("VOID", "expenses", result.voided.expenseId, void 0, {
      reason: "Cancelled via WhatsApp UNDO"
    });
  }
  for (const id of result.voided.voidedInvestmentIds) {
    await audit("VOID", "investments", id, void 0, { reason: "Cancelled via WhatsApp UNDO" });
  }
  await audit("UPDATE", "whatsapp_messages", target.id, target, result.updatedTarget);
  await audit("UPDATE", "whatsapp_messages", message.id, message, result.updatedMessage);
  if (opts.sendReply) await enqueue("whatsapp-reply", { messageId: message.id });
  return { status: "RECEIVED", reply: result.replyText };
}
async function handleIncome(message, draft, opts) {
  const today = todayInHelsinki();
  const model = await prisma.businessModel.findUnique({ where: { code: draft.model } });
  if (!model) {
    const text2 = `The business model ${draft.model} is not configured. Contact the admin.`;
    return finishMessage(message, { status: "ERROR", errorText: text2, replyText: text2 }, opts);
  }
  let unit = null;
  if (draft.unitCode) {
    unit = await prisma.unit.findFirst({
      where: { code: { equals: draft.unitCode } },
      select: { id: true, code: true, purchaseCents: true }
    });
    if (!unit) {
      const text2 = `Unknown unit "${draft.unitCode}". Check the unit ID (like EE2-251001).`;
      return finishMessage(message, { status: "ERROR", errorText: text2, replyText: text2 }, opts);
    }
  }
  let holder = null;
  if (draft.receivedBy) {
    holder = await prisma.moneyHolder.findFirst({
      where: { name: { equals: draft.receivedBy } },
      select: { id: true, name: true }
    });
    if (!holder) {
      const text2 = `Receiver "${draft.receivedBy}" was not found. Use Ahmed, Salman, Company Account or Cash.`;
      return finishMessage(message, { status: "ERROR", errorText: text2, replyText: text2 }, opts);
    }
  }
  let methodId = null;
  if (draft.paymentMethod) {
    const method = await prisma.paymentMethod.findFirst({
      where: { name: { equals: draft.paymentMethod } },
      select: { id: true }
    });
    methodId = method?.id ?? null;
  }
  const vatInvoice = draft.vatOverride ?? await defaultVatInvoice(holder?.id ?? null, methodId);
  const vatRateBp = await vatRateOn(today);
  const paymentStatus = holder ? "PAID" : "PENDING";
  const description = [draft.itemName, draft.notes].filter(Boolean).join(" \u2014 ") || null;
  const result = await prisma.$transaction(async (tx) => {
    await tx.entry.updateMany({
      where: { whatsappMessageId: message.id },
      data: { whatsappMessageId: null }
    });
    const entry = await createEntry(tx, {
      entryDate: today,
      modelId: model.id,
      unitId: unit?.id ?? null,
      description,
      grossBeforeDiscountCents: draft.grossCents,
      discountCents: draft.discountCents,
      discountReason: draft.discountCents > 0 ? "WhatsApp DISC" : null,
      vatInvoice,
      vatRateBp,
      labourCents: draft.labourCents ?? null,
      partsCents: draft.partsCents ?? null,
      paymentStatus,
      paymentMethodId: methodId,
      receivedById: holder?.id ?? null,
      source: "WHATSAPP",
      whatsappMessageId: message.id
    });
    let replyText = `Saved: ${model.nameEn} EUR ${fmtEur(entry.grossCents)}, ${draft.paymentMethod ? draft.paymentMethod.toLowerCase() : "cash"}, ${vatInvoice ? "VAT" : "no VAT"}.`;
    replyText += holder ? ` Collected by ${holder.name}.` : " Marked pending \u2014 no receiver given.";
    if (unit && unit.purchaseCents != null && unit.purchaseCents > 0) {
      const earned = await tx.entry.aggregate({
        _sum: { netCents: true },
        where: { unitId: unit.id, status: "ACTIVE" }
      });
      const remaining = remainingToPayback(earned._sum.netCents ?? 0, unit.purchaseCents);
      if (remaining !== null) {
        replyText += remaining > 0 ? ` Unit ${unit.code} is EUR ${fmtEur(remaining)} from payback.` : ` Unit ${unit.code} is paid back.`;
      }
    }
    const updatedMessage = await tx.whatsAppMessage.update({
      where: { id: message.id },
      data: {
        status: "SAVED",
        parsed: asJson(draft),
        errorText: null,
        replyText,
        processedAt: /* @__PURE__ */ new Date()
      }
    });
    return { entry, updatedMessage, replyText };
  });
  await audit("CREATE", "entries", result.entry.id, void 0, result.entry);
  await audit("UPDATE", "whatsapp_messages", message.id, message, result.updatedMessage);
  if (opts.sendReply) await enqueue("whatsapp-reply", { messageId: message.id });
  return { status: "SAVED", reply: result.replyText, entryId: result.entry.id };
}
function investmentCategoryFor(nameEn) {
  if (nameEn === "Unit purchases") return "UNITS";
  if (nameEn === "Spare parts (stock)") return "SPARE_PARTS";
  if (nameEn === "Tools") return "TOOLS";
  return "EXPENSES";
}
async function handleExpense(message, draft, opts) {
  const today = todayInHelsinki();
  let category = draft.category ? await prisma.expenseCategory.findFirst({
    where: { nameEn: { contains: draft.category }, active: true },
    orderBy: { sortOrder: "asc" }
  }) : null;
  if (!category) {
    category = await prisma.expenseCategory.findFirst({
      where: { nameEn: { equals: "Other" } }
    });
  }
  if (!category) {
    const text2 = "Expense categories are not configured. Contact the admin.";
    return finishMessage(message, { status: "ERROR", errorText: text2, replyText: text2 }, opts);
  }
  const cat = category;
  let paidBy = null;
  if (draft.paidBy) {
    paidBy = await prisma.moneyHolder.findFirst({
      where: { name: { equals: draft.paidBy } },
      select: { id: true, name: true, kind: true }
    });
    if (!paidBy) {
      const text2 = `Payer "${draft.paidBy}" was not found. Use Ahmed, Salman, Company Account or Cash.`;
      return finishMessage(message, { status: "ERROR", errorText: text2, replyText: text2 }, opts);
    }
  }
  const vatRateBp = await vatRateOn(today);
  const hasValidReceipt = false;
  const reclaimableVatCents = reclaimableVat({
    grossCents: draft.grossCents,
    rateBp: vatRateBp,
    hasValidReceipt,
    businessUsePct: 100
  });
  const entryDate = /* @__PURE__ */ new Date(`${today}T00:00:00Z`);
  const result = await prisma.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        expenseDate: entryDate,
        categoryId: cat.id,
        description: draft.vendor,
        vendor: draft.vendor,
        grossCents: draft.grossCents,
        vatRateBp,
        hasValidReceipt,
        businessUsePct: 100,
        reclaimableVatCents,
        paidById: paidBy?.id ?? null,
        notes: draft.notes ?? null,
        needsReview: false,
        source: "WHATSAPP",
        createdById: currentUserId() ?? null
      }
    });
    let investmentId = null;
    if (paidBy && paidBy.kind === "PARTNER") {
      const investment = await tx.investment.create({
        data: {
          date: entryDate,
          holderId: paidBy.id,
          isJoint: false,
          category: investmentCategoryFor(cat.nameEn),
          amountCents: draft.grossCents,
          expenseId: expense.id,
          note: null,
          auto: true,
          source: "WHATSAPP",
          createdById: currentUserId() ?? null
        }
      });
      investmentId = investment.id;
    }
    let replyText = `Saved: expense ${draft.vendor} EUR ${fmtEur(draft.grossCents)} (${cat.nameEn}).`;
    if (paidBy) replyText += ` Paid by ${paidBy.name}.`;
    const updatedMessage = await tx.whatsAppMessage.update({
      where: { id: message.id },
      data: {
        status: "SAVED",
        expenseId: expense.id,
        parsed: asJson(draft),
        errorText: null,
        replyText,
        processedAt: /* @__PURE__ */ new Date()
      }
    });
    return { expense, investmentId, updatedMessage, replyText };
  });
  await audit("CREATE", "expenses", result.expense.id, void 0, result.expense);
  if (result.investmentId != null) {
    await audit("CREATE", "investments", result.investmentId, void 0, {
      expenseId: result.expense.id,
      auto: true
    });
  }
  await audit("UPDATE", "whatsapp_messages", message.id, message, result.updatedMessage);
  if (opts.sendReply) await enqueue("whatsapp-reply", { messageId: message.id });
  return { status: "SAVED", reply: result.replyText, expenseId: result.expense.id };
}
async function ingestWebhookPayload(payload) {
  const body = payload ?? {};
  if (!Array.isArray(body.entry)) return;
  for (const entry of body.entry) {
    if (!Array.isArray(entry?.changes)) continue;
    for (const change of entry.changes) {
      const value = change?.value;
      if (!value || !Array.isArray(value.messages)) continue;
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      for (const msg of value.messages) {
        try {
          if (msg?.type !== "text") continue;
          const waMessageId = typeof msg.id === "string" ? msg.id : "";
          const senderPhone = typeof msg.from === "string" ? msg.from : "";
          const rawText = typeof msg.text?.body === "string" ? msg.text.body : "";
          if (waMessageId === "" || senderPhone === "") continue;
          const senderName = contacts.find((c) => c?.wa_id && barePhone(c.wa_id) === barePhone(senderPhone))?.profile?.name ?? null;
          const existing = await prisma.whatsAppMessage.findUnique({ where: { waMessageId } });
          if (existing) continue;
          let row;
          try {
            row = await prisma.whatsAppMessage.create({
              data: { waMessageId, senderPhone, senderName, rawText }
            });
          } catch (err2) {
            if (err2 instanceof Prisma5.PrismaClientKnownRequestError && err2.code === "P2002") {
              continue;
            }
            throw err2;
          }
          await audit("CREATE", "whatsapp_messages", row.id, void 0, row);
          await runPipeline(row.id, { sendReply: true });
        } catch (err2) {
          logger.error({ err: err2, waMessageId: msg?.id }, "whatsapp webhook message failed");
          if (typeof msg?.id === "string" && msg.id !== "") {
            await prisma.whatsAppMessage.updateMany({
              where: { waMessageId: msg.id, status: "RECEIVED" },
              data: { status: "ERROR", errorText: "Processing failed \u2014 see server logs" }
            }).catch(() => void 0);
          }
        }
      }
    }
  }
}
var UNDO_WINDOW_MS, NOTHING_TO_UNDO, inboxEntryInclude, inboxExpenseInclude;
var init_service4 = __esm({
  "src/modules/whatsapp/service.ts"() {
    "use strict";
    init_src();
    init_db();
    init_env();
    init_errors();
    init_logger();
    init_context();
    init_runner();
    init_audit();
    init_settings();
    init_entries();
    UNDO_WINDOW_MS = 10 * 60 * 1e3;
    NOTHING_TO_UNDO = "Nothing to undo (entries can be cancelled within 10 minutes).";
    inboxEntryInclude = {
      model: { select: { id: true, code: true, nameEn: true } },
      unit: { select: { id: true, code: true } },
      receivedBy: { select: { id: true, name: true } }
    };
    inboxExpenseInclude = {
      category: { select: { id: true, nameEn: true } },
      paidBy: { select: { id: true, name: true } }
    };
  }
});

// src/app.ts
init_env();
init_logger();
import path6 from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";

// src/middleware/auth.ts
init_env();
init_errors();
init_context();
init_db();
import jwt from "jsonwebtoken";
var ACCESS_COOKIE = "emf_access";
var REFRESH_COOKIE = "emf_refresh";
var CSRF_COOKIE = "emf_csrf";
function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user.id), email: user.email, name: user.name, role: user.role },
    env.JWT_SECRET,
    { expiresIn: `${env.JWT_ACCESS_MINUTES}m` }
  );
}
function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (!payload.sub) return null;
    return {
      id: Number(payload.sub),
      email: String(payload.email ?? ""),
      name: String(payload.name ?? ""),
      role: payload.role
    };
  } catch {
    return null;
  }
}
var USER_CACHE_MS = 5e3;
var userCache = /* @__PURE__ */ new Map();
function invalidateUserCache(userId) {
  userCache.delete(userId);
}
async function currentState(userId) {
  const hit = userCache.get(userId);
  if (hit && Date.now() - hit.at < USER_CACHE_MS) return hit;
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { active: true, role: true } });
  if (!row) {
    userCache.delete(userId);
    return null;
  }
  const state = { active: row.active, role: row.role, at: Date.now() };
  userCache.set(userId, state);
  return state;
}
async function attachUser(req, _res, next) {
  try {
    const bearer = req.headers.authorization;
    const token = req.cookies?.[ACCESS_COOKIE] ?? (bearer?.startsWith("Bearer ") ? bearer.slice(7) : void 0);
    if (token) {
      const user = verifyAccessToken(token);
      if (user) {
        const state = await currentState(user.id);
        if (state?.active) req.user = { ...user, role: state.role };
      }
    }
  } catch (err2) {
    return next(err2);
  }
  requestContext.run({ userId: req.user?.id, role: req.user?.role, ip: req.ip }, () => next());
}
function requireAuth(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (roles.length > 0 && !roles.includes(req.user.role)) {
      return next(forbidden("Your role does not allow this"));
    }
    next();
  };
}
function blockAccountantWrites(req, _res, next) {
  if (req.user?.role === "ACCOUNTANT" && !["GET", "HEAD", "OPTIONS"].includes(req.method) && // accountants may still manage their own session and password
  !(req.method === "POST" && ["/auth/change-password", "/auth/logout", "/auth/refresh"].includes(req.path))) {
    return next(forbidden("Accountant access is read-only"));
  }
  next();
}

// src/middleware/csrf.ts
import crypto from "node:crypto";
init_env();
init_errors();
function issueCsrfCookie(res) {
  const token = crypto.randomBytes(24).toString("hex");
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    sameSite: "lax",
    secure: env.COOKIE_SECURE,
    path: "/",
    maxAge: 1e3 * 60 * 60 * 24 * 30
  });
  return token;
}
var EXEMPT_PATHS = [/^\/whatsapp\/webhook/, /^\/auth\/login$/, /^\/auth\/refresh$/, /^\/health$/];
function csrfProtect(req, _res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (EXEMPT_PATHS.some((re) => re.test(req.path))) return next();
  const cookie = req.cookies?.[CSRF_COOKIE];
  const header = req.headers["x-csrf-token"];
  if (!cookie || !header || header !== cookie) {
    return next(new AppError(403, "CSRF", "Missing or invalid CSRF token"));
  }
  next();
}

// src/middleware/error-handler.ts
init_errors();
init_logger();
init_env();
import { Prisma } from "@prisma/client";
function errorHandler(err2, req, res, _next) {
  if (err2 instanceof AppError) {
    res.status(err2.status).json({ error: { code: err2.code, message: err2.message, details: err2.details } });
    return;
  }
  if (err2 instanceof Prisma.PrismaClientKnownRequestError) {
    if (err2.code === "P2002") {
      res.status(409).json({
        error: { code: "DUPLICATE", message: "A record with the same unique value already exists", details: err2.meta }
      });
      return;
    }
    if (err2.code === "P2025") {
      res.status(404).json({ error: { code: "NOT_FOUND", message: "Record not found" } });
      return;
    }
    if (err2.code === "P2003") {
      res.status(409).json({
        error: { code: "IN_USE", message: "This record is referenced by other records and cannot be changed this way" }
      });
      return;
    }
  }
  logger.error({ err: err2, path: req.path, method: req.method }, "unhandled error");
  res.status(500).json({
    error: {
      code: "INTERNAL",
      message: isProd ? "Something went wrong on the server" : String(err2?.message ?? err2)
    }
  });
}

// src/modules/auth/router.ts
init_db();
init_env();
init_errors();
import crypto2 from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z as z2 } from "zod";

// src/middleware/validate.ts
init_errors();
function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body);
      if (schemas.query) {
        const parsed2 = schemas.query.parse(req.query);
        Object.defineProperty(req, "query", { value: parsed2, writable: true });
      }
      if (schemas.params) {
        const parsed2 = schemas.params.parse(req.params);
        Object.defineProperty(req, "params", { value: parsed2, writable: true });
      }
      next();
    } catch (err2) {
      const details = err2?.issues?.map((i) => ({
        path: i.path.join("."),
        message: i.message,
        code: i.code
      }));
      next(new AppError(400, "VALIDATION", "Invalid input", details));
    }
  };
}

// src/modules/auth/router.ts
init_audit();
var authRouter = Router();
var loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  limit: isTest ? 1e3 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many login attempts, try again later" } }
});
function sha256(s) {
  return crypto2.createHash("sha256").update(s).digest("hex");
}
function cookieBase() {
  return { httpOnly: true, sameSite: "lax", secure: env.COOKIE_SECURE, path: "/" };
}
async function issueSession(res, user, userAgent) {
  const access = signAccessToken(user);
  const refreshRaw = crypto2.randomBytes(48).toString("hex");
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_DAYS * 24 * 3600 * 1e3);
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: sha256(refreshRaw), expiresAt, userAgent: userAgent?.slice(0, 250) }
  });
  res.cookie(ACCESS_COOKIE, access, { ...cookieBase(), maxAge: env.JWT_ACCESS_MINUTES * 60 * 1e3 });
  res.cookie(REFRESH_COOKIE, refreshRaw, {
    ...cookieBase(),
    path: "/api/auth",
    maxAge: env.JWT_REFRESH_DAYS * 24 * 3600 * 1e3
  });
  issueCsrfCookie(res);
}
var LoginSchema = z2.object({ email: z2.string().email(), password: z2.string().min(1) });
authRouter.post("/login", loginLimiter, validate({ body: LoginSchema }), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
    if (!user || !user.active || !await bcrypt.compare(password, user.passwordHash)) {
      throw new AppError(401, "BAD_CREDENTIALS", "Wrong email or password");
    }
    const authUser = { id: user.id, email: user.email, name: user.name, role: user.role };
    await issueSession(res, authUser, req.headers["user-agent"]);
    await audit("LOGIN", "users", user.id);
    res.json({ user: { ...authUser, language: user.language, maxDiscountPct: user.maxDiscountPct } });
  } catch (err2) {
    next(err2);
  }
});
authRouter.post("/refresh", async (req, res, next) => {
  try {
    const raw = req.cookies?.[REFRESH_COOKIE];
    if (!raw) throw unauthorized("No session");
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(raw) },
      include: { user: true }
    });
    if (!stored || stored.revokedAt || stored.expiresAt < /* @__PURE__ */ new Date() || !stored.user.active) {
      throw unauthorized("Session expired");
    }
    const revoked = await prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: /* @__PURE__ */ new Date() }
    });
    if (revoked.count !== 1) throw unauthorized("Session expired");
    const user = {
      id: stored.user.id,
      email: stored.user.email,
      name: stored.user.name,
      role: stored.user.role
    };
    await issueSession(res, user, req.headers["user-agent"]);
    res.json({
      user: { ...user, language: stored.user.language, maxDiscountPct: stored.user.maxDiscountPct }
    });
  } catch (err2) {
    next(err2);
  }
});
authRouter.post("/logout", async (req, res, next) => {
  try {
    const raw = req.cookies?.[REFRESH_COOKIE];
    if (raw) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: sha256(raw), revokedAt: null },
        data: { revokedAt: /* @__PURE__ */ new Date() }
      });
    }
    if (req.user) await audit("LOGOUT", "users", req.user.id);
    res.clearCookie(ACCESS_COOKIE, cookieBase());
    res.clearCookie(REFRESH_COOKIE, { ...cookieBase(), path: "/api/auth" });
    res.json({ ok: true });
  } catch (err2) {
    next(err2);
  }
});
authRouter.get("/me", requireAuth(), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user || !user.active) throw unauthorized();
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        language: user.language,
        maxDiscountPct: user.maxDiscountPct
      }
    });
  } catch (err2) {
    next(err2);
  }
});
var ChangePasswordSchema = z2.object({
  currentPassword: z2.string().min(1),
  newPassword: z2.string().min(8, "Password must be at least 8 characters")
});
authRouter.post(
  "/change-password",
  requireAuth(),
  validate({ body: ChangePasswordSchema }),
  async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const user = await prisma.user.findUnique({ where: { id: req.user.id } });
      if (!user || !await bcrypt.compare(currentPassword, user.passwordHash)) {
        throw new AppError(400, "BAD_CURRENT_PASSWORD", "Current password is wrong");
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await bcrypt.hash(newPassword, 12) }
      });
      await prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: /* @__PURE__ */ new Date() }
      });
      await audit("UPDATE", "users", user.id, { password: "[changed]" });
      res.json({ ok: true });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/users/router.ts
init_db();
init_errors();
import { Router as Router2 } from "express";
import bcrypt2 from "bcryptjs";
import { z as z3 } from "zod";
init_audit();
var usersRouter = Router2();
usersRouter.use(requireAuth("ADMIN"));
var userShape = {
  id: true,
  email: true,
  name: true,
  role: true,
  language: true,
  active: true,
  maxDiscountPct: true,
  createdAt: true
};
usersRouter.get("/", async (_req, res, next) => {
  try {
    res.json({ users: await prisma.user.findMany({ select: userShape, orderBy: { id: "asc" } }) });
  } catch (err2) {
    next(err2);
  }
});
var CreateUserSchema = z3.object({
  email: z3.string().email(),
  name: z3.string().min(1).max(100),
  password: z3.string().min(8),
  role: z3.enum(["ADMIN", "STAFF", "ACCOUNTANT"]),
  language: z3.enum(["EN", "FI"]).default("EN"),
  maxDiscountPct: z3.number().int().min(0).max(100).default(100)
});
usersRouter.post("/", validate({ body: CreateUserSchema }), async (req, res, next) => {
  try {
    const data = req.body;
    const user = await prisma.user.create({
      data: {
        email: data.email.toLowerCase().trim(),
        name: data.name,
        passwordHash: await bcrypt2.hash(data.password, 12),
        role: data.role,
        language: data.language,
        maxDiscountPct: data.maxDiscountPct
      },
      select: userShape
    });
    await audit("CREATE", "users", user.id, void 0, user);
    res.status(201).json({ user });
  } catch (err2) {
    next(err2);
  }
});
var UpdateUserSchema = z3.object({
  name: z3.string().min(1).max(100).optional(),
  role: z3.enum(["ADMIN", "STAFF", "ACCOUNTANT"]).optional(),
  language: z3.enum(["EN", "FI"]).optional(),
  active: z3.boolean().optional(),
  maxDiscountPct: z3.number().int().min(0).max(100).optional(),
  password: z3.string().min(8).optional()
});
usersRouter.put(
  "/:id",
  validate({ params: z3.object({ id: z3.coerce.number().int() }), body: UpdateUserSchema }),
  async (req, res, next) => {
    try {
      const id = req.params.id;
      const data = req.body;
      const before = await prisma.user.findUnique({ where: { id }, select: userShape });
      if (!before) throw notFound("User");
      if (before.id === req.user.id && data.active === false) {
        throw new AppError(400, "CANT_DEACTIVATE_SELF", "You cannot deactivate your own account");
      }
      const user = await prisma.user.update({
        where: { id },
        data: {
          name: data.name,
          role: data.role,
          language: data.language,
          active: data.active,
          maxDiscountPct: data.maxDiscountPct,
          ...data.password ? { passwordHash: await bcrypt2.hash(data.password, 12) } : {}
        },
        select: userShape
      });
      if (data.active === false || data.password) {
        await prisma.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: /* @__PURE__ */ new Date() }
        });
      }
      invalidateUserCache(id);
      await audit("UPDATE", "users", id, before, user);
      res.json({ user });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/settings/router.ts
import { Router as Router3 } from "express";
import { z as z4 } from "zod";
init_settings();
init_errors();
var settingsRouter = Router3();
settingsRouter.get("/app", requireAuth(), async (_req, res, next) => {
  try {
    const all = await getAllSettings();
    const visible = Object.fromEntries(
      Object.entries(all).filter(([k]) => !SECRET_SETTING_KEYS.has(k))
    );
    res.json({ settings: visible });
  } catch (err2) {
    next(err2);
  }
});
settingsRouter.get("/", requireAuth("ADMIN"), async (_req, res, next) => {
  try {
    res.json({ settings: await getAllSettings() });
  } catch (err2) {
    next(err2);
  }
});
var KNOWN_KEYS = [
  "company",
  // { name, oldName, businessId, vatNumber, address, postalCode, city, country, phone, email, iban, bic, logoDataUrl }
  "invoice",
  // { numberingPrefix, termsDaysDefault, lateInterestTextEn, lateInterestTextFi, footerEn, footerFi, thermalWidthMm }
  "vatDefaults",
  // { byHolder: { "Company Account": true, Cash: false, ... }, warningText }
  "cash",
  // { alertAfterDays }
  "units",
  // { subtractRepairPartsFromPayback }
  "pnl",
  // { countUnitPurchasesAsCost, allocateSharedCostsByRevenue, partnerPayableForPersonalSpend }
  "whatsapp.allowedNumbers",
  // ["+3584...", ...]
  "whatsapp",
  // { dailySummary: boolean, groupFeatureFlag: boolean }
  "googleSheets",
  // { enabled, sheetId }
  "smtp",
  // { host, port, secure, user, pass, from }
  "pos"
  // { receiptWidthMm: 58|80, askCustomer: boolean }
];
settingsRouter.put(
  "/:key",
  requireAuth("ADMIN"),
  validate({ params: z4.object({ key: z4.string() }), body: z4.object({ value: z4.unknown() }) }),
  async (req, res, next) => {
    try {
      const key = req.params.key;
      if (!KNOWN_KEYS.includes(key)) {
        throw new AppError(400, "UNKNOWN_SETTING", `Unknown setting key "${key}"`);
      }
      await setSetting(key, req.body.value);
      res.json({ key, value: await getSetting(key, null) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/lookups/router.ts
init_db();
import { Router as Router4 } from "express";
init_settings();
var lookupsRouter = Router4();
lookupsRouter.get("/", requireAuth(), async (_req, res, next) => {
  try {
    const [models, holders, methods, expenseCategories, unitPrefixes, vatRates, taxRates] = await Promise.all([
      prisma.businessModel.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
      prisma.moneyHolder.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
      prisma.paymentMethod.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
      prisma.expenseCategory.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
      prisma.unitPrefix.findMany({ where: { active: true }, orderBy: { prefix: "asc" } }),
      prisma.vatRate.findMany({ orderBy: [{ validFrom: "desc" }] }),
      prisma.taxRate.findMany({ orderBy: { validFrom: "desc" } })
    ]);
    const vatDefaults = await getSetting("vatDefaults", {
      byHolder: {}
    });
    res.json({
      models,
      holders,
      methods,
      expenseCategories,
      unitPrefixes,
      vatRates: vatRates.map((r) => ({ ...r, validFrom: r.validFrom.toISOString().slice(0, 10) })),
      taxRates: taxRates.map((r) => ({ ...r, validFrom: r.validFrom.toISOString().slice(0, 10) })),
      vatDefaults
    });
  } catch (err2) {
    next(err2);
  }
});

// src/modules/vocab/router.ts
init_db();
init_errors();
import { Router as Router5 } from "express";
import { z as z5 } from "zod";
init_audit();
var vocabRouter = Router5();
vocabRouter.use(requireAuth("ADMIN"));
var idParam = z5.object({ id: z5.coerce.number().int() });
var ModelSchema = z5.object({
  code: z5.string().min(2).max(40).regex(/^[A-Z0-9_]+$/, "Use capital letters, numbers, underscore"),
  nameEn: z5.string().min(1).max(80),
  nameFi: z5.string().min(1).max(80),
  color: z5.string().max(20).nullish(),
  sortOrder: z5.number().int().default(0),
  active: z5.boolean().default(true)
});
vocabRouter.get("/models", async (_req, res, next) => {
  try {
    res.json({ models: await prisma.businessModel.findMany({ orderBy: { sortOrder: "asc" } }) });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.post("/models", validate({ body: ModelSchema }), async (req, res, next) => {
  try {
    const model = await prisma.businessModel.create({ data: req.body });
    await audit("CREATE", "models", model.id, void 0, model);
    res.status(201).json({ model });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.put(
  "/models/:id",
  validate({ params: idParam, body: ModelSchema.partial().omit({ code: true }) }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const before = await prisma.businessModel.findUnique({ where: { id } });
      if (!before) throw notFound("Model");
      const model = await prisma.businessModel.update({ where: { id }, data: req.body });
      await audit("UPDATE", "models", id, before, model);
      res.json({ model });
    } catch (err2) {
      next(err2);
    }
  }
);
var HolderSchema = z5.object({
  name: z5.string().min(1).max(60),
  kind: z5.enum(["PARTNER", "COMPANY", "CASHBOX", "OTHER"]).default("OTHER"),
  sortOrder: z5.number().int().default(0),
  active: z5.boolean().default(true)
});
vocabRouter.get("/holders", async (_req, res, next) => {
  try {
    res.json({ holders: await prisma.moneyHolder.findMany({ orderBy: { sortOrder: "asc" } }) });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.post("/holders", validate({ body: HolderSchema }), async (req, res, next) => {
  try {
    const holder = await prisma.moneyHolder.create({ data: req.body });
    await audit("CREATE", "money_holders", holder.id, void 0, holder);
    res.status(201).json({ holder });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.put("/holders/:id", validate({ params: idParam, body: HolderSchema.partial() }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const before = await prisma.moneyHolder.findUnique({ where: { id } });
    if (!before) throw notFound("Money holder");
    const holder = await prisma.moneyHolder.update({ where: { id }, data: req.body });
    await audit("UPDATE", "money_holders", id, before, holder);
    res.json({ holder });
  } catch (err2) {
    next(err2);
  }
});
var MethodSchema = z5.object({
  name: z5.string().min(1).max(60),
  nameFi: z5.string().max(60).nullish(),
  defaultVatInvoice: z5.boolean().default(false),
  sortOrder: z5.number().int().default(0),
  active: z5.boolean().default(true)
});
vocabRouter.get("/methods", async (_req, res, next) => {
  try {
    res.json({ methods: await prisma.paymentMethod.findMany({ orderBy: { sortOrder: "asc" } }) });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.post("/methods", validate({ body: MethodSchema }), async (req, res, next) => {
  try {
    const method = await prisma.paymentMethod.create({ data: req.body });
    await audit("CREATE", "payment_methods", method.id, void 0, method);
    res.status(201).json({ method });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.put("/methods/:id", validate({ params: idParam, body: MethodSchema.partial() }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const before = await prisma.paymentMethod.findUnique({ where: { id } });
    if (!before) throw notFound("Payment method");
    const method = await prisma.paymentMethod.update({ where: { id }, data: req.body });
    await audit("UPDATE", "payment_methods", id, before, method);
    res.json({ method });
  } catch (err2) {
    next(err2);
  }
});
var CategorySchema = z5.object({
  nameEn: z5.string().min(1).max(80),
  nameFi: z5.string().max(80).nullish(),
  sortOrder: z5.number().int().default(0),
  active: z5.boolean().default(true)
});
vocabRouter.get("/expense-categories", async (_req, res, next) => {
  try {
    res.json({
      categories: await prisma.expenseCategory.findMany({ orderBy: { sortOrder: "asc" } })
    });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.post("/expense-categories", validate({ body: CategorySchema }), async (req, res, next) => {
  try {
    const category = await prisma.expenseCategory.create({
      data: req.body
    });
    await audit("CREATE", "expense_categories", category.id, void 0, category);
    res.status(201).json({ category });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.put(
  "/expense-categories/:id",
  validate({ params: idParam, body: CategorySchema.partial() }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const before = await prisma.expenseCategory.findUnique({ where: { id } });
      if (!before) throw notFound("Expense category");
      const category = await prisma.expenseCategory.update({ where: { id }, data: req.body });
      await audit("UPDATE", "expense_categories", id, before, category);
      res.json({ category });
    } catch (err2) {
      next(err2);
    }
  }
);
var PrefixSchema = z5.object({
  prefix: z5.string().min(1).max(10).regex(/^[A-Z0-9]+$/, "Capital letters and numbers only"),
  brandName: z5.string().min(1).max(80),
  active: z5.boolean().default(true)
});
vocabRouter.get("/unit-prefixes", async (_req, res, next) => {
  try {
    res.json({ prefixes: await prisma.unitPrefix.findMany({ orderBy: { prefix: "asc" } }) });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.post("/unit-prefixes", validate({ body: PrefixSchema }), async (req, res, next) => {
  try {
    const prefix = await prisma.unitPrefix.create({ data: req.body });
    await audit("CREATE", "unit_prefixes", prefix.id, void 0, prefix);
    res.status(201).json({ prefix });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.put("/unit-prefixes/:id", validate({ params: idParam, body: PrefixSchema.partial() }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const before = await prisma.unitPrefix.findUnique({ where: { id } });
    if (!before) throw notFound("Unit prefix");
    const prefix = await prisma.unitPrefix.update({ where: { id }, data: req.body });
    await audit("UPDATE", "unit_prefixes", id, before, prefix);
    res.json({ prefix });
  } catch (err2) {
    next(err2);
  }
});
var VatRateSchema = z5.object({
  rateBp: z5.number().int().min(0).max(1e4),
  validFrom: z5.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  label: z5.string().max(80).nullish(),
  isDefault: z5.boolean().default(true)
});
vocabRouter.get("/vat-rates", async (_req, res, next) => {
  try {
    const rates = await prisma.vatRate.findMany({ orderBy: [{ isDefault: "desc" }, { validFrom: "desc" }] });
    res.json({ rates: rates.map((r) => ({ ...r, validFrom: r.validFrom.toISOString().slice(0, 10) })) });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.post("/vat-rates", validate({ body: VatRateSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const rate = await prisma.vatRate.create({
      data: { ...body, validFrom: /* @__PURE__ */ new Date(`${body.validFrom}T00:00:00Z`) }
    });
    await audit("CREATE", "vat_rates", rate.id, void 0, rate);
    res.status(201).json({ rate });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.delete("/vat-rates/:id", validate({ params: idParam }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const before = await prisma.vatRate.findUnique({ where: { id } });
    if (!before) throw notFound("VAT rate");
    const used = await prisma.entry.count({ where: { vatRateBp: before.rateBp } });
    if (used > 0) throw new AppError(409, "RATE_IN_USE", "This rate is used by existing entries; add a new rate with a later valid-from date instead");
    await prisma.vatRate.delete({ where: { id } });
    await audit("DELETE", "vat_rates", id, before);
    res.json({ ok: true });
  } catch (err2) {
    next(err2);
  }
});
var TaxRateSchema = z5.object({
  rateBp: z5.number().int().min(0).max(1e4),
  validFrom: z5.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});
vocabRouter.get("/tax-rates", async (_req, res, next) => {
  try {
    const rates = await prisma.taxRate.findMany({ orderBy: { validFrom: "desc" } });
    res.json({ rates: rates.map((r) => ({ ...r, validFrom: r.validFrom.toISOString().slice(0, 10) })) });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.post("/tax-rates", validate({ body: TaxRateSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const rate = await prisma.taxRate.create({
      data: { rateBp: body.rateBp, validFrom: /* @__PURE__ */ new Date(`${body.validFrom}T00:00:00Z`) }
    });
    await audit("CREATE", "tax_rates", rate.id, void 0, rate);
    res.status(201).json({ rate });
  } catch (err2) {
    next(err2);
  }
});
var SalarySchema = z5.object({
  holderId: z5.number().int(),
  monthlyCents: z5.number().int().min(0),
  validFrom: z5.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z5.string().max(200).nullish()
});
vocabRouter.get("/salaries", async (_req, res, next) => {
  try {
    const salaries = await prisma.salary.findMany({
      include: { holder: true },
      orderBy: [{ holderId: "asc" }, { validFrom: "desc" }]
    });
    res.json({
      salaries: salaries.map((s) => ({ ...s, validFrom: s.validFrom.toISOString().slice(0, 10) }))
    });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.post("/salaries", validate({ body: SalarySchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const holder = await prisma.moneyHolder.findUnique({ where: { id: body.holderId } });
    if (!holder || holder.kind !== "PARTNER") {
      throw new AppError(400, "NOT_A_PARTNER", "Salaries can only be set for partners");
    }
    const salary = await prisma.salary.create({
      data: { ...body, validFrom: /* @__PURE__ */ new Date(`${body.validFrom}T00:00:00Z`) }
    });
    await audit("CREATE", "salaries", salary.id, void 0, salary);
    res.status(201).json({ salary });
  } catch (err2) {
    next(err2);
  }
});
vocabRouter.delete("/salaries/:id", validate({ params: idParam }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const before = await prisma.salary.findUnique({ where: { id } });
    if (!before) throw notFound("Salary");
    await prisma.salary.delete({ where: { id } });
    await audit("DELETE", "salaries", id, before);
    res.json({ ok: true });
  } catch (err2) {
    next(err2);
  }
});

// src/modules/units/router.ts
init_src();
init_db();
init_errors();
import { Router as Router6 } from "express";
init_audit();
init_entries();

// src/modules/units/schemas.ts
import { z as z6 } from "zod";
var isoDate = z6.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine((d) => {
  const dt = /* @__PURE__ */ new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === d;
}, "Not a real calendar date");
var UNIT_CATEGORIES2 = ["E_SCOOTER", "E_BIKE", "MOPED"];
var UNIT_STATUSES = [
  "AVAILABLE",
  "ON_RENT",
  "WAITING_PARTS",
  "IN_REPAIR",
  "SOLD",
  "DISPOSED"
];
var idParam2 = z6.object({ id: z6.coerce.number().int().positive() });
var boolQuery = z6.union([z6.boolean(), z6.string()]).optional().transform((v) => v === true || v === "true" || v === "1");
var ListQuerySchema = z6.object({
  status: z6.enum(UNIT_STATUSES).optional(),
  category: z6.enum(UNIT_CATEGORIES2).optional(),
  q: z6.string().trim().max(100).optional(),
  includeInactive: boolQuery,
  page: z6.coerce.number().int().min(1).default(1),
  pageSize: z6.coerce.number().int().min(1).max(200).default(50)
});
var cents = z6.number().int().min(0).max(2e9);
var UnitBodySchema = z6.object({
  brand: z6.string().trim().min(1).max(80),
  modelName: z6.string().trim().max(80).nullish(),
  category: z6.enum(UNIT_CATEGORIES2),
  inclusions: z6.string().trim().max(300).nullish(),
  purchaseDate: isoDate.nullish(),
  sellerName: z6.string().trim().max(120).nullish(),
  purchaseCents: cents.nullish(),
  ownerId: z6.number().int().positive().nullish(),
  paidById: z6.number().int().positive().nullish(),
  status: z6.enum(UNIT_STATUSES).optional(),
  notes: z6.string().trim().max(2e3).nullish(),
  codeOverride: z6.string().trim().min(2).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'Code may contain letters, numbers, ". _ -"').nullish()
});
var UnitCreateSchema = UnitBodySchema;
var UnitUpdateSchema = UnitBodySchema.partial();
var SellSchema = z6.object({
  soldCents: cents,
  soldDate: isoDate,
  buyerCustomerId: z6.number().int().positive().nullish(),
  buyerName: z6.string().trim().max(120).nullish(),
  receivedById: z6.number().int().positive(),
  paymentMethodId: z6.number().int().positive().nullish(),
  vatInvoice: z6.boolean().optional()
});
var VoidSchema = z6.object({ reason: z6.string().trim().min(1).max(500) });

// src/modules/units/service.ts
init_src();
init_db();
init_errors();
init_context();
init_settings();
import { Prisma as Prisma2 } from "@prisma/client";
var DRAFT_REVIEW_REASON = "Purchase date missing \xE2\u20AC\u201D ID provisional";
var DRAFT_CODE_RE = /-DRAFT\d*$/;
function toIsoDate(d) {
  return d ? d.toISOString().slice(0, 10) : null;
}
function isDraftCode(code) {
  return DRAFT_CODE_RE.test(code);
}
async function subtractPartsFromPayback() {
  const setting = await getSetting("units", {
    subtractRepairPartsFromPayback: false
  });
  return setting.subtractRepairPartsFromPayback === true;
}
async function collectUnitTotals(unitIds) {
  const totals = /* @__PURE__ */ new Map();
  for (const id of unitIds) totals.set(id, { earnedCents: 0, partsCents: 0 });
  if (unitIds.length === 0) return totals;
  const earned = await prisma.entry.groupBy({
    by: ["unitId"],
    where: {
      unitId: { in: unitIds },
      status: "ACTIVE",
      model: { isNot: { code: "UNIT_SALES" } }
    },
    _sum: { netCents: true }
  });
  for (const row of earned) {
    if (row.unitId === null) continue;
    const t2 = totals.get(row.unitId);
    if (t2) t2.earnedCents = row._sum.netCents ?? 0;
  }
  const movements = await prisma.stockMovement.findMany({
    where: { unitId: { in: unitIds }, type: "REPAIR_USE" },
    select: {
      unitId: true,
      qty: true,
      unitCostCents: true,
      product: { select: { costCents: true } }
    }
  });
  for (const m of movements) {
    if (m.unitId === null) continue;
    const t2 = totals.get(m.unitId);
    if (!t2) continue;
    const costPerPiece = m.unitCostCents ?? m.product.costCents ?? 0;
    t2.partsCents += Math.abs(m.qty) * costPerPiece;
  }
  return totals;
}
async function computeFinancials(units) {
  const totals = await collectUnitTotals(units.map((u) => u.id));
  const subtractParts = await subtractPartsFromPayback();
  const out = /* @__PURE__ */ new Map();
  for (const u of units) {
    const t2 = totals.get(u.id) ?? { earnedCents: 0, partsCents: 0 };
    const paybackBase = t2.earnedCents - (subtractParts ? t2.partsCents : 0);
    out.set(u.id, {
      earnedCents: t2.earnedCents,
      partsCents: t2.partsCents,
      paybackPct: paybackPct(paybackBase, u.purchaseCents),
      paidBack: isPaidBack(paybackBase, u.purchaseCents),
      remainingCents: remainingToPayback(paybackBase, u.purchaseCents),
      saleProfitCents: u.status === "SOLD" && u.soldCents !== null ? saleProfit(u.soldCents, u.purchaseCents ?? 0) : null,
      lifetimeCents: lifetimeResult({
        earnedCents: t2.earnedCents,
        saleCents: u.soldCents,
        costCents: u.purchaseCents,
        partsCents: t2.partsCents
      })
    });
  }
  return out;
}
function serializeHolder(h) {
  return h ? { id: h.id, name: h.name, kind: h.kind, active: h.active } : null;
}
function serializeUnit(unit, fin) {
  return {
    id: unit.id,
    code: unit.code,
    brand: unit.brand,
    modelName: unit.modelName,
    category: unit.category,
    inclusions: unit.inclusions,
    purchaseDate: toIsoDate(unit.purchaseDate),
    sellerName: unit.sellerName,
    purchaseCents: unit.purchaseCents,
    ownerId: unit.ownerId,
    owner: serializeHolder(unit.owner),
    paidById: unit.paidById,
    paidBy: serializeHolder(unit.paidBy),
    status: unit.status,
    notes: unit.notes,
    legacyName: unit.legacyName,
    soldCents: unit.soldCents,
    soldDate: toIsoDate(unit.soldDate),
    soldToCustomerId: unit.soldToCustomerId,
    needsReview: unit.needsReview,
    reviewReason: unit.reviewReason,
    active: unit.active,
    createdAt: unit.createdAt.toISOString(),
    updatedAt: unit.updatedAt.toISOString(),
    earnedCents: fin.earnedCents,
    partsCents: fin.partsCents,
    paybackPct: fin.paybackPct,
    paidBack: fin.paidBack,
    remainingCents: fin.remainingCents,
    saleProfitCents: fin.saleProfitCents,
    lifetimeCents: fin.lifetimeCents
  };
}
async function resolvePrefix(tx, brand) {
  const prefixes = await tx.unitPrefix.findMany({ where: { active: true } });
  const brandLc = brand.toLowerCase();
  const matches = prefixes.filter((p) => brandLc.includes(p.brandName.toLowerCase()));
  matches.sort(
    (a, b) => b.brandName.length - a.brandName.length || b.prefix.length - a.prefix.length
  );
  if (matches.length > 0) return matches[0].prefix;
  const firstWord = brand.trim().split(/\s+/)[0] ?? "";
  const fallback = firstWord.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  return fallback !== "" ? fallback : "UNIT";
}
async function codeTaken(tx, code, excludeId) {
  const found = await tx.unit.findUnique({ where: { code }, select: { id: true } });
  return found !== null && found.id !== excludeId;
}
async function generateUnitCode(tx, brand, purchaseDate, excludeId) {
  const prefix = await resolvePrefix(tx, brand);
  if (purchaseDate) {
    const base = `${prefix}-${yymmdd(purchaseDate)}`;
    let candidate = base;
    let n2 = 2;
    while (await codeTaken(tx, candidate, excludeId)) {
      candidate = `${base}-${n2}`;
      n2 += 1;
    }
    return { code: candidate, draft: false };
  }
  const draftBase = `${prefix}-DRAFT`;
  const existing = await tx.unit.count({ where: { code: { startsWith: draftBase } } });
  let n = existing + 1;
  while (await codeTaken(tx, `${draftBase}${n}`, excludeId)) n += 1;
  return { code: `${draftBase}${n}`, draft: true };
}
async function syncAutoInvestments(tx, unit) {
  const deleted = await tx.investment.findMany({
    where: { unitId: unit.id, auto: true, expenseId: null, status: "ACTIVE" }
  });
  if (deleted.length > 0) {
    await tx.investment.updateMany({ where: { id: { in: deleted.map((i) => i.id) } }, data: { status: "VOID" } });
  }
  let created = null;
  if (unit.paidById !== null && unit.purchaseCents !== null && unit.purchaseCents > 0) {
    const holder = await tx.moneyHolder.findUnique({ where: { id: unit.paidById } });
    if (holder && holder.kind === "PARTNER") {
      created = await tx.investment.create({
        data: {
          date: unit.purchaseDate ?? /* @__PURE__ */ new Date(`${todayInHelsinki()}T00:00:00Z`),
          holderId: unit.paidById,
          category: "UNITS",
          amountCents: unit.purchaseCents,
          unitId: unit.id,
          auto: true,
          source: "WEB",
          createdById: currentUserId() ?? null
        }
      });
    }
  }
  return { deleted, created };
}
function isUniqueCodeViolation(err2) {
  if (!(err2 instanceof Prisma2.PrismaClientKnownRequestError) || err2.code !== "P2002") return false;
  const target = err2.meta?.target;
  if (Array.isArray(target)) return target.includes("code");
  if (typeof target === "string") return target.includes("code");
  return true;
}
async function withCodeRetry(hasOverride, fn) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (err2) {
      if (isUniqueCodeViolation(err2)) {
        if (!hasOverride && attempt < 3) continue;
        throw conflict("DUPLICATE", "Unit code is already in use");
      }
      throw err2;
    }
  }
}
async function createUnit(input) {
  return withCodeRetry(
    input.codeOverride != null,
    () => prisma.$transaction(async (tx) => {
      const missingDate = input.purchaseDate == null;
      const code = input.codeOverride != null ? input.codeOverride : (await generateUnitCode(tx, input.brand, input.purchaseDate ?? null)).code;
      const unit = await tx.unit.create({
        data: {
          code,
          brand: input.brand,
          modelName: input.modelName ?? null,
          category: input.category,
          inclusions: input.inclusions ?? null,
          purchaseDate: input.purchaseDate ? /* @__PURE__ */ new Date(`${input.purchaseDate}T00:00:00Z`) : null,
          sellerName: input.sellerName ?? null,
          purchaseCents: input.purchaseCents ?? null,
          ownerId: input.ownerId ?? null,
          paidById: input.paidById ?? null,
          status: input.status ?? "AVAILABLE",
          notes: input.notes ?? null,
          needsReview: missingDate,
          reviewReason: missingDate ? DRAFT_REVIEW_REASON : null
        },
        include: { owner: true, paidBy: true }
      });
      const { created } = await syncAutoInvestments(tx, unit);
      return { unit, investment: created };
    })
  );
}
async function updateUnit(before, input) {
  return withCodeRetry(
    input.codeOverride != null,
    () => prisma.$transaction(async (tx) => {
      const data = {};
      if (input.brand !== void 0) data.brand = input.brand;
      if (input.modelName !== void 0) data.modelName = input.modelName;
      if (input.category !== void 0) data.category = input.category;
      if (input.inclusions !== void 0) data.inclusions = input.inclusions;
      if (input.sellerName !== void 0) data.sellerName = input.sellerName;
      if (input.purchaseCents !== void 0) data.purchaseCents = input.purchaseCents;
      if (input.ownerId !== void 0) data.ownerId = input.ownerId;
      if (input.paidById !== void 0) data.paidById = input.paidById;
      if (input.status !== void 0) data.status = input.status;
      if (input.notes !== void 0) data.notes = input.notes;
      if (input.purchaseDate !== void 0) {
        data.purchaseDate = input.purchaseDate ? /* @__PURE__ */ new Date(`${input.purchaseDate}T00:00:00Z`) : null;
      }
      if (input.codeOverride != null) {
        data.code = input.codeOverride;
      } else if (input.purchaseDate != null && isDraftCode(before.code)) {
        const gen = await generateUnitCode(
          tx,
          input.brand ?? before.brand,
          input.purchaseDate,
          before.id
        );
        data.code = gen.code;
      }
      const effectiveDate = input.purchaseDate !== void 0 ? input.purchaseDate ?? null : toIsoDate(before.purchaseDate);
      if (effectiveDate !== null && before.reviewReason === DRAFT_REVIEW_REASON) {
        data.needsReview = false;
        data.reviewReason = null;
      }
      const unit = await tx.unit.update({
        where: { id: before.id },
        data,
        include: { owner: true, paidBy: true }
      });
      const purchaseChanged = input.purchaseCents !== void 0 && (input.purchaseCents ?? null) !== before.purchaseCents || input.paidById !== void 0 && (input.paidById ?? null) !== before.paidById || input.purchaseDate !== void 0 && (input.purchaseDate ?? null) !== toIsoDate(before.purchaseDate);
      let deletedInvestments = [];
      let createdInvestment = null;
      if (purchaseChanged) {
        const sync = await syncAutoInvestments(tx, unit);
        deletedInvestments = sync.deleted;
        createdInvestment = sync.created;
      }
      return { unit, deletedInvestments, createdInvestment };
    })
  );
}

// src/modules/units/router.ts
var unitsRouter = Router6();
var readRoles = requireAuth("ADMIN", "STAFF", "ACCOUNTANT");
var writeRoles = requireAuth("ADMIN", "STAFF");
async function assertHolderExists(id, field) {
  if (id == null) return;
  const holder = await prisma.moneyHolder.findUnique({ where: { id } });
  if (!holder) throw badRequest("BAD_HOLDER", `Money holder for "${field}" not found`);
}
async function assertPaymentMethodExists(id) {
  if (id == null) return;
  const method = await prisma.paymentMethod.findUnique({ where: { id } });
  if (!method) throw badRequest("BAD_PAYMENT_METHOD", "Payment method not found");
}
unitsRouter.get("/", readRoles, validate({ query: ListQuerySchema }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (!query.includeInactive) where.active = true;
    if (query.status) where.status = query.status;
    if (query.category) where.category = query.category;
    if (query.q) {
      where.OR = [
        { code: { contains: query.q } },
        { brand: { contains: query.q } },
        { modelName: { contains: query.q } },
        { legacyName: { contains: query.q } },
        { sellerName: { contains: query.q } }
      ];
    }
    const [total, units] = await Promise.all([
      prisma.unit.count({ where }),
      prisma.unit.findMany({
        where,
        include: { owner: true, paidBy: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize
      })
    ]);
    const financials = await computeFinancials(units);
    res.json({
      units: units.map((u) => serializeUnit(u, financials.get(u.id))),
      total,
      page: query.page,
      pageSize: query.pageSize
    });
  } catch (err2) {
    next(err2);
  }
});
unitsRouter.get("/compare", readRoles, async (_req, res, next) => {
  try {
    const units = await prisma.unit.findMany({
      where: { active: true },
      select: { id: true, category: true, status: true, purchaseCents: true, soldCents: true }
    });
    const totals = await collectUnitTotals(units.map((u) => u.id));
    const subtractParts = await subtractPartsFromPayback();
    const byCat = /* @__PURE__ */ new Map();
    for (const u of units) {
      const row = byCat.get(u.category) ?? { unitCount: 0, costCents: 0, earnedCents: 0, paybackBaseCents: 0 };
      const t2 = totals.get(u.id) ?? { earnedCents: 0, partsCents: 0 };
      row.unitCount += 1;
      row.costCents += u.purchaseCents ?? 0;
      row.earnedCents += t2.earnedCents;
      row.paybackBaseCents += t2.earnedCents - (subtractParts ? t2.partsCents : 0);
      byCat.set(u.category, row);
    }
    const byCategory = UNIT_CATEGORIES2.filter((c) => byCat.has(c)).map((category) => {
      const row = byCat.get(category);
      return {
        category,
        unitCount: row.unitCount,
        costCents: row.costCents,
        earnedCents: row.earnedCents,
        paybackPct: paybackPct(row.paybackBaseCents, row.costCents > 0 ? row.costCents : null)
      };
    });
    res.json({ byCategory });
  } catch (err2) {
    next(err2);
  }
});
unitsRouter.get("/:id", readRoles, validate({ params: idParam2 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const unit = await prisma.unit.findUnique({
      where: { id },
      include: {
        owner: true,
        paidBy: true,
        soldToCustomer: { select: { id: true, name: true } },
        entries: {
          orderBy: [{ entryDate: "desc" }, { id: "desc" }],
          take: 20,
          include: {
            model: { select: { id: true, code: true, nameEn: true, nameFi: true } },
            customer: { select: { id: true, name: true } },
            paymentMethod: { select: { id: true, name: true } },
            receivedBy: { select: { id: true, name: true } }
          }
        },
        attachments: {
          select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true },
          orderBy: { id: "desc" }
        }
      }
    });
    if (!unit) throw notFound("Unit");
    const financials = await computeFinancials([unit]);
    res.json({
      unit: {
        ...serializeUnit(unit, financials.get(id)),
        soldToCustomer: unit.soldToCustomer,
        entries: unit.entries.map((e) => ({ ...e, entryDate: toIsoDate(e.entryDate) })),
        attachments: unit.attachments
      }
    });
  } catch (err2) {
    next(err2);
  }
});
unitsRouter.post("/", writeRoles, validate({ body: UnitCreateSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    await assertHolderExists(body.ownerId, "ownerId");
    await assertHolderExists(body.paidById, "paidById");
    if (body.codeOverride != null) {
      const clash = await prisma.unit.findUnique({ where: { code: body.codeOverride } });
      if (clash) throw conflict("DUPLICATE", `Unit code "${body.codeOverride}" is already in use`);
    }
    const { unit, investment } = await createUnit(body);
    await audit("CREATE", "units", unit.id, void 0, unit);
    if (investment) await audit("CREATE", "investments", investment.id, void 0, investment);
    const financials = await computeFinancials([unit]);
    res.status(201).json({ unit: serializeUnit(unit, financials.get(unit.id)) });
  } catch (err2) {
    next(err2);
  }
});
unitsRouter.put(
  "/:id",
  writeRoles,
  validate({ params: idParam2, body: UnitUpdateSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await prisma.unit.findUnique({ where: { id } });
      if (!before) throw notFound("Unit");
      await assertHolderExists(body.ownerId, "ownerId");
      await assertHolderExists(body.paidById, "paidById");
      if (body.codeOverride != null && body.codeOverride !== before.code) {
        const clash = await prisma.unit.findUnique({ where: { code: body.codeOverride } });
        if (clash && clash.id !== id) {
          throw conflict("DUPLICATE", `Unit code "${body.codeOverride}" is already in use`);
        }
      }
      const { unit, deletedInvestments, createdInvestment } = await updateUnit(before, body);
      await audit("UPDATE", "units", id, before, unit);
      for (const inv of deletedInvestments) await audit("DELETE", "investments", inv.id, inv);
      if (createdInvestment) {
        await audit("CREATE", "investments", createdInvestment.id, void 0, createdInvestment);
      }
      const financials = await computeFinancials([unit]);
      res.json({ unit: serializeUnit(unit, financials.get(id)) });
    } catch (err2) {
      next(err2);
    }
  }
);
unitsRouter.post(
  "/:id/sell",
  writeRoles,
  validate({ params: idParam2, body: SellSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await prisma.unit.findUnique({ where: { id } });
      if (!before) throw notFound("Unit");
      if (!before.active) throw conflict("UNIT_INACTIVE", "Unit is archived");
      if (before.status === "SOLD") throw conflict("ALREADY_SOLD", "Unit is already sold");
      await assertHolderExists(body.receivedById, "receivedById");
      await assertPaymentMethodExists(body.paymentMethodId);
      const model = await prisma.businessModel.findUnique({ where: { code: "UNIT_SALES" } });
      if (!model) throw new AppError(500, "MODEL_MISSING", "Business model UNIT_SALES is not configured");
      const vatInvoice = body.vatInvoice ?? await defaultVatInvoice(body.receivedById, body.paymentMethodId ?? null);
      const vatRateBp = await vatRateOn(body.soldDate);
      const { unit, entry } = await prisma.$transaction(async (tx) => {
        const createdEntry = await createEntry(tx, {
          entryDate: body.soldDate,
          modelId: model.id,
          unitId: id,
          customerId: body.buyerCustomerId ?? null,
          customerName: body.buyerName ?? null,
          description: `Unit ${before.code} sold`,
          grossBeforeDiscountCents: body.soldCents,
          vatInvoice,
          vatRateBp,
          paymentStatus: "PAID",
          paymentMethodId: body.paymentMethodId ?? null,
          receivedById: body.receivedById,
          source: "WEB"
        });
        const updatedUnit = await tx.unit.update({
          where: { id },
          data: {
            status: "SOLD",
            soldCents: body.soldCents,
            soldDate: /* @__PURE__ */ new Date(`${body.soldDate}T00:00:00Z`),
            soldToCustomerId: body.buyerCustomerId ?? null
          },
          include: { owner: true, paidBy: true }
        });
        return { unit: updatedUnit, entry: createdEntry };
      });
      await audit("UPDATE", "units", id, before, unit);
      await audit("CREATE", "entries", entry.id, void 0, entry);
      const financials = await computeFinancials([unit]);
      const serialized = serializeUnit(unit, financials.get(id));
      res.json({
        unit: serialized,
        entry: { ...entry, entryDate: toIsoDate(entry.entryDate) },
        saleProfitCents: serialized.saleProfitCents
      });
    } catch (err2) {
      next(err2);
    }
  }
);
unitsRouter.post(
  "/:id/void",
  requireAuth("ADMIN"),
  validate({ params: idParam2, body: VoidSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const before = await prisma.unit.findUnique({
        where: { id },
        include: { owner: true, paidBy: true }
      });
      if (!before) throw notFound("Unit");
      if (!before.active) {
        const financials2 = await computeFinancials([before]);
        res.json({ unit: serializeUnit(before, financials2.get(id)) });
        return;
      }
      const unit = await prisma.unit.update({
        where: { id },
        data: { active: false },
        include: { owner: true, paidBy: true }
      });
      await audit("VOID", "units", id, before, { ...unit, voidReason: reason });
      const financials = await computeFinancials([unit]);
      res.json({ unit: serializeUnit(unit, financials.get(id)) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/customers/router.ts
init_src();
init_db();
init_errors();
import { Router as Router7 } from "express";
init_audit();

// src/modules/customers/schemas.ts
import { z as z7 } from "zod";
var emptyToNull = (value) => typeof value === "string" && value.trim() === "" ? null : value;
var optionalText = (max) => z7.preprocess(emptyToNull, z7.string().trim().min(1).max(max).nullable()).optional();
var CustomerIdParam = z7.object({ id: z7.coerce.number().int().positive() });
var ListCustomersQuery = z7.object({
  /** Case-insensitive search across name, email and businessId. */
  q: z7.preprocess(emptyToNull, z7.string().trim().max(200).nullable()).optional(),
  type: z7.enum(["INDIVIDUAL", "BUSINESS"]).optional(),
  /** Tri-state: 'true' → archived only, 'false' → active only, absent → everyone. */
  archived: z7.enum(["true", "false"]).optional(),
  page: z7.coerce.number().int().min(1).default(1),
  /** Capped at 200 (clamped, not rejected) per the list conventions. */
  pageSize: z7.coerce.number().int().min(1).default(50).transform((v) => Math.min(v, 200))
});
var CreateCustomerSchema = z7.object({
  type: z7.enum(["INDIVIDUAL", "BUSINESS"]),
  name: z7.string().trim().min(1, "Name is required").max(200),
  /** Y-tunnus. Checked warn-level with shared isValidBusinessId — never rejected here. */
  businessId: optionalText(40),
  email: z7.preprocess(emptyToNull, z7.string().trim().email("Invalid email address").max(200).nullable()).optional(),
  /** Personal data (GDPR) — stored for everyone, returned to admins only. */
  phone: optionalText(40),
  address: optionalText(300),
  postalCode: optionalText(20),
  city: optionalText(100),
  /** Column is NOT NULL (default 'FI'): '' or missing leaves the stored/default value. */
  country: z7.preprocess(
    emptyToNull,
    z7.string().trim().regex(/^[A-Za-z]{2}$/, "Use a 2-letter ISO country code, e.g. FI").transform((s) => s.toUpperCase()).nullable()
  ).transform((v) => v ?? void 0).optional(),
  language: z7.enum(["EN", "FI"]).optional(),
  notes: optionalText(2e3)
});
var UpdateCustomerSchema = CreateCustomerSchema.partial();
var ArchiveSchema = z7.object({ archived: z7.boolean() });

// src/modules/customers/service.ts
init_src();
init_db();
init_balances();
var isoDate2 = (d) => d.toISOString().slice(0, 10);
var isoDateOrNull = (d) => d ? isoDate2(d) : null;
function serializeCustomer(customer, role) {
  const { phone, ...rest } = customer;
  if (role === "ADMIN") return { ...rest, phone };
  return rest;
}
async function outstandingByCustomerIds(customerIds) {
  if (customerIds.length === 0) return /* @__PURE__ */ new Map();
  const open = await prisma.entry.findMany({
    where: {
      customerId: { in: customerIds },
      status: "ACTIVE",
      paymentStatus: { in: [...OPEN_STATUSES] }
    },
    select: { id: true, customerId: true, grossCents: true, paymentStatus: true }
  });
  const map = /* @__PURE__ */ new Map();
  for (const e of await withBalances(open)) {
    if (e.customerId !== null)
      map.set(e.customerId, (map.get(e.customerId) ?? 0) + e.outstandingCents);
  }
  return map;
}
async function customerBalance(customerId) {
  const [models, entries] = await Promise.all([
    prisma.businessModel.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, code: true, nameEn: true, nameFi: true }
    }),
    prisma.entry.findMany({
      where: { customerId, status: "ACTIVE" },
      orderBy: [{ entryDate: "asc" }, { id: "asc" }],
      select: {
        id: true,
        entryDate: true,
        modelId: true,
        description: true,
        grossCents: true,
        paymentStatus: true,
        invoiceId: true,
        saleId: true,
        invoice: { select: { id: true, numberFormatted: true } },
        unit: { select: { code: true } }
      }
    })
  ]);
  const balanced = await withBalances(entries);
  const ALWAYS = /* @__PURE__ */ new Set(["RENTAL", "REPAIR", "SPARE_PARTS", "MISC"]);
  const byModel = models.map((m) => {
    const rows = balanced.filter((e) => e.modelId === m.id);
    return {
      model: m,
      chargedCents: rows.reduce((a, e) => a + e.grossCents, 0),
      receivedCents: rows.reduce((a, e) => a + e.receivedCents, 0),
      owedCents: rows.reduce((a, e) => a + e.outstandingCents, 0),
      items: rows.length
    };
  }).filter((b) => ALWAYS.has(b.model.code) || b.items > 0);
  const modelById = new Map(models.map((m) => [m.id, m]));
  const openItems = balanced.filter((e) => e.outstandingCents > 0).map((e) => ({
    entryId: e.id,
    date: isoDate2(e.entryDate),
    model: modelById.get(e.modelId) ?? null,
    description: e.description,
    unitCode: e.unit?.code ?? null,
    grossCents: e.grossCents,
    receivedCents: e.receivedCents,
    owedCents: e.outstandingCents,
    paymentStatus: e.paymentStatus,
    // where "Record payment" goes: the invoice owns its payments, a sale cannot take one
    invoice: e.invoice,
    payable: e.saleId === null
  }));
  return {
    byModel,
    openItems,
    totals: {
      chargedCents: byModel.reduce((a, b) => a + b.chargedCents, 0),
      receivedCents: byModel.reduce((a, b) => a + b.receivedCents, 0),
      owedCents: byModel.reduce((a, b) => a + b.owedCents, 0)
    }
  };
}
async function outstandingCentsOf2(customerId) {
  return (await outstandingByCustomerIds([customerId])).get(customerId) ?? 0;
}
function businessIdValidity(type, businessId) {
  if (type !== "BUSINESS" || !businessId) return void 0;
  return isValidBusinessId(businessId);
}

// src/modules/customers/router.ts
var customersRouter = Router7();
customersRouter.use(requireAuth());
var requireWriter = requireAuth("ADMIN", "STAFF");
customersRouter.get("/", validate({ query: ListCustomersQuery }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (query.type) where.type = query.type;
    if (query.archived !== void 0) where.archived = query.archived === "true";
    if (query.q) {
      where.OR = [
        { name: { contains: query.q } },
        { email: { contains: query.q } },
        { businessId: { contains: query.q } }
      ];
    }
    const [total, rows] = await prisma.$transaction([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          _count: {
            select: {
              rentals: { where: { status: "ACTIVE" } },
              // voided rentals don't count
              invoices: true
              // cancelled invoices remain real documents and stay counted
            }
          }
        }
      })
    ]);
    const outstanding = await outstandingByCustomerIds(rows.map((c) => c.id));
    res.json({
      customers: rows.map((row) => {
        const { _count, ...customer } = row;
        return {
          ...serializeCustomer(customer, req.user?.role),
          outstandingCents: outstanding.get(customer.id) ?? 0,
          rentalCount: _count.rentals,
          invoiceCount: _count.invoices
        };
      }),
      total,
      page: query.page,
      pageSize: query.pageSize
    });
  } catch (err2) {
    next(err2);
  }
});
customersRouter.get("/:id", validate({ params: CustomerIdParam }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const [customer, outstandingCents] = await Promise.all([
      prisma.customer.findUnique({
        where: { id },
        include: {
          rentals: {
            orderBy: [{ startDate: "desc" }, { id: "desc" }],
            take: 20,
            select: {
              id: true,
              unit: { select: { id: true, code: true, brand: true } },
              handOverDate: true,
              startDate: true,
              endDate: true,
              periodText: true,
              amountCents: true,
              depositCents: true,
              recurring: true,
              agreementSigned: true,
              notes: true,
              status: true,
              entry: { select: { id: true, paymentStatus: true, vatInvoice: true } }
            }
          },
          invoices: {
            orderBy: [{ issueDate: "desc" }, { id: "desc" }],
            take: 20,
            select: {
              id: true,
              number: true,
              numberFormatted: true,
              issueDate: true,
              dueDate: true,
              status: true,
              referenceNumber: true,
              totalGrossCents: true,
              totalVatCents: true,
              totalNetCents: true,
              paidCents: true
            }
          },
          entries: {
            orderBy: [{ entryDate: "desc" }, { id: "desc" }],
            take: 20,
            select: {
              id: true,
              entryDate: true,
              model: { select: { id: true, code: true, nameEn: true, nameFi: true } },
              unit: { select: { id: true, code: true, brand: true } },
              description: true,
              grossCents: true,
              discountCents: true,
              vatInvoice: true,
              vatRateBp: true,
              vatCents: true,
              netCents: true,
              paymentStatus: true,
              status: true,
              source: true
            }
          }
        }
      }),
      outstandingCentsOf2(id)
    ]);
    if (!customer) throw notFound("Customer");
    const { rentals, invoices, entries, ...plain } = customer;
    const today = todayInHelsinki();
    res.json({
      customer: serializeCustomer(plain, req.user?.role),
      rentals: rentals.map((r) => ({
        ...r,
        handOverDate: isoDateOrNull(r.handOverDate),
        startDate: isoDate2(r.startDate),
        endDate: isoDateOrNull(r.endDate)
      })),
      invoices: invoices.map((inv) => {
        const dueDate = isoDate2(inv.dueDate);
        return {
          ...inv,
          issueDate: isoDate2(inv.issueDate),
          dueDate,
          // OVERDUE is derived, never stored (conventions)
          overdue: (inv.status === "SENT" || inv.status === "PARTIALLY_PAID") && dueDate < today
        };
      }),
      entries: entries.map((e) => ({ ...e, entryDate: isoDate2(e.entryDate) })),
      outstandingCents
    });
  } catch (err2) {
    next(err2);
  }
});
customersRouter.get("/:id/balance", validate({ params: CustomerIdParam }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const exists = await prisma.customer.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw notFound("Customer");
    res.json(await customerBalance(id));
  } catch (err2) {
    next(err2);
  }
});
customersRouter.post("/", requireWriter, validate({ body: CreateCustomerSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const customer = await prisma.customer.create({ data: body });
    await audit("CREATE", "customers", customer.id, void 0, customer);
    res.status(201).json({
      customer: serializeCustomer(customer, req.user?.role),
      // warn-level: present only for BUSINESS customers with a businessId
      // (undefined is dropped from the JSON for everyone else)
      businessIdValid: businessIdValidity(customer.type, customer.businessId)
    });
  } catch (err2) {
    next(err2);
  }
});
customersRouter.put(
  "/:id",
  requireWriter,
  validate({ params: CustomerIdParam, body: UpdateCustomerSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await prisma.customer.findUnique({ where: { id } });
      if (!before) throw notFound("Customer");
      const customer = await prisma.customer.update({ where: { id }, data: body });
      await audit("UPDATE", "customers", id, before, customer);
      res.json({
        customer: serializeCustomer(customer, req.user?.role),
        businessIdValid: businessIdValidity(customer.type, customer.businessId)
      });
    } catch (err2) {
      next(err2);
    }
  }
);
customersRouter.post(
  "/:id/archive",
  requireWriter,
  validate({ params: CustomerIdParam, body: ArchiveSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { archived } = req.body;
      const before = await prisma.customer.findUnique({ where: { id } });
      if (!before) throw notFound("Customer");
      const customer = await prisma.customer.update({ where: { id }, data: { archived } });
      await audit("UPDATE", "customers", id, before, customer);
      res.json({ customer: serializeCustomer(customer, req.user?.role) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/rentals/router.ts
init_db();
init_errors();
import { Router as Router8 } from "express";

// src/modules/rentals/schemas.ts
import { z as z8 } from "zod";
var isoDate3 = z8.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
var PaymentStatusEnum = z8.enum(["PAID", "INVOICED", "PENDING", "NOT_YET_BILLED"]);
var blankToUndefined = (v) => typeof v === "string" && v.trim() === "" ? void 0 : v;
var filter = (schema) => z8.preprocess(blankToUndefined, schema);
var ListRentalsQuery = z8.object({
  status: filter(z8.enum(["ACTIVE", "VOID"]).optional()),
  paymentStatus: filter(PaymentStatusEnum.optional()),
  unitId: filter(z8.coerce.number().int().positive().optional()),
  customerId: filter(z8.coerce.number().int().positive().optional()),
  from: filter(isoDate3.optional()),
  to: filter(isoDate3.optional()),
  q: filter(z8.string().trim().min(1).max(120).optional()),
  page: filter(z8.coerce.number().int().min(1).default(1)),
  pageSize: filter(z8.coerce.number().int().min(1).max(200).default(50))
});
var CreateRentalSchema = z8.object({
  unitId: z8.number().int().positive(),
  customerId: z8.number().int().positive().nullish(),
  customerName: z8.string().trim().min(1).max(120).nullish(),
  handOverDate: isoDate3.nullish(),
  startDate: isoDate3,
  endDate: isoDate3.nullish(),
  periodText: z8.string().trim().min(1).max(60).nullish(),
  /** Rent for the period BEFORE discount (cents). The entry stores gross after discount. */
  amountCents: z8.number().int().min(0).max(1e8),
  depositCents: z8.number().int().min(0).max(1e8).default(0),
  discountCents: z8.number().int().min(0).max(1e8).default(0),
  discountReason: z8.string().trim().max(200).nullish(),
  vatInvoice: z8.boolean().optional(),
  vatRateBp: z8.number().int().min(0).max(1e4).optional(),
  paymentStatus: PaymentStatusEnum,
  paymentMethodId: z8.number().int().positive().nullish(),
  receivedById: z8.number().int().positive().nullish(),
  recurring: z8.boolean().default(false),
  agreementSigned: z8.boolean().default(false),
  notes: z8.string().trim().max(2e3).nullish()
});
var UpdateRentalSchema = CreateRentalSchema.partial();
var VoidRentalSchema = z8.object({ reason: z8.string().trim().min(1).max(500) });
var IdParam = z8.object({ id: z8.coerce.number().int().positive() });

// src/modules/rentals/router.ts
init_service();
var rentalsRouter = Router8();
rentalsRouter.use(requireAuth());
var requireWriter2 = requireAuth("ADMIN", "STAFF");
var toDbDate2 = (iso3) => /* @__PURE__ */ new Date(`${iso3}T00:00:00Z`);
async function loadRentalDetail(id) {
  const rental = await prisma.rental.findUnique({ where: { id }, include: rentalDetailInclude });
  if (!rental) throw notFound("Rental");
  return serializeRentalDetail(rental);
}
rentalsRouter.get("/", validate({ query: ListRentalsQuery }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (query.status) where.status = query.status;
    if (query.paymentStatus) where.entry = { is: { paymentStatus: query.paymentStatus } };
    if (query.unitId) where.unitId = query.unitId;
    if (query.customerId) where.customerId = query.customerId;
    if (query.from || query.to) {
      where.startDate = {
        ...query.from ? { gte: toDbDate2(query.from) } : {},
        ...query.to ? { lte: toDbDate2(query.to) } : {}
      };
    }
    if (query.q) {
      where.OR = [
        { customerName: { contains: query.q } },
        { periodText: { contains: query.q } },
        { notes: { contains: query.q } },
        { unit: { is: { code: { contains: query.q } } } },
        { customer: { is: { name: { contains: query.q } } } }
      ];
    }
    const [total, rows] = await prisma.$transaction([
      prisma.rental.count({ where }),
      prisma.rental.findMany({
        where,
        include: rentalInclude,
        orderBy: [{ startDate: "desc" }, { id: "desc" }],
        // newest first
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize
      })
    ]);
    res.json({
      rentals: rows.map(serializeRental),
      total,
      page: query.page,
      pageSize: query.pageSize
    });
  } catch (err2) {
    next(err2);
  }
});
rentalsRouter.get("/:id", validate({ params: IdParam }), async (req, res, next) => {
  try {
    const { id } = req.params;
    res.json({ rental: await loadRentalDetail(id) });
  } catch (err2) {
    next(err2);
  }
});
rentalsRouter.post("/", requireWriter2, validate({ body: CreateRentalSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const id = await createRental(body, "WEB");
    res.status(201).json({ rental: await loadRentalDetail(id) });
  } catch (err2) {
    next(err2);
  }
});
rentalsRouter.put(
  "/:id",
  requireWriter2,
  validate({ params: IdParam, body: UpdateRentalSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      await updateRental(id, body);
      res.json({ rental: await loadRentalDetail(id) });
    } catch (err2) {
      next(err2);
    }
  }
);
rentalsRouter.post(
  "/:id/generate-next",
  requireWriter2,
  validate({ params: IdParam }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const nextId = await generateNextRental(id, "WEB");
      res.status(201).json({ rental: await loadRentalDetail(nextId) });
    } catch (err2) {
      next(err2);
    }
  }
);
rentalsRouter.post(
  "/:id/void",
  requireWriter2,
  validate({ params: IdParam, body: VoidRentalSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      await voidRental(id, reason);
      res.json({ rental: await loadRentalDetail(id) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/entries/router.ts
init_src();
init_errors();
import { Router as Router9 } from "express";
init_entries();

// src/modules/entries/schemas.ts
import { z as z9 } from "zod";
var isoDate4 = z9.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
var boolParam = z9.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");
var idParam3 = z9.object({ id: z9.coerce.number().int().positive() });
var PAYMENT_STATUS = ["PAID", "INVOICED", "PENDING", "NOT_YET_BILLED"];
var ENTRY_SOURCE = ["POS", "WEB", "WHATSAPP", "IMPORT", "SYSTEM"];
var ListEntriesQuerySchema = z9.object({
  from: isoDate4.optional(),
  to: isoDate4.optional(),
  modelId: z9.coerce.number().int().positive().optional(),
  unitId: z9.coerce.number().int().positive().optional(),
  customerId: z9.coerce.number().int().positive().optional(),
  receivedById: z9.coerce.number().int().positive().optional(),
  paymentStatus: z9.enum(PAYMENT_STATUS).optional(),
  vatInvoice: boolParam.optional(),
  source: z9.enum(ENTRY_SOURCE).optional(),
  needsReview: boolParam.optional(),
  /** Extra (not in the contract line, additive): show only ACTIVE or only VOID rows. */
  status: z9.enum(["ACTIVE", "VOID"]).optional(),
  q: z9.string().trim().max(200).optional(),
  page: z9.coerce.number().int().min(1).default(1),
  pageSize: z9.coerce.number().int().min(1).max(200).default(50)
});
var CreateEntrySchema = z9.object({
  entryDate: isoDate4,
  modelId: z9.number().int().positive(),
  unitId: z9.number().int().positive().nullish(),
  customerId: z9.number().int().positive().nullish(),
  customerName: z9.string().trim().max(200).nullish(),
  description: z9.string().trim().max(2e3).nullish(),
  /** Gross amount BEFORE discount, integer cents (VAT-inclusive when a VAT invoice is issued). */
  grossBeforeDiscountCents: z9.number().int().min(0),
  discountCents: z9.number().int().min(0).default(0),
  discountReason: z9.string().trim().max(200).nullish(),
  /** Default: shared defaultVatInvoice(receivedById, paymentMethodId). */
  vatInvoice: z9.boolean().optional(),
  /** Default: vatRateOn(entryDate). */
  vatRateBp: z9.number().int().min(0).max(1e4).optional(),
  labourCents: z9.number().int().min(0).nullish(),
  partsCents: z9.number().int().min(0).nullish(),
  paymentStatus: z9.enum(PAYMENT_STATUS),
  /** Part-payment received now on a PENDING/INVOICED entry (cents); the rest stays owed. */
  paidNowCents: z9.number().int().min(0).nullish(),
  paymentMethodId: z9.number().int().positive().nullish(),
  receivedById: z9.number().int().positive().nullish(),
  needsReview: z9.boolean().optional(),
  reviewReason: z9.string().trim().max(500).nullish()
});
var UpdateEntrySchema = CreateEntrySchema.omit({ paidNowCents: true }).partial();
var VoidEntrySchema = z9.object({ reason: z9.string().trim().min(1).max(500) });
var MarkPaidSchema = z9.object({
  receivedById: z9.number().int().positive(),
  paymentMethodId: z9.number().int().positive().nullish(),
  /** Day the money arrived; defaults to today (Europe/Helsinki). */
  date: isoDate4.optional()
});
var RecordPaymentSchema = z9.object({
  amountCents: z9.number().int().positive(),
  receivedById: z9.number().int().positive(),
  paymentMethodId: z9.number().int().positive().nullish(),
  /** Day the money arrived; defaults to today (Europe/Helsinki). */
  date: isoDate4.optional()
});
var PreviewQuerySchema = z9.object({
  grossCents: z9.coerce.number().int().min(0).optional(),
  gross: z9.coerce.number().int().min(0).optional(),
  discountCents: z9.coerce.number().int().min(0).optional(),
  discount: z9.coerce.number().int().min(0).optional(),
  vatInvoice: boolParam.optional(),
  rateBp: z9.coerce.number().int().min(0).max(1e4).optional()
}).refine((v) => v.grossCents !== void 0 || v.gross !== void 0, {
  message: "grossCents (integer cents) is required",
  path: ["grossCents"]
});

// src/modules/entries/service.ts
init_src();
init_db();
init_errors();
init_audit();
init_entries();
init_settings();
var entryInclude = {
  model: true,
  unit: true,
  customer: true,
  paymentMethod: true,
  receivedBy: true
};
var toDbDate3 = (iso3) => /* @__PURE__ */ new Date(`${iso3}T00:00:00Z`);
var toIsoDate2 = (d) => d.toISOString().slice(0, 10);
function serializeEntry2(e) {
  return {
    id: e.id,
    entryDate: toIsoDate2(e.entryDate),
    modelId: e.modelId,
    model: { id: e.model.id, code: e.model.code, nameEn: e.model.nameEn, nameFi: e.model.nameFi },
    unitId: e.unitId,
    unit: e.unit ? { id: e.unit.id, code: e.unit.code, brand: e.unit.brand, modelName: e.unit.modelName } : null,
    customerId: e.customerId,
    customer: e.customer ? { id: e.customer.id, name: e.customer.name, type: e.customer.type } : null,
    customerName: e.customerName,
    description: e.description,
    grossCents: e.grossCents,
    discountCents: e.discountCents,
    discountReason: e.discountReason,
    vatInvoice: e.vatInvoice,
    vatRateBp: e.vatRateBp,
    vatCents: e.vatCents,
    netCents: e.netCents,
    labourCents: e.labourCents,
    partsCents: e.partsCents,
    paymentStatus: e.paymentStatus,
    paymentMethodId: e.paymentMethodId,
    paymentMethod: e.paymentMethod ? { id: e.paymentMethod.id, name: e.paymentMethod.name } : null,
    receivedById: e.receivedById,
    receivedBy: e.receivedBy ? { id: e.receivedBy.id, name: e.receivedBy.name, kind: e.receivedBy.kind } : null,
    segment: e.segment,
    source: e.source,
    status: e.status,
    voidReason: e.voidReason,
    needsReview: e.needsReview,
    reviewReason: e.reviewReason,
    saleId: e.saleId,
    rentalId: e.rentalId,
    invoiceId: e.invoiceId,
    whatsappMessageId: e.whatsappMessageId,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString()
  };
}
async function getEntryWithRefs(id) {
  const entry = await prisma.entry.findUnique({ where: { id }, include: entryInclude });
  if (!entry) throw notFound("Entry");
  return entry;
}
async function assertRefs(tx, refs) {
  if (refs.modelId !== void 0) {
    const model = await tx.businessModel.findUnique({ where: { id: refs.modelId } });
    if (!model) throw badRequest("BAD_MODEL", "Business model not found");
  }
  if (refs.unitId !== void 0 && refs.unitId !== null) {
    const unit = await tx.unit.findUnique({ where: { id: refs.unitId } });
    if (!unit) throw badRequest("BAD_UNIT", "Unit not found");
  }
  if (refs.paymentMethodId !== void 0 && refs.paymentMethodId !== null) {
    const method = await tx.paymentMethod.findUnique({ where: { id: refs.paymentMethodId } });
    if (!method) throw badRequest("BAD_PAYMENT_METHOD", "Payment method not found");
  }
  if (refs.receivedById !== void 0 && refs.receivedById !== null) {
    const holder = await tx.moneyHolder.findUnique({ where: { id: refs.receivedById } });
    if (!holder) throw badRequest("BAD_RECEIVED_BY", '"Amount received by" holder not found');
  }
}
function buildWhere(q) {
  const where = {};
  if (q.from !== void 0 || q.to !== void 0) {
    where.entryDate = {
      ...q.from !== void 0 ? { gte: toDbDate3(q.from) } : {},
      ...q.to !== void 0 ? { lte: toDbDate3(q.to) } : {}
    };
  }
  if (q.modelId !== void 0) where.modelId = q.modelId;
  if (q.unitId !== void 0) where.unitId = q.unitId;
  if (q.customerId !== void 0) where.customerId = q.customerId;
  if (q.receivedById !== void 0) where.receivedById = q.receivedById;
  if (q.paymentStatus !== void 0) where.paymentStatus = q.paymentStatus;
  if (q.vatInvoice !== void 0) where.vatInvoice = q.vatInvoice;
  if (q.source !== void 0) where.source = q.source;
  if (q.needsReview !== void 0) where.needsReview = q.needsReview;
  if (q.status !== void 0) where.status = q.status;
  if (q.q !== void 0 && q.q !== "") {
    where.OR = [
      { description: { contains: q.q } },
      { customerName: { contains: q.q } },
      { customer: { is: { name: { contains: q.q } } } },
      { unit: { is: { code: { contains: q.q } } } }
    ];
  }
  return where;
}
async function listEntries(q) {
  const where = buildWhere(q);
  const activeWhere = { AND: [where, { status: "ACTIVE" }] };
  const nonVatWhere = { AND: [where, { status: "ACTIVE", vatInvoice: false }] };
  const [entries, total, sumAll, sumNonVat] = await Promise.all([
    prisma.entry.findMany({
      where,
      include: entryInclude,
      orderBy: [{ entryDate: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize
    }),
    prisma.entry.count({ where }),
    prisma.entry.aggregate({
      where: activeWhere,
      _sum: { grossCents: true, vatCents: true, netCents: true }
    }),
    prisma.entry.aggregate({ where: nonVatWhere, _sum: { grossCents: true } })
  ]);
  return {
    entries: entries.map(serializeEntry2),
    total,
    page: q.page,
    pageSize: q.pageSize,
    sums: {
      grossCents: sumAll._sum.grossCents ?? 0,
      vatCents: sumAll._sum.vatCents ?? 0,
      netCents: sumAll._sum.netCents ?? 0,
      nonVatCents: sumNonVat._sum.grossCents ?? 0
    }
  };
}
async function computeUnitPayback(db, unitId) {
  const unit = await db.unit.findUnique({ where: { id: unitId } });
  if (!unit) return null;
  const earnedAgg = await db.entry.aggregate({
    where: { unitId, status: "ACTIVE", model: { isNot: { code: "UNIT_SALES" } } },
    _sum: { netCents: true }
  });
  let earnedCents = earnedAgg._sum.netCents ?? 0;
  const subtractParts = (await getSetting("units", {})).subtractRepairPartsFromPayback === true;
  if (subtractParts) {
    const moves = await db.stockMovement.findMany({
      where: { unitId, type: "REPAIR_USE" },
      select: { qty: true, unitCostCents: true }
    });
    const partsCents = moves.reduce((sum, m) => sum + Math.abs(m.qty) * (m.unitCostCents ?? 0), 0);
    earnedCents -= partsCents;
  }
  const costCents = unit.purchaseCents;
  return {
    code: unit.code,
    earnedCents,
    costCents,
    remainingCents: remainingToPayback(earnedCents, costCents),
    paybackPct: paybackPct(earnedCents, costCents)
  };
}
async function createQuickEntry(input) {
  const vatInvoice = input.vatInvoice ?? await defaultVatInvoice(input.receivedById ?? null, input.paymentMethodId ?? null);
  const vatRateBp = input.vatRateBp ?? await vatRateOn(input.entryDate);
  const created = await prisma.$transaction(async (tx) => {
    await assertRefs(tx, input);
    return createEntry(tx, {
      entryDate: input.entryDate,
      modelId: input.modelId,
      unitId: input.unitId ?? null,
      customerId: input.customerId ?? null,
      customerName: input.customerName ?? null,
      description: input.description ?? null,
      grossBeforeDiscountCents: input.grossBeforeDiscountCents,
      discountCents: input.discountCents ?? 0,
      discountReason: input.discountReason ?? null,
      vatInvoice,
      vatRateBp,
      labourCents: input.labourCents ?? null,
      partsCents: input.partsCents ?? null,
      paymentStatus: input.paymentStatus,
      paidNowCents: input.paidNowCents ?? null,
      paymentMethodId: input.paymentMethodId ?? null,
      receivedById: input.receivedById ?? null,
      source: "WEB",
      needsReview: input.needsReview ?? false,
      reviewReason: input.reviewReason ?? null
    });
  });
  await audit("CREATE", "entries", created.id, void 0, created);
  const entry = await getEntryWithRefs(created.id);
  const unitPayback = created.unitId !== null ? await computeUnitPayback(prisma, created.unitId) : null;
  return { entry, unitPayback };
}

// src/modules/entries/mutations.ts
init_src();
init_db();
init_errors();
init_context();
init_audit();
init_entries();
init_balances();
async function segmentFor2(tx, customerId) {
  if (!customerId) return "INDIVIDUAL";
  const customer = await tx.customer.findUnique({ where: { id: customerId } });
  if (!customer) throw badRequest("BAD_CUSTOMER", "Customer not found");
  return customer.type;
}
async function syncPayments(tx, args) {
  const active = await tx.payment.findMany({
    where: { entryId: args.entryId, status: "ACTIVE" },
    orderBy: { id: "asc" }
  });
  if (args.paymentStatus === "PAID") {
    if (!args.receivedById) {
      throw badRequest(
        "RECEIVED_BY_REQUIRED",
        '"Amount received by" is required for received money'
      );
    }
    if (active.length === 0) {
      await tx.payment.create({
        data: {
          date: toDbDate3(args.paymentDate),
          amountCents: args.grossCents,
          methodId: args.paymentMethodId,
          receivedById: args.receivedById,
          entryId: args.entryId,
          createdById: currentUserId() ?? null
        }
      });
    } else if (args.previousStatus !== "PAID") {
      const received = active.reduce((acc, p) => acc + p.amountCents, 0);
      const remainder = args.grossCents - received;
      if (remainder < 0) {
        throw badRequest(
          "AMOUNT_BELOW_PAID",
          "More money was already received than the amount of this entry"
        );
      }
      if (remainder > 0) {
        await tx.payment.create({
          data: {
            date: toDbDate3(args.paymentDate),
            amountCents: remainder,
            methodId: args.paymentMethodId,
            receivedById: args.receivedById,
            entryId: args.entryId,
            createdById: currentUserId() ?? null
          }
        });
      }
    } else if (active.length === 1) {
      await tx.payment.update({
        where: { id: active[0].id },
        data: {
          amountCents: args.grossCents,
          receivedById: args.receivedById,
          methodId: args.paymentMethodId
        }
      });
    } else {
      const last = active[active.length - 1];
      const earlier = active.slice(0, -1).reduce((acc, p) => acc + p.amountCents, 0);
      const lastAmount = args.grossCents - earlier;
      if (lastAmount <= 0) {
        throw badRequest(
          "AMOUNT_BELOW_PAID",
          "The new amount is not more than what was already received in earlier part-payments"
        );
      }
      if (lastAmount !== last.amountCents) {
        await tx.payment.update({ where: { id: last.id }, data: { amountCents: lastAmount } });
      }
    }
  } else if (args.previousStatus === "PAID" && active.length > 0) {
    await tx.payment.updateMany({
      where: { entryId: args.entryId, status: "ACTIVE" },
      data: { status: "VOID" }
    });
  }
}
async function releaseUnitIfIdle2(tx, unitId, excludeRentalId) {
  const unit = await tx.unit.findUnique({ where: { id: unitId } });
  if (!unit || unit.status !== "ON_RENT") return;
  const today = toDbDate3(todayInHelsinki());
  const covering = await tx.rental.findFirst({
    where: {
      unitId,
      status: "ACTIVE",
      id: { not: excludeRentalId },
      startDate: { lte: today },
      OR: [{ endDate: null }, { endDate: { gte: today } }]
    },
    select: { id: true }
  });
  if (!covering) {
    await tx.unit.update({ where: { id: unitId }, data: { status: "AVAILABLE" } });
  }
}
async function updateEntry(id, body) {
  const before = await prisma.entry.findUnique({ where: { id }, include: { rental: true } });
  if (!before) throw notFound("Entry");
  if (before.status === "VOID") throw conflict("ENTRY_VOID", "A voided entry cannot be edited");
  if (before.saleId !== null || before.invoiceId !== null) {
    throw conflict("LINKED_ENTRY", "This entry belongs to a sale or an invoice \u2014 edit it there");
  }
  const entryDate = body.entryDate ?? toIsoDate2(before.entryDate);
  const modelId = body.modelId ?? before.modelId;
  const unitId = body.unitId === void 0 ? before.unitId : body.unitId;
  const customerId = body.customerId === void 0 ? before.customerId : body.customerId;
  const customerName = body.customerName === void 0 ? before.customerName : body.customerName;
  const description = body.description === void 0 ? before.description : body.description;
  const grossBeforeDiscountCents = body.grossBeforeDiscountCents ?? before.grossCents + before.discountCents;
  const discountCents = body.discountCents ?? before.discountCents;
  const discountReason = body.discountReason === void 0 ? before.discountReason : body.discountReason;
  const vatInvoice = body.vatInvoice ?? before.vatInvoice;
  const vatRateBp = body.vatRateBp ?? before.vatRateBp;
  const labourCents = body.labourCents === void 0 ? before.labourCents : body.labourCents;
  const partsCents = body.partsCents === void 0 ? before.partsCents : body.partsCents;
  const paymentStatus = body.paymentStatus ?? before.paymentStatus;
  const paymentMethodId = body.paymentMethodId === void 0 ? before.paymentMethodId : body.paymentMethodId;
  const receivedById = body.receivedById === void 0 ? before.receivedById : body.receivedById;
  const needsReview = body.needsReview ?? before.needsReview;
  const reviewReason = body.reviewReason === void 0 ? before.reviewReason : body.reviewReason;
  const grossCents = grossBeforeDiscountCents - discountCents;
  if (grossCents < 0) {
    throw badRequest("DISCOUNT_EXCEEDS_AMOUNT", "Discount is larger than the amount");
  }
  if (paymentStatus === "PAID" && !receivedById) {
    throw badRequest("RECEIVED_BY_REQUIRED", '"Amount received by" is required for received money');
  }
  const vat = incomeVat(grossCents, vatRateBp, vatInvoice);
  if (paymentStatus !== "PAID" && before.paymentStatus === paymentStatus && isOpenStatus(paymentStatus)) {
    const paidSoFar = (await paidCentsByEntryIds([id])).get(id) ?? 0;
    if (paidSoFar > grossCents) {
      throw badRequest(
        "AMOUNT_BELOW_PAID",
        `The amount cannot be lower than the ${(paidSoFar / 100).toFixed(2)} \u20AC already received`
      );
    }
  }
  const updated = await prisma.$transaction(async (tx) => {
    await assertRefs(tx, {
      modelId: body.modelId,
      unitId: body.unitId,
      paymentMethodId: body.paymentMethodId,
      receivedById: body.receivedById
    });
    const segment = await segmentFor2(tx, customerId);
    const entry = await tx.entry.update({
      where: { id },
      data: {
        entryDate: toDbDate3(entryDate),
        modelId,
        unitId,
        customerId,
        customerName,
        description,
        grossCents,
        discountCents,
        discountReason,
        vatInvoice,
        vatRateBp,
        vatCents: vat.vatCents,
        netCents: vat.netCents,
        labourCents,
        partsCents,
        paymentStatus,
        paymentMethodId,
        receivedById,
        segment,
        needsReview,
        reviewReason
      }
    });
    await tx.discountRecord.deleteMany({ where: { entryId: id } });
    if (discountCents > 0) {
      await tx.discountRecord.create({
        data: {
          date: toDbDate3(entryDate),
          amountCents: discountCents,
          reason: discountReason,
          modelId,
          entryId: id
        }
      });
    }
    await syncPayments(tx, {
      entryId: id,
      previousStatus: before.paymentStatus,
      paymentStatus,
      grossCents,
      receivedById,
      paymentMethodId,
      paymentDate: entryDate
    });
    if (before.rental && before.rental.amountCents !== grossBeforeDiscountCents) {
      await tx.rental.update({
        where: { id: before.rental.id },
        data: { amountCents: grossBeforeDiscountCents }
      });
    }
    return entry;
  });
  await audit("UPDATE", "entries", id, before, updated);
  return getEntryWithRefs(id);
}
async function voidEntryById(id, reason) {
  const before = await prisma.entry.findUnique({ where: { id }, include: { rental: true } });
  if (!before) throw notFound("Entry");
  if (before.status === "VOID") throw conflict("ALREADY_VOID", "Entry is already voided");
  if (before.saleId !== null || before.invoiceId !== null) {
    throw conflict(
      "LINKED_ENTRY",
      "This entry belongs to a sale or an invoice \u2014 void it there (refund / credit note)"
    );
  }
  const rental = before.rental;
  const voidRentalToo = rental !== null && rental.status === "ACTIVE";
  await prisma.$transaction(async (tx) => {
    await voidEntry(tx, id, reason);
    if (rental && voidRentalToo) {
      await tx.rental.update({ where: { id: rental.id }, data: { status: "VOID" } });
      await releaseUnitIfIdle2(tx, rental.unitId, rental.id);
    }
  });
  await audit("VOID", "entries", id, before, { status: "VOID", voidReason: reason });
  if (rental && voidRentalToo) {
    await audit("VOID", "rentals", rental.id, rental, { status: "VOID", reason });
  }
  return getEntryWithRefs(id);
}
async function markEntryPaid(id, body) {
  const before = await prisma.entry.findUnique({ where: { id } });
  if (!before) throw notFound("Entry");
  if (before.status === "VOID")
    throw conflict("ENTRY_VOID", "A voided entry cannot be marked paid");
  if (before.saleId !== null || before.invoiceId !== null) {
    throw conflict(
      "LINKED_ENTRY",
      "This entry belongs to a sale or an invoice \u2014 record the payment there"
    );
  }
  if (before.paymentStatus === "PAID") {
    throw conflict("ALREADY_PAID", "Entry is already marked as paid");
  }
  const paymentDate = body.date ?? todayInHelsinki();
  const paymentMethodId = body.paymentMethodId === void 0 ? before.paymentMethodId : body.paymentMethodId;
  const updated = await prisma.$transaction(async (tx) => {
    await assertRefs(tx, {
      receivedById: body.receivedById,
      paymentMethodId: body.paymentMethodId
    });
    const entry = await tx.entry.update({
      where: { id },
      data: { paymentStatus: "PAID", receivedById: body.receivedById, paymentMethodId }
    });
    await syncPayments(tx, {
      entryId: id,
      previousStatus: before.paymentStatus,
      paymentStatus: "PAID",
      grossCents: before.grossCents,
      receivedById: body.receivedById,
      paymentMethodId,
      paymentDate
    });
    return entry;
  });
  await audit("UPDATE", "entries", id, before, updated);
  return getEntryWithRefs(id);
}
async function recordEntryPayment(id, body) {
  const before = await prisma.entry.findUnique({ where: { id } });
  if (!before) throw notFound("Entry");
  if (before.status === "VOID") throw conflict("ENTRY_VOID", "A voided entry cannot take payments");
  if (before.saleId !== null || before.invoiceId !== null) {
    throw conflict(
      "LINKED_ENTRY",
      "This entry belongs to a sale or an invoice \u2014 record the payment there"
    );
  }
  if (!isOpenStatus(before.paymentStatus)) {
    throw conflict(
      before.paymentStatus === "PAID" ? "ALREADY_PAID" : "NOT_BILLED",
      before.paymentStatus === "PAID" ? "Entry is already fully paid" : "Entry is not billed yet \u2014 set it to pending or invoiced first"
    );
  }
  const paymentDate = body.date ?? todayInHelsinki();
  const paymentMethodId = body.paymentMethodId ?? null;
  let paymentId = 0;
  const updated = await prisma.$transaction(async (tx) => {
    await assertRefs(tx, {
      receivedById: body.receivedById,
      paymentMethodId: body.paymentMethodId
    });
    const paidSoFar = (await paidCentsByEntryIds([id], tx)).get(id) ?? 0;
    const remaining = before.grossCents - paidSoFar;
    if (body.amountCents > remaining) {
      throw badRequest(
        "OVERPAYMENT",
        `The payment is more than the ${(remaining / 100).toFixed(2)} \u20AC still owed on this entry`,
        { remainingCents: remaining }
      );
    }
    const payment = await tx.payment.create({
      data: {
        date: toDbDate3(paymentDate),
        amountCents: body.amountCents,
        methodId: paymentMethodId,
        receivedById: body.receivedById,
        entryId: id,
        createdById: currentUserId() ?? null
      }
    });
    paymentId = payment.id;
    const fullyPaid = body.amountCents === remaining;
    return tx.entry.update({
      where: { id },
      data: fullyPaid ? { paymentStatus: "PAID", receivedById: body.receivedById, paymentMethodId } : {}
    });
  });
  await audit("CREATE", "payments", paymentId, void 0, { entryId: id, ...body });
  await audit("UPDATE", "entries", id, before, updated);
  return getEntryWithRefs(id);
}

// src/modules/entries/router.ts
var entriesRouter = Router9();
entriesRouter.use(requireAuth());
entriesRouter.get("/", validate({ query: ListEntriesQuerySchema }), async (req, res, next) => {
  try {
    const q = req.query;
    res.json(await listEntries(q));
  } catch (err2) {
    next(err2);
  }
});
entriesRouter.get("/preview", validate({ query: PreviewQuerySchema }), async (req, res, next) => {
  try {
    const q = req.query;
    const grossBeforeDiscountCents = q.grossCents ?? q.gross;
    if (grossBeforeDiscountCents === void 0) {
      throw badRequest("VALIDATION", "grossCents (integer cents) is required");
    }
    const discountCents = q.discountCents ?? q.discount ?? 0;
    if (discountCents > grossBeforeDiscountCents) {
      throw badRequest("DISCOUNT_EXCEEDS_AMOUNT", "Discount is larger than the amount");
    }
    const rateBp = q.rateBp ?? await vatRateOn(todayInHelsinki());
    const result = incomeVat(grossBeforeDiscountCents - discountCents, rateBp, q.vatInvoice ?? false);
    res.json({
      grossCents: result.grossCents,
      discountCents,
      vatCents: result.vatCents,
      netCents: result.netCents,
      nonVatCents: result.nonVatCents
    });
  } catch (err2) {
    next(err2);
  }
});
entriesRouter.post(
  "/",
  requireAuth("ADMIN", "STAFF"),
  validate({ body: CreateEntrySchema }),
  async (req, res, next) => {
    try {
      const body = req.body;
      const { entry, unitPayback } = await createQuickEntry(body);
      const payload = {
        entry: serializeEntry2(entry)
      };
      if (unitPayback) payload.unitPayback = unitPayback;
      res.status(201).json(payload);
    } catch (err2) {
      next(err2);
    }
  }
);
entriesRouter.get("/:id", validate({ params: idParam3 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    res.json({ entry: serializeEntry2(await getEntryWithRefs(id)) });
  } catch (err2) {
    next(err2);
  }
});
entriesRouter.put(
  "/:id",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: idParam3, body: UpdateEntrySchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      res.json({ entry: serializeEntry2(await updateEntry(id, body)) });
    } catch (err2) {
      next(err2);
    }
  }
);
entriesRouter.post(
  "/:id/void",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: idParam3, body: VoidEntrySchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      res.json({ entry: serializeEntry2(await voidEntryById(id, reason)) });
    } catch (err2) {
      next(err2);
    }
  }
);
entriesRouter.post(
  "/:id/mark-paid",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: idParam3, body: MarkPaidSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      res.json({ entry: serializeEntry2(await markEntryPaid(id, body)) });
    } catch (err2) {
      next(err2);
    }
  }
);
entriesRouter.post(
  "/:id/payments",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: idParam3, body: RecordPaymentSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      res.status(201).json({ entry: serializeEntry2(await recordEntryPayment(id, body)) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/expenses/router.ts
init_src();
init_db();
init_context();
init_errors();
import { Router as Router10 } from "express";
init_audit();
init_entries();

// src/modules/expenses/schemas.ts
import { z as z10 } from "zod";
var ISO_DATE_RE2 = /^\d{4}-\d{2}-\d{2}$/;
var isoDate5 = z10.string().regex(ISO_DATE_RE2, "Expected YYYY-MM-DD");
var idParam4 = z10.object({ id: z10.coerce.number().int().positive() });
var boolQuery2 = z10.enum(["true", "false"]).transform((v) => v === "true").optional();
var ExpenseListQuery = z10.object({
  page: z10.coerce.number().int().min(1).default(1),
  pageSize: z10.coerce.number().int().min(1).max(200).default(50),
  from: isoDate5.optional(),
  to: isoDate5.optional(),
  categoryId: z10.coerce.number().int().positive().optional(),
  paidById: z10.coerce.number().int().positive().optional(),
  unitId: z10.coerce.number().int().positive().optional(),
  needsReview: boolQuery2,
  q: z10.string().trim().max(200).optional()
});
var CreateExpenseSchema = z10.object({
  expenseDate: isoDate5.nullish(),
  categoryId: z10.number().int().positive(),
  description: z10.string().trim().min(1).max(500),
  vendor: z10.string().trim().max(200).nullish(),
  qtyText: z10.string().trim().max(100).nullish(),
  grossCents: z10.number().int().min(0).nullish(),
  vatRateBp: z10.number().int().min(0).max(1e4).optional(),
  hasValidReceipt: z10.boolean().default(false),
  businessUsePct: z10.number().int().min(0).max(100).default(100),
  paidById: z10.number().int().positive().nullish(),
  jointReinvested: z10.boolean().default(false),
  unitId: z10.number().int().positive().nullish(),
  productId: z10.number().int().positive().nullish(),
  stockQty: z10.number().int().positive().nullish(),
  purchasedFor: z10.string().trim().max(200).nullish(),
  notes: z10.string().trim().max(2e3).nullish()
});
var UpdateExpenseSchema = CreateExpenseSchema.partial();
var VoidSchema2 = z10.object({ reason: z10.string().trim().min(1).max(500) });

// src/modules/expenses/service.ts
init_src();
init_db();
init_context();
var expenseInclude = {
  category: { select: { id: true, nameEn: true, nameFi: true } },
  paidBy: { select: { id: true, name: true, kind: true } },
  unit: { select: { id: true, code: true, brand: true } },
  product: { select: { id: true, sku: true, nameEn: true } },
  attachments: { select: { id: true, fileName: true } }
};
function isoOrNull2(d) {
  return d ? d.toISOString().slice(0, 10) : null;
}
function serializeExpense(e) {
  return { ...e, expenseDate: isoOrNull2(e.expenseDate) };
}
function computeReclaimable(args) {
  if (args.grossCents == null) return 0;
  return reclaimableVat({
    grossCents: args.grossCents,
    rateBp: args.vatRateBp,
    hasValidReceipt: args.hasValidReceipt,
    businessUsePct: args.businessUsePct
  });
}
var CATEGORY_TO_INVESTMENT = {
  "Unit purchases": "UNITS",
  "Spare parts (stock)": "SPARE_PARTS",
  Tools: "TOOLS"
};
function investmentCategoryForName(nameEn) {
  return CATEGORY_TO_INVESTMENT[nameEn] ?? "EXPENSES";
}
async function rebuildAutoInvestments(tx, expense) {
  const existing = await tx.investment.findMany({
    where: { expenseId: expense.id, auto: true, status: "ACTIVE" },
    orderBy: { id: "asc" }
  });
  let target = null;
  if (expense.status === "ACTIVE" && expense.grossCents != null) {
    if (expense.jointReinvested) {
      target = { holderId: null, isJoint: true };
    } else if (expense.paidById != null) {
      const holder = await tx.moneyHolder.findUnique({ where: { id: expense.paidById } });
      if (holder && holder.kind === "PARTNER") target = { holderId: holder.id, isJoint: false };
    }
  }
  if (!target) {
    if (existing.length > 0) {
      await tx.investment.updateMany({ where: { id: { in: existing.map((i) => i.id) } }, data: { status: "VOID" } });
    }
    return { deleted: existing, created: [], kept: [] };
  }
  const dateIso = expense.expenseDate ? isoOrNull2(expense.expenseDate) : todayInHelsinki();
  const date = /* @__PURE__ */ new Date(`${dateIso}T00:00:00Z`);
  const category = investmentCategoryForName(expense.category.nameEn);
  const amountCents = expense.grossCents;
  const unitId = expense.unitId ?? null;
  const match = existing.length === 1 ? existing[0] : null;
  if (match && match.holderId === target.holderId && match.isJoint === target.isJoint && match.category === category && match.amountCents === amountCents && match.date.getTime() === date.getTime() && match.unitId === unitId) {
    return { deleted: [], created: [], kept: [match] };
  }
  if (existing.length > 0) {
    await tx.investment.updateMany({ where: { id: { in: existing.map((i) => i.id) } }, data: { status: "VOID" } });
  }
  const created = await tx.investment.create({
    data: {
      date,
      holderId: target.holderId,
      isJoint: target.isJoint,
      category,
      amountCents,
      expenseId: expense.id,
      unitId,
      note: null,
      auto: true,
      source: expense.source,
      createdById: currentUserId() ?? null
    }
  });
  return { deleted: existing, created: [created], kept: [] };
}
function unitCostFor(grossCents, qty) {
  if (grossCents == null || qty <= 0) return null;
  return roundHalfAwayFromZero(grossCents / qty);
}
async function stockEffectOf(db, expenseId) {
  const movements = await db.stockMovement.findMany({ where: { expenseId } });
  const net = /* @__PURE__ */ new Map();
  for (const m of movements) net.set(m.productId, (net.get(m.productId) ?? 0) + m.qty);
  for (const [productId, qty] of [...net.entries()]) if (qty === 0) net.delete(productId);
  return net;
}
async function syncStockMovements(tx, expenseId, desired, reason) {
  const movements = await tx.stockMovement.findMany({ where: { expenseId }, orderBy: { id: "asc" } });
  const net = /* @__PURE__ */ new Map();
  for (const m of movements) net.set(m.productId, (net.get(m.productId) ?? 0) + m.qty);
  for (const [productId, qty] of [...net.entries()]) if (qty === 0) net.delete(productId);
  let lastPurchaseCost = null;
  if (desired) {
    for (const m of movements) {
      if (m.type === "PURCHASE" && m.productId === desired.productId) lastPurchaseCost = m.unitCostCents;
    }
  }
  const unchanged = desired ? net.size === 1 && net.get(desired.productId) === desired.qty && lastPurchaseCost === desired.unitCostCents : net.size === 0;
  if (unchanged) return [];
  const created = [];
  for (const [productId, qty] of net.entries()) {
    created.push(
      await tx.stockMovement.create({
        data: {
          productId,
          type: "ADJUSTMENT",
          qty: -qty,
          reason,
          expenseId,
          createdById: currentUserId() ?? null
        }
      })
    );
  }
  if (desired) {
    created.push(
      await tx.stockMovement.create({
        data: {
          productId: desired.productId,
          type: "PURCHASE",
          qty: desired.qty,
          unitCostCents: desired.unitCostCents,
          expenseId,
          createdById: currentUserId() ?? null
        }
      })
    );
    if (desired.unitCostCents != null) {
      await tx.product.update({
        where: { id: desired.productId },
        data: { costCents: desired.unitCostCents }
      });
    }
  }
  return created;
}
var DUP_WINDOW_MS = 3 * 24 * 60 * 60 * 1e3;
function vendorKey(vendor) {
  const key = vendor?.trim().toLowerCase();
  return key ? key : null;
}
function datesWithinDuplicateWindow(a, b) {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  return Math.abs(a.getTime() - b.getTime()) <= DUP_WINDOW_MS;
}
async function findDuplicatesOf(expense) {
  const key = vendorKey(expense.vendor);
  if (key == null || expense.grossCents == null) return [];
  const candidates = await prisma.expense.findMany({
    where: {
      status: "ACTIVE",
      id: { not: expense.id },
      grossCents: expense.grossCents,
      vendor: { not: null }
    },
    orderBy: [{ expenseDate: { sort: "desc", nulls: "last" } }, { id: "desc" }]
  });
  return candidates.filter(
    (c) => vendorKey(c.vendor) === key && datesWithinDuplicateWindow(expense.expenseDate, c.expenseDate)
  ).map((c) => ({
    id: c.id,
    expenseDate: isoOrNull2(c.expenseDate),
    vendor: c.vendor,
    grossCents: c.grossCents
  }));
}
async function findDuplicateClusters() {
  const rows = await prisma.expense.findMany({
    where: { status: "ACTIVE", vendor: { not: null }, grossCents: { not: null } },
    include: { category: { select: { id: true, nameEn: true } } },
    orderBy: [{ expenseDate: { sort: "asc", nulls: "first" } }, { id: "asc" }]
  });
  const byKey = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const v = vendorKey(r.vendor);
    if (v == null) continue;
    const key = `${v}\0${r.grossCents}`;
    const list = byKey.get(key);
    if (list) list.push(r);
    else byKey.set(key, [r]);
  }
  const clusters = [];
  const pushCluster = (members) => {
    if (members.length < 2) return;
    clusters.push({
      vendor: members[0].vendor,
      grossCents: members[0].grossCents,
      count: members.length,
      newestMs: members.reduce((max, e) => Math.max(max, e.expenseDate?.getTime() ?? -1), -1),
      expenses: members.map((e) => ({
        id: e.id,
        expenseDate: isoOrNull2(e.expenseDate),
        vendor: e.vendor,
        description: e.description,
        grossCents: e.grossCents,
        category: e.category
      }))
    });
  };
  for (const group of byKey.values()) {
    pushCluster(group.filter((e) => e.expenseDate == null));
    const dated = group.filter((e) => e.expenseDate != null);
    let cluster = [];
    for (const e of dated) {
      if (cluster.length === 0 || e.expenseDate.getTime() - cluster[0].expenseDate.getTime() <= DUP_WINDOW_MS) {
        cluster.push(e);
      } else {
        pushCluster(cluster);
        cluster = [e];
      }
    }
    pushCluster(cluster);
  }
  clusters.sort((a, b) => b.newestMs - a.newestMs);
  return clusters.map(({ newestMs: _ignored, ...cluster }) => cluster);
}

// src/modules/expenses/router.ts
var expensesRouter = Router10();
expensesRouter.use(requireAuth("ADMIN", "STAFF", "ACCOUNTANT"));
var AMOUNT_MISSING = "Amount missing";
async function assertCategoryUsable(categoryId) {
  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category || !category.active) {
    throw badRequest("BAD_CATEGORY", "Expense category not found or inactive");
  }
  return category;
}
async function assertHolderExists2(holderId) {
  const holder = await prisma.moneyHolder.findUnique({ where: { id: holderId } });
  if (!holder) throw badRequest("BAD_HOLDER", '"Paid by" money holder not found');
}
async function assertUnitExists(unitId) {
  const unit = await prisma.unit.findUnique({ where: { id: unitId } });
  if (!unit) throw badRequest("BAD_UNIT", "Unit not found");
}
async function assertProductForStock(productId, receivesStock) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw badRequest("BAD_PRODUCT", "Product not found");
  if (receivesStock && !product.trackStock) {
    throw badRequest("NOT_STOCK_TRACKED", "This product does not track stock");
  }
}
expensesRouter.get("/", validate({ query: ExpenseListQuery }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (query.from || query.to) {
      where.expenseDate = {
        ...query.from ? { gte: /* @__PURE__ */ new Date(`${query.from}T00:00:00Z`) } : {},
        ...query.to ? { lte: /* @__PURE__ */ new Date(`${query.to}T00:00:00Z`) } : {}
      };
    }
    if (query.categoryId !== void 0) where.categoryId = query.categoryId;
    if (query.paidById !== void 0) where.paidById = query.paidById;
    if (query.unitId !== void 0) where.unitId = query.unitId;
    if (query.needsReview !== void 0) where.needsReview = query.needsReview;
    if (query.q) {
      where.OR = [
        { description: { contains: query.q } },
        { vendor: { contains: query.q } },
        { notes: { contains: query.q } },
        { purchasedFor: { contains: query.q } }
      ];
    }
    const [rows, total, sums] = await Promise.all([
      prisma.expense.findMany({
        where,
        include: expenseInclude,
        orderBy: [{ expenseDate: { sort: "desc", nulls: "last" } }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize
      }),
      prisma.expense.count({ where }),
      prisma.expense.aggregate({
        where: { ...where, status: "ACTIVE" },
        _sum: { grossCents: true, reclaimableVatCents: true }
      })
    ]);
    res.json({
      expenses: rows.map(serializeExpense),
      total,
      page: query.page,
      pageSize: query.pageSize,
      sums: {
        grossCents: sums._sum.grossCents ?? 0,
        reclaimableVatCents: sums._sum.reclaimableVatCents ?? 0
      }
    });
  } catch (err2) {
    next(err2);
  }
});
expensesRouter.get("/duplicates", async (_req, res, next) => {
  try {
    const groups = await findDuplicateClusters();
    res.json({ groups, total: groups.length });
  } catch (err2) {
    next(err2);
  }
});
expensesRouter.post("/", validate({ body: CreateExpenseSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const category = await assertCategoryUsable(body.categoryId);
    if (body.paidById != null) await assertHolderExists2(body.paidById);
    if (body.unitId != null) await assertUnitExists(body.unitId);
    const stockQty = body.stockQty ?? 0;
    if (stockQty > 0 && body.productId == null) {
      throw badRequest("STOCK_NEEDS_PRODUCT", "stockQty requires a productId");
    }
    if (body.productId != null) await assertProductForStock(body.productId, stockQty > 0);
    const expenseDate = body.expenseDate ?? null;
    const vatRateBp = body.vatRateBp ?? await vatRateOn(expenseDate ?? todayInHelsinki());
    const grossCents = body.grossCents ?? null;
    const reclaimableVatCents = computeReclaimable({
      grossCents,
      vatRateBp,
      hasValidReceipt: body.hasValidReceipt,
      businessUsePct: body.businessUsePct
    });
    const desired = body.productId != null && stockQty > 0 ? { productId: body.productId, qty: stockQty, unitCostCents: unitCostFor(grossCents, stockQty) } : null;
    const result = await prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          expenseDate: expenseDate ? /* @__PURE__ */ new Date(`${expenseDate}T00:00:00Z`) : null,
          categoryId: body.categoryId,
          description: body.description,
          vendor: body.vendor || null,
          qtyText: body.qtyText || null,
          grossCents,
          vatRateBp,
          hasValidReceipt: body.hasValidReceipt,
          businessUsePct: body.businessUsePct,
          reclaimableVatCents,
          paidById: body.paidById ?? null,
          jointReinvested: body.jointReinvested,
          unitId: body.unitId ?? null,
          productId: body.productId ?? null,
          purchasedFor: body.purchasedFor || null,
          notes: body.notes || null,
          needsReview: grossCents == null,
          reviewReason: grossCents == null ? AMOUNT_MISSING : null,
          source: "WEB",
          createdById: currentUserId() ?? null
        }
      });
      const movements = await syncStockMovements(tx, expense.id, desired, "Expense updated");
      const investments = await rebuildAutoInvestments(tx, { ...expense, category });
      const full = await tx.expense.findUniqueOrThrow({
        where: { id: expense.id },
        include: expenseInclude
      });
      return { expense: full, movements, investments };
    });
    await audit("CREATE", "expenses", result.expense.id, void 0, result.expense);
    for (const m of result.movements) await audit("CREATE", "stock_movements", m.id, void 0, m);
    for (const i of result.investments.created) await audit("CREATE", "investments", i.id, void 0, i);
    const duplicates = await findDuplicatesOf(result.expense);
    res.status(201).json({ expense: serializeExpense(result.expense), duplicates });
  } catch (err2) {
    next(err2);
  }
});
expensesRouter.put(
  "/:id",
  validate({ params: idParam4, body: UpdateExpenseSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await prisma.expense.findUnique({ where: { id }, include: { category: true } });
      if (!before) throw notFound("Expense");
      if (before.status === "VOID") throw conflict("EXPENSE_VOID", "Cannot edit a voided expense");
      let category = before.category;
      if (body.categoryId !== void 0 && body.categoryId !== before.categoryId) {
        category = await assertCategoryUsable(body.categoryId);
      }
      if (body.paidById != null && body.paidById !== before.paidById) {
        await assertHolderExists2(body.paidById);
      }
      if (body.unitId != null && body.unitId !== before.unitId) {
        await assertUnitExists(body.unitId);
      }
      const merged = {
        expenseDate: body.expenseDate === void 0 ? isoOrNull2(before.expenseDate) : body.expenseDate ?? null,
        categoryId: body.categoryId ?? before.categoryId,
        description: body.description ?? before.description,
        vendor: body.vendor === void 0 ? before.vendor : body.vendor || null,
        qtyText: body.qtyText === void 0 ? before.qtyText : body.qtyText || null,
        grossCents: body.grossCents === void 0 ? before.grossCents : body.grossCents,
        vatRateBp: body.vatRateBp ?? before.vatRateBp,
        hasValidReceipt: body.hasValidReceipt ?? before.hasValidReceipt,
        businessUsePct: body.businessUsePct ?? before.businessUsePct,
        paidById: body.paidById === void 0 ? before.paidById : body.paidById,
        jointReinvested: body.jointReinvested ?? before.jointReinvested,
        unitId: body.unitId === void 0 ? before.unitId : body.unitId,
        productId: body.productId === void 0 ? before.productId : body.productId,
        purchasedFor: body.purchasedFor === void 0 ? before.purchasedFor : body.purchasedFor || null,
        notes: body.notes === void 0 ? before.notes : body.notes || null
      };
      const currentNet = await stockEffectOf(prisma, id);
      const currentQtyTotal = [...currentNet.values()].reduce((a, b) => a + b, 0);
      const explicitQty = body.stockQty !== void 0;
      const desiredQty = explicitQty ? body.stockQty ?? 0 : Math.max(0, currentQtyTotal);
      let desired = null;
      if (merged.productId == null) {
        if (explicitQty && desiredQty > 0) {
          throw badRequest("STOCK_NEEDS_PRODUCT", "stockQty requires a productId");
        }
      } else if (desiredQty > 0) {
        await assertProductForStock(merged.productId, true);
        desired = {
          productId: merged.productId,
          qty: desiredQty,
          unitCostCents: unitCostFor(merged.grossCents, desiredQty)
        };
      } else if (merged.productId !== before.productId) {
        await assertProductForStock(merged.productId, false);
      }
      const reclaimableVatCents = computeReclaimable({
        grossCents: merged.grossCents,
        vatRateBp: merged.vatRateBp,
        hasValidReceipt: merged.hasValidReceipt,
        businessUsePct: merged.businessUsePct
      });
      let needsReview = before.needsReview;
      let reviewReason = before.reviewReason;
      if (merged.grossCents == null) {
        needsReview = true;
        reviewReason = reviewReason ?? AMOUNT_MISSING;
      } else if (before.reviewReason === AMOUNT_MISSING) {
        needsReview = false;
        reviewReason = null;
      }
      const result = await prisma.$transaction(async (tx) => {
        const updated = await tx.expense.update({
          where: { id },
          data: {
            expenseDate: merged.expenseDate ? /* @__PURE__ */ new Date(`${merged.expenseDate}T00:00:00Z`) : null,
            categoryId: merged.categoryId,
            description: merged.description,
            vendor: merged.vendor,
            qtyText: merged.qtyText,
            grossCents: merged.grossCents,
            vatRateBp: merged.vatRateBp,
            hasValidReceipt: merged.hasValidReceipt,
            businessUsePct: merged.businessUsePct,
            reclaimableVatCents,
            paidById: merged.paidById,
            jointReinvested: merged.jointReinvested,
            unitId: merged.unitId,
            productId: merged.productId,
            purchasedFor: merged.purchasedFor,
            notes: merged.notes,
            needsReview,
            reviewReason
          }
        });
        const movements = await syncStockMovements(tx, id, desired, "Expense updated");
        const investments = await rebuildAutoInvestments(tx, { ...updated, category });
        const full = await tx.expense.findUniqueOrThrow({ where: { id }, include: expenseInclude });
        return { expense: full, movements, investments };
      });
      await audit("UPDATE", "expenses", id, before, result.expense);
      for (const m of result.movements) await audit("CREATE", "stock_movements", m.id, void 0, m);
      for (const i of result.investments.deleted) await audit("DELETE", "investments", i.id, i, void 0);
      for (const i of result.investments.created) await audit("CREATE", "investments", i.id, void 0, i);
      res.json({ expense: serializeExpense(result.expense) });
    } catch (err2) {
      next(err2);
    }
  }
);
expensesRouter.post(
  "/:id/void",
  validate({ params: idParam4, body: VoidSchema2 }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const before = await prisma.expense.findUnique({ where: { id } });
      if (!before) throw notFound("Expense");
      if (before.status === "VOID") throw conflict("ALREADY_VOID", "Expense is already voided");
      const result = await prisma.$transaction(async (tx) => {
        const expense = await tx.expense.update({
          where: { id },
          data: { status: "VOID", voidReason: reason },
          include: expenseInclude
        });
        const voidedInvestments = await tx.investment.findMany({
          where: { expenseId: id, auto: true, status: "ACTIVE" }
        });
        if (voidedInvestments.length > 0) {
          await tx.investment.updateMany({
            where: { id: { in: voidedInvestments.map((i) => i.id) } },
            data: { status: "VOID" }
          });
        }
        const movements = await syncStockMovements(tx, id, null, "Expense voided");
        return { expense, voidedInvestments, movements };
      });
      await audit("VOID", "expenses", id, before, result.expense);
      for (const i of result.voidedInvestments) {
        await audit("VOID", "investments", i.id, i, { ...i, status: "VOID", reason });
      }
      for (const m of result.movements) await audit("CREATE", "stock_movements", m.id, void 0, m);
      res.json({ expense: serializeExpense(result.expense) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/investments/router.ts
init_db();
init_context();
init_errors();
import { Router as Router11 } from "express";
import { z as z11 } from "zod";
init_audit();
var investmentsRouter = Router11();
investmentsRouter.use(requireAuth("ADMIN", "ACCOUNTANT"));
var ISO_DATE_RE3 = /^\d{4}-\d{2}-\d{2}$/;
var isoDate6 = z11.string().regex(ISO_DATE_RE3, "Expected YYYY-MM-DD");
var idParam5 = z11.object({ id: z11.coerce.number().int().positive() });
var INVESTMENT_CATEGORIES = ["UNITS", "SPARE_PARTS", "TOOLS", "EXPENSES", "CASH_INJECTED"];
var ListQuery = z11.object({
  page: z11.coerce.number().int().min(1).default(1),
  pageSize: z11.coerce.number().int().min(1).max(200).default(50),
  from: isoDate6.optional(),
  to: isoDate6.optional(),
  holderId: z11.coerce.number().int().positive().optional(),
  category: z11.enum(INVESTMENT_CATEGORIES).optional(),
  isJoint: z11.enum(["true", "false"]).transform((v) => v === "true").optional()
});
var CreateInvestmentSchema = z11.object({
  date: isoDate6,
  holderId: z11.number().int().positive().nullish(),
  isJoint: z11.boolean().default(false),
  category: z11.enum(INVESTMENT_CATEGORIES),
  amountCents: z11.number().int().positive(),
  note: z11.string().trim().max(500).nullish(),
  unitId: z11.number().int().positive().nullish(),
  expenseId: z11.number().int().positive().nullish()
});
var UpdateInvestmentSchema = CreateInvestmentSchema.partial();
var VoidSchema3 = z11.object({ reason: z11.string().trim().min(1).max(500) });
var investmentInclude = {
  holder: { select: { id: true, name: true, kind: true } },
  expense: { select: { id: true, description: true, vendor: true, expenseDate: true } },
  unit: { select: { id: true, code: true, brand: true } }
};
function serializeInvestment(i) {
  return {
    ...i,
    date: i.date.toISOString().slice(0, 10),
    expense: i.expense ? {
      ...i.expense,
      expenseDate: i.expense.expenseDate ? i.expense.expenseDate.toISOString().slice(0, 10) : null
    } : null
  };
}
async function resolveOwnership(holderId, isJoint) {
  if (isJoint) {
    if (holderId != null) {
      throw badRequest("JOINT_HAS_HOLDER", "A joint investment cannot have a holder \u2014 omit holderId");
    }
    return { holderId: null, isJoint: true };
  }
  if (holderId == null) {
    throw badRequest("HOLDER_REQUIRED", "Give a holderId, or set isJoint for a joint investment");
  }
  const holder = await prisma.moneyHolder.findUnique({ where: { id: holderId } });
  if (!holder) throw badRequest("BAD_HOLDER", "Money holder not found");
  if (holder.kind !== "PARTNER") {
    throw badRequest("NOT_A_PARTNER", "Investments can only be recorded for partner holders");
  }
  return { holderId, isJoint: false };
}
async function assertUnitExists2(unitId) {
  const unit = await prisma.unit.findUnique({ where: { id: unitId } });
  if (!unit) throw badRequest("BAD_UNIT", "Unit not found");
}
async function assertExpenseExists(expenseId) {
  const expense = await prisma.expense.findUnique({ where: { id: expenseId } });
  if (!expense) throw badRequest("BAD_EXPENSE", "Expense not found");
}
async function loadManualRow(id) {
  const row = await prisma.investment.findUnique({ where: { id } });
  if (!row) throw notFound("Investment");
  if (row.auto) throw conflict("AUTO_ROW", "managed by its expense/unit");
  return row;
}
investmentsRouter.get("/", validate({ query: ListQuery }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (query.from || query.to) {
      where.date = {
        ...query.from ? { gte: /* @__PURE__ */ new Date(`${query.from}T00:00:00Z`) } : {},
        ...query.to ? { lte: /* @__PURE__ */ new Date(`${query.to}T00:00:00Z`) } : {}
      };
    }
    if (query.holderId !== void 0) where.holderId = query.holderId;
    if (query.category !== void 0) where.category = query.category;
    if (query.isJoint !== void 0) where.isJoint = query.isJoint;
    const activeWhere = { AND: [where, { status: "ACTIVE" }] };
    const [rows, total, byHolderRaw, jointAgg] = await Promise.all([
      prisma.investment.findMany({
        where,
        include: investmentInclude,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize
      }),
      prisma.investment.count({ where }),
      prisma.investment.groupBy({
        by: ["holderId"],
        where: { AND: [activeWhere, { isJoint: false, holderId: { not: null } }] },
        _sum: { amountCents: true }
      }),
      prisma.investment.aggregate({
        where: { AND: [activeWhere, { isJoint: true }] },
        _sum: { amountCents: true }
      })
    ]);
    const holderIds = byHolderRaw.map((g) => g.holderId).filter((id) => id != null);
    const holders = holderIds.length > 0 ? await prisma.moneyHolder.findMany({
      where: { id: { in: holderIds } },
      select: { id: true, name: true, kind: true }
    }) : [];
    const holderById = new Map(holders.map((h) => [h.id, h]));
    const byHolder = byHolderRaw.flatMap((g) => {
      const holder = g.holderId != null ? holderById.get(g.holderId) : void 0;
      return holder ? [{ holder, totalCents: g._sum.amountCents ?? 0 }] : [];
    }).sort((a, b) => a.holder.name.localeCompare(b.holder.name));
    res.json({
      investments: rows.map(serializeInvestment),
      total,
      page: query.page,
      pageSize: query.pageSize,
      sums: {
        byHolder,
        jointCents: jointAgg._sum.amountCents ?? 0
      }
    });
  } catch (err2) {
    next(err2);
  }
});
investmentsRouter.post("/", validate({ body: CreateInvestmentSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const ownership = await resolveOwnership(body.holderId ?? null, body.isJoint);
    if (body.unitId != null) await assertUnitExists2(body.unitId);
    if (body.expenseId != null) await assertExpenseExists(body.expenseId);
    const investment = await prisma.investment.create({
      data: {
        date: /* @__PURE__ */ new Date(`${body.date}T00:00:00Z`),
        holderId: ownership.holderId,
        isJoint: ownership.isJoint,
        category: body.category,
        amountCents: body.amountCents,
        note: body.note || null,
        unitId: body.unitId ?? null,
        expenseId: body.expenseId ?? null,
        auto: false,
        source: "WEB",
        createdById: currentUserId() ?? null
      },
      include: investmentInclude
    });
    await audit("CREATE", "investments", investment.id, void 0, investment);
    res.status(201).json({ investment: serializeInvestment(investment) });
  } catch (err2) {
    next(err2);
  }
});
investmentsRouter.put(
  "/:id",
  validate({ params: idParam5, body: UpdateInvestmentSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await loadManualRow(id);
      if (before.status === "VOID") {
        throw conflict("INVESTMENT_VOID", "Cannot edit a voided investment");
      }
      const isJoint = body.isJoint ?? before.isJoint;
      const holderProvided = body.holderId !== void 0;
      const holderId = holderProvided ? body.holderId ?? null : isJoint ? null : before.holderId;
      const ownership = await resolveOwnership(holderId, isJoint);
      const unitId = body.unitId === void 0 ? before.unitId : body.unitId;
      if (unitId != null && unitId !== before.unitId) await assertUnitExists2(unitId);
      const expenseId = body.expenseId === void 0 ? before.expenseId : body.expenseId;
      if (expenseId != null && expenseId !== before.expenseId) await assertExpenseExists(expenseId);
      const investment = await prisma.investment.update({
        where: { id },
        data: {
          date: body.date !== void 0 ? /* @__PURE__ */ new Date(`${body.date}T00:00:00Z`) : before.date,
          holderId: ownership.holderId,
          isJoint: ownership.isJoint,
          category: body.category ?? before.category,
          amountCents: body.amountCents ?? before.amountCents,
          note: body.note === void 0 ? before.note : body.note || null,
          unitId,
          expenseId
        },
        include: investmentInclude
      });
      await audit("UPDATE", "investments", id, before, investment);
      res.json({ investment: serializeInvestment(investment) });
    } catch (err2) {
      next(err2);
    }
  }
);
investmentsRouter.post(
  "/:id/void",
  validate({ params: idParam5, body: VoidSchema3 }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const before = await loadManualRow(id);
      if (before.status === "VOID") throw conflict("ALREADY_VOID", "Investment is already voided");
      const investment = await prisma.investment.update({
        where: { id },
        data: { status: "VOID" },
        include: investmentInclude
      });
      await audit("VOID", "investments", id, before, { ...investment, voidReason: reason });
      res.json({ investment: serializeInvestment(investment) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/cash/router.ts
init_db();
init_errors();
import { Router as Router12 } from "express";
init_audit();
init_context();

// src/modules/cash/schemas.ts
import { z as z12 } from "zod";
var isoDate7 = z12.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
function blankAsUndefined(schema) {
  return z12.preprocess((v) => v === "" ? void 0 : v, schema);
}
var IdParamSchema = z12.object({ id: z12.coerce.number().int().positive() });
var pagination = {
  page: blankAsUndefined(z12.coerce.number().int().min(1).default(1)),
  pageSize: blankAsUndefined(z12.coerce.number().int().min(1).max(200).default(50))
};
var optionalId = blankAsUndefined(z12.coerce.number().int().positive().optional());
var optionalDate = blankAsUndefined(isoDate7.optional());
var LedgerQuerySchema = z12.object({
  holderId: optionalId,
  from: optionalDate,
  to: optionalDate,
  ...pagination
});
var HandoverListQuerySchema = z12.object({
  holderId: optionalId,
  fromHolderId: optionalId,
  toHolderId: optionalId,
  from: optionalDate,
  to: optionalDate,
  status: blankAsUndefined(z12.enum(["ACTIVE", "VOID"]).optional()),
  ...pagination
});
var CreateHandoverSchema = z12.object({
  date: isoDate7,
  fromHolderId: z12.number().int().positive(),
  toHolderId: z12.number().int().positive(),
  amountCents: z12.number().int().positive("Handover amount must be positive"),
  note: z12.string().max(500).nullish(),
  /** Set true to allow handing over more than the holder currently holds (OVERDRAWN warning). */
  force: z12.boolean().optional()
});
var VoidSchema4 = z12.object({ reason: z12.string().min(1).max(500) });

// src/modules/cash/service.ts
init_src();
init_db();
init_settings();
var DEFAULT_ALERT_AFTER_DAYS = 7;
async function getAlertAfterDays() {
  const cash = await getSetting("cash", {
    alertAfterDays: DEFAULT_ALERT_AFTER_DAYS
  });
  const n = Number(cash?.alertAfterDays);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_ALERT_AFTER_DAYS;
}
function oldestUnsettledDate(paymentsAsc, handedOverCents) {
  let cumulative = 0;
  for (const p of paymentsAsc) {
    cumulative += p.amountCents;
    if (cumulative > handedOverCents) return p.date.toISOString().slice(0, 10);
  }
  return null;
}
async function computeBalances() {
  const [alertAfterDays, holders, paymentSums, handoverOutSums, handoverInSums] = await Promise.all([
    getAlertAfterDays(),
    prisma.moneyHolder.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }]
    }),
    prisma.payment.groupBy({
      by: ["receivedById"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    }),
    prisma.cashHandover.groupBy({
      by: ["fromHolderId"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    }),
    prisma.cashHandover.groupBy({
      by: ["toHolderId"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    })
  ]);
  const receivedBy = new Map(
    paymentSums.map((r) => [r.receivedById, r._sum.amountCents ?? 0])
  );
  const handedOverBy = new Map(
    handoverOutSums.map((r) => [r.fromHolderId, r._sum.amountCents ?? 0])
  );
  const handedInTo = new Map(
    handoverInSums.map((r) => [r.toHolderId, r._sum.amountCents ?? 0])
  );
  const walkHolderIds = holders.filter((h) => h.kind !== "COMPANY" && receivedBy.has(h.id)).map((h) => h.id);
  const paymentsAsc = walkHolderIds.length > 0 ? await prisma.payment.findMany({
    where: { status: "ACTIVE", receivedById: { in: walkHolderIds } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { receivedById: true, amountCents: true, date: true }
  }) : [];
  const paymentsByHolder = /* @__PURE__ */ new Map();
  for (const p of paymentsAsc) {
    const list = paymentsByHolder.get(p.receivedById);
    if (list) list.push(p);
    else paymentsByHolder.set(p.receivedById, [p]);
  }
  const today = todayInHelsinki();
  const alertCutoff = addDays(today, -alertAfterDays);
  const balances = holders.map((h) => {
    const holder = { id: h.id, name: h.name, kind: h.kind };
    if (h.kind === "COMPANY") {
      const receivedCents2 = (receivedBy.get(h.id) ?? 0) + (handedInTo.get(h.id) ?? 0);
      return {
        holder,
        receivedCents: receivedCents2,
        handedOverCents: 0,
        holdingCents: receivedCents2,
        oldestUnsettledDate: null,
        overdueAlert: false
      };
    }
    const receivedCents = receivedBy.get(h.id) ?? 0;
    const handedOverCents = handedOverBy.get(h.id) ?? 0;
    const holdingCents = receivedCents - handedOverCents;
    const oldest = oldestUnsettledDate(paymentsByHolder.get(h.id) ?? [], handedOverCents);
    const overdueAlert = holdingCents > 0 && oldest !== null && compareISO(oldest, alertCutoff) < 0;
    return {
      holder,
      receivedCents,
      handedOverCents,
      holdingCents,
      oldestUnsettledDate: oldest,
      overdueAlert
    };
  });
  return { balances, alertAfterDays };
}
async function currentHoldingCents(holder) {
  const [paymentSum, outSum, inSum] = await Promise.all([
    prisma.payment.aggregate({
      where: { status: "ACTIVE", receivedById: holder.id },
      _sum: { amountCents: true }
    }),
    prisma.cashHandover.aggregate({
      where: { status: "ACTIVE", fromHolderId: holder.id },
      _sum: { amountCents: true }
    }),
    prisma.cashHandover.aggregate({
      where: { status: "ACTIVE", toHolderId: holder.id },
      _sum: { amountCents: true }
    })
  ]);
  const received = paymentSum._sum.amountCents ?? 0;
  if (holder.kind === "COMPANY") {
    return received + (inSum._sum.amountCents ?? 0);
  }
  return received - (outSum._sum.amountCents ?? 0);
}
function receiptDescription(p) {
  if (p.entry?.description) return p.entry.description;
  if (p.invoice) return `Invoice ${p.invoice.numberFormatted}`;
  if (p.sale) return p.sale.number;
  return p.note ?? p.reference ?? null;
}
function receiptCounterparty(p) {
  return p.entry?.customer?.name ?? p.entry?.customerName ?? p.invoice?.customer?.name ?? p.sale?.customer?.name ?? null;
}
function dateFilter(filter4) {
  if (!filter4.from && !filter4.to) return {};
  const range = {};
  if (filter4.from) range.gte = /* @__PURE__ */ new Date(`${filter4.from}T00:00:00Z`);
  if (filter4.to) range.lte = /* @__PURE__ */ new Date(`${filter4.to}T00:00:00Z`);
  return { date: range };
}
var KIND_ORDER = { RECEIPT: 0, HANDOVER_OUT: 1, HANDOVER_IN: 2 };
async function buildLedger(filter4) {
  const paymentWhere = {
    status: "ACTIVE",
    ...filter4.holderId !== void 0 ? { receivedById: filter4.holderId } : {},
    ...dateFilter(filter4)
  };
  const handoverWhere = {
    status: "ACTIVE",
    ...filter4.holderId !== void 0 ? { OR: [{ fromHolderId: filter4.holderId }, { toHolderId: filter4.holderId }] } : {},
    ...dateFilter(filter4)
  };
  const [payments, handovers] = await Promise.all([
    prisma.payment.findMany({
      where: paymentWhere,
      select: {
        id: true,
        date: true,
        createdAt: true,
        amountCents: true,
        note: true,
        reference: true,
        entryId: true,
        saleId: true,
        invoiceId: true,
        entry: { select: { description: true, customerName: true, customer: { select: { name: true } } } },
        sale: { select: { number: true, customer: { select: { name: true } } } },
        invoice: { select: { numberFormatted: true, customer: { select: { name: true } } } }
      }
    }),
    prisma.cashHandover.findMany({
      where: handoverWhere,
      select: {
        id: true,
        date: true,
        createdAt: true,
        amountCents: true,
        note: true,
        fromHolderId: true,
        toHolderId: true,
        fromHolder: { select: { name: true } },
        toHolder: { select: { name: true } }
      }
    })
  ]);
  const items = [];
  for (const p of payments) {
    const link = {};
    if (p.entryId !== null) link.entryId = p.entryId;
    if (p.saleId !== null) link.saleId = p.saleId;
    if (p.invoiceId !== null) link.invoiceId = p.invoiceId;
    items.push({
      createdAt: p.createdAt,
      row: {
        date: p.date.toISOString().slice(0, 10),
        kind: "RECEIPT",
        amountCents: p.amountCents,
        counterparty: receiptCounterparty(p),
        description: receiptDescription(p),
        link
      }
    });
  }
  for (const h of handovers) {
    const date = h.date.toISOString().slice(0, 10);
    const emitOut = filter4.holderId === void 0 || h.fromHolderId === filter4.holderId;
    const emitIn = filter4.holderId === void 0 || h.toHolderId === filter4.holderId;
    if (emitOut) {
      items.push({
        createdAt: h.createdAt,
        row: {
          date,
          kind: "HANDOVER_OUT",
          amountCents: h.amountCents,
          counterparty: h.toHolder.name,
          description: h.note ?? null,
          link: { handoverId: h.id }
        }
      });
    }
    if (emitIn) {
      items.push({
        createdAt: h.createdAt,
        row: {
          date,
          kind: "HANDOVER_IN",
          amountCents: h.amountCents,
          counterparty: h.fromHolder.name,
          description: h.note ?? null,
          link: { handoverId: h.id }
        }
      });
    }
  }
  items.sort((a, b) => {
    if (a.row.date !== b.row.date) return a.row.date < b.row.date ? 1 : -1;
    const t2 = b.createdAt.getTime() - a.createdAt.getTime();
    if (t2 !== 0) return t2;
    return KIND_ORDER[a.row.kind] - KIND_ORDER[b.row.kind];
  });
  return items.map((i) => i.row);
}
var handoverInclude = {
  fromHolder: { select: { id: true, name: true, kind: true } },
  toHolder: { select: { id: true, name: true, kind: true } }
};
function serializeHandover(h) {
  return {
    id: h.id,
    date: h.date.toISOString().slice(0, 10),
    fromHolderId: h.fromHolderId,
    fromHolder: h.fromHolder,
    toHolderId: h.toHolderId,
    toHolder: h.toHolder,
    amountCents: h.amountCents,
    note: h.note,
    status: h.status,
    createdById: h.createdById,
    createdAt: h.createdAt.toISOString()
  };
}

// src/modules/cash/router.ts
var cashRouter = Router12();
cashRouter.use(requireAuth("ADMIN", "ACCOUNTANT"));
cashRouter.get("/balances", async (_req, res, next) => {
  try {
    const { balances, alertAfterDays } = await computeBalances();
    res.json({ balances, alertAfterDays });
  } catch (err2) {
    next(err2);
  }
});
cashRouter.get("/ledger", validate({ query: LedgerQuerySchema }), async (req, res, next) => {
  try {
    const q = req.query;
    if (q.holderId !== void 0) {
      const holder = await prisma.moneyHolder.findUnique({ where: { id: q.holderId } });
      if (!holder) throw notFound("Money holder");
    }
    const allRows = await buildLedger({ holderId: q.holderId, from: q.from, to: q.to });
    const start = (q.page - 1) * q.pageSize;
    res.json({
      rows: allRows.slice(start, start + q.pageSize),
      total: allRows.length,
      page: q.page,
      pageSize: q.pageSize
    });
  } catch (err2) {
    next(err2);
  }
});
cashRouter.get("/handovers", validate({ query: HandoverListQuerySchema }), async (req, res, next) => {
  try {
    const q = req.query;
    const date = {};
    if (q.from) date.gte = /* @__PURE__ */ new Date(`${q.from}T00:00:00Z`);
    if (q.to) date.lte = /* @__PURE__ */ new Date(`${q.to}T00:00:00Z`);
    const where = {
      ...q.status ? { status: q.status } : {},
      ...q.holderId !== void 0 ? { OR: [{ fromHolderId: q.holderId }, { toHolderId: q.holderId }] } : {},
      ...q.fromHolderId !== void 0 ? { fromHolderId: q.fromHolderId } : {},
      ...q.toHolderId !== void 0 ? { toHolderId: q.toHolderId } : {},
      ...q.from || q.to ? { date } : {}
    };
    const [rows, total] = await Promise.all([
      prisma.cashHandover.findMany({
        where,
        include: handoverInclude,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize
      }),
      prisma.cashHandover.count({ where })
    ]);
    res.json({ handovers: rows.map(serializeHandover), total, page: q.page, pageSize: q.pageSize });
  } catch (err2) {
    next(err2);
  }
});
cashRouter.post(
  "/handovers",
  requireAuth("ADMIN"),
  validate({ body: CreateHandoverSchema }),
  async (req, res, next) => {
    try {
      const body = req.body;
      if (body.fromHolderId === body.toHolderId) {
        throw badRequest("SAME_HOLDER", "Cannot hand over money from a holder to itself");
      }
      const [fromHolder, toHolder] = await Promise.all([
        prisma.moneyHolder.findUnique({ where: { id: body.fromHolderId } }),
        prisma.moneyHolder.findUnique({ where: { id: body.toHolderId } })
      ]);
      if (!fromHolder) throw badRequest("BAD_HOLDER", "From-holder not found");
      if (!toHolder) throw badRequest("BAD_HOLDER", "To-holder not found");
      const holdingCents = await currentHoldingCents(fromHolder);
      if (body.amountCents > holdingCents && body.force !== true) {
        throw new AppError(
          409,
          "OVERDRAWN",
          `${fromHolder.name} is only holding ${holdingCents} cents \u2014 handing over more needs force`,
          { holdingCents }
        );
      }
      const handover = await prisma.cashHandover.create({
        data: {
          date: /* @__PURE__ */ new Date(`${body.date}T00:00:00Z`),
          fromHolderId: body.fromHolderId,
          toHolderId: body.toHolderId,
          amountCents: body.amountCents,
          note: body.note ?? null,
          createdById: currentUserId() ?? null
        },
        include: handoverInclude
      });
      const serialized = serializeHandover(handover);
      await audit("HANDOVER", "cash_handovers", handover.id, void 0, serialized);
      const { balances } = await computeBalances();
      res.status(201).json({ handover: serialized, balances });
    } catch (err2) {
      next(err2);
    }
  }
);
cashRouter.post(
  "/handovers/:id/void",
  requireAuth("ADMIN"),
  validate({ params: IdParamSchema, body: VoidSchema4 }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const before = await prisma.cashHandover.findUnique({ where: { id }, include: handoverInclude });
      if (!before) throw notFound("Handover");
      if (before.status === "VOID") throw conflict("ALREADY_VOID", "Handover is already void");
      const handover = await prisma.cashHandover.update({
        where: { id },
        data: { status: "VOID" },
        include: handoverInclude
      });
      const serialized = serializeHandover(handover);
      await audit("VOID", "cash_handovers", id, serializeHandover(before), {
        ...serialized,
        voidReason: reason
      });
      res.json({ handover: serialized });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/products/router.ts
init_src();
init_db();
init_errors();
import { Router as Router14 } from "express";
init_audit();
init_entries();

// src/modules/products/schemas.ts
import { z as z13 } from "zod";
var idParam6 = z13.object({ id: z13.coerce.number().int().positive() });
var barcodeParams = z13.object({
  id: z13.coerce.number().int().positive(),
  barcodeId: z13.coerce.number().int().positive()
});
var codeParam = z13.object({ code: z13.string().trim().min(1).max(64) });
var boolQuery3 = z13.enum(["true", "false"]).transform((v) => v === "true").optional();
var ProductListQuery = z13.object({
  page: z13.coerce.number().int().min(1).default(1),
  pageSize: z13.coerce.number().int().min(1).max(200).default(50),
  q: z13.string().trim().max(200).optional(),
  category: z13.string().trim().max(100).optional(),
  active: boolQuery3,
  lowStock: boolQuery3
});
var BarcodeInput = z13.object({
  barcode: z13.string().trim().min(1).max(64),
  type: z13.enum(["EAN13", "CODE128", "OTHER"]).optional()
});
var CreateProductSchema = z13.object({
  sku: z13.string().trim().min(1).max(40).optional(),
  nameEn: z13.string().trim().min(1).max(200),
  nameFi: z13.string().trim().max(200).nullish(),
  category: z13.string().trim().max(100).nullish(),
  brand: z13.string().trim().max(100).nullish(),
  compatibleUnits: z13.string().trim().max(500).nullish(),
  costCents: z13.number().int().min(0).nullish(),
  priceCents: z13.number().int().min(0),
  wholesaleCents: z13.number().int().min(0).nullish(),
  vatRateBp: z13.number().int().min(0).max(1e4).optional(),
  trackStock: z13.boolean().default(true),
  reorderLevel: z13.number().int().min(0).default(0),
  location: z13.string().trim().max(100).nullish(),
  supplierId: z13.number().int().positive().nullish(),
  barcodes: z13.array(BarcodeInput).max(20).optional(),
  initialStock: z13.number().int().min(0).optional(),
  active: z13.boolean().default(true)
});
var UpdateProductSchema = CreateProductSchema.omit({ initialStock: true }).partial();
var LabelQuery = z13.object({
  qty: z13.coerce.number().int().min(1).max(120).default(1)
});
var SupplierListQuery = z13.object({
  page: z13.coerce.number().int().min(1).default(1),
  pageSize: z13.coerce.number().int().min(1).max(200).default(50),
  q: z13.string().trim().max(200).optional(),
  active: boolQuery3
});
var CreateSupplierSchema = z13.object({
  name: z13.string().trim().min(1).max(120),
  contact: z13.string().trim().max(200).nullish(),
  email: z13.string().trim().email().max(200).nullish(),
  notes: z13.string().trim().max(2e3).nullish(),
  active: z13.boolean().default(true)
});
var UpdateSupplierSchema = CreateSupplierSchema.partial();

// src/modules/products/service.ts
init_src();
init_db();
init_context();
init_errors();
import { Prisma as Prisma3 } from "@prisma/client";
var productInclude = {
  supplier: { select: { id: true, name: true, active: true } },
  barcodes: { select: { id: true, barcode: true, type: true }, orderBy: { id: "asc" } }
};
var movementInclude = {
  product: { select: { id: true, sku: true, nameEn: true, trackStock: true } },
  supplier: { select: { id: true, name: true } },
  unit: { select: { id: true, code: true, brand: true } },
  saleLine: { select: { id: true, saleId: true } },
  expense: { select: { id: true, description: true } },
  creditNote: { select: { id: true, numberFormatted: true } }
};
function serializeProduct(product, rawQty) {
  return {
    ...product,
    stockQty: product.trackStock ? rawQty : null,
    stockValueCents: product.trackStock ? rawQty * (product.costCents ?? 0) : null,
    lowStock: product.trackStock ? rawQty <= product.reorderLevel : false
  };
}
async function stockQtyMap(db, productIds) {
  const map = /* @__PURE__ */ new Map();
  if (productIds.length === 0) return map;
  const grouped = await db.stockMovement.groupBy({
    by: ["productId"],
    where: { productId: { in: productIds } },
    _sum: { qty: true }
  });
  for (const row of grouped) map.set(row.productId, row._sum.qty ?? 0);
  return map;
}
async function getProductOrThrow(id) {
  const product = await prisma.product.findUnique({ where: { id }, include: productInclude });
  if (!product) throw notFound("Product");
  return product;
}
async function assertSupplierUsable(db, supplierId) {
  const supplier = await db.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier || !supplier.active) {
    throw badRequest("BAD_SUPPLIER", "Supplier not found or inactive");
  }
}
var SKU_RE = /^P-(\d+)$/;
async function generateSku(db) {
  const rows = await db.product.findMany({
    where: { sku: { startsWith: "P-" } },
    select: { sku: true }
  });
  let max = 0;
  for (const row of rows) {
    const match = SKU_RE.exec(row.sku);
    if (!match) continue;
    const n = Number(match[1]);
    if (Number.isSafeInteger(n)) max = Math.max(max, n);
  }
  return `P-${String(max + 1).padStart(6, "0")}`;
}
function normalizeBarcodes(inputs) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const input of inputs) {
    const barcode = input.barcode.trim();
    if (seen.has(barcode)) {
      throw new AppError(409, "DUPLICATE_BARCODE", `Barcode "${barcode}" appears twice in the request`, {
        conflicts: [{ barcode, product: null }]
      });
    }
    seen.add(barcode);
    let type;
    if (input.type === "EAN13" || input.type === void 0 && /^\d{13}$/.test(barcode)) {
      if (!isValidEan13(barcode)) {
        throw badRequest("BAD_EAN13", `"${barcode}" is not a valid EAN-13 barcode (checksum failed)`);
      }
      type = "EAN13";
    } else {
      type = input.type ?? "OTHER";
    }
    out.push({ barcode, type });
  }
  return out;
}
async function assertBarcodesAvailable(db, codes, excludeProductId) {
  if (codes.length === 0) return;
  const clashes = await db.productBarcode.findMany({
    where: {
      barcode: { in: codes },
      ...excludeProductId !== void 0 ? { productId: { not: excludeProductId } } : {}
    },
    include: { product: { select: { id: true, sku: true, nameEn: true } } }
  });
  if (clashes.length > 0) {
    const first = clashes[0];
    throw new AppError(
      409,
      "DUPLICATE_BARCODE",
      `Barcode "${first.barcode}" already belongs to ${first.product.sku} \u2014 ${first.product.nameEn}`,
      { conflicts: clashes.map((c) => ({ barcode: c.barcode, type: c.type, product: c.product })) }
    );
  }
}
function uniqueTarget(err2) {
  if (!(err2 instanceof Prisma3.PrismaClientKnownRequestError) || err2.code !== "P2002") return null;
  const target = err2.meta?.target;
  if (Array.isArray(target)) return target.map(String).join(",");
  return typeof target === "string" ? target : "unknown";
}
async function withUniqueRetry(autoSku, fn) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (err2) {
      const target = uniqueTarget(err2);
      if (target === null) throw err2;
      if (target.includes("sku")) {
        if (autoSku && attempt < 3) continue;
        throw conflict("DUPLICATE_SKU", "SKU is already in use");
      }
      if (target.includes("barcode")) {
        throw new AppError(409, "DUPLICATE_BARCODE", "Barcode is already in use by another product");
      }
      throw conflict("DUPLICATE", "Unique constraint violated");
    }
  }
}
async function createProduct(input, vatRateBp) {
  const initialStock = input.initialStock ?? 0;
  if (initialStock > 0 && !input.trackStock) {
    throw badRequest("NOT_STOCK_TRACKED", "Opening stock needs a stock-tracked product");
  }
  const barcodes = normalizeBarcodes(input.barcodes ?? []);
  return withUniqueRetry(
    input.sku == null,
    () => prisma.$transaction(async (tx) => {
      const sku = input.sku ?? await generateSku(tx);
      if (input.sku != null) {
        const clash = await tx.product.findUnique({ where: { sku }, select: { id: true } });
        if (clash) throw conflict("DUPLICATE_SKU", `SKU "${sku}" is already in use`);
      }
      await assertBarcodesAvailable(
        tx,
        barcodes.map((b) => b.barcode)
      );
      const created = await tx.product.create({
        data: {
          sku,
          nameEn: input.nameEn,
          nameFi: input.nameFi || null,
          category: input.category || null,
          brand: input.brand || null,
          compatibleUnits: input.compatibleUnits || null,
          costCents: input.costCents ?? null,
          priceCents: input.priceCents,
          wholesaleCents: input.wholesaleCents ?? null,
          vatRateBp,
          trackStock: input.trackStock,
          reorderLevel: input.reorderLevel,
          location: input.location || null,
          supplierId: input.supplierId ?? null,
          active: input.active
        }
      });
      if (barcodes.length > 0) {
        await tx.productBarcode.createMany({
          data: barcodes.map((b) => ({ productId: created.id, barcode: b.barcode, type: b.type }))
        });
      }
      let movement = null;
      if (initialStock > 0) {
        movement = await tx.stockMovement.create({
          data: {
            productId: created.id,
            type: "IMPORT",
            qty: initialStock,
            unitCostCents: input.costCents ?? null,
            notes: "Opening stock",
            createdById: currentUserId() ?? null
          }
        });
      }
      const product = await tx.product.findUniqueOrThrow({
        where: { id: created.id },
        include: productInclude
      });
      return { product, movement };
    })
  );
}
async function updateProduct(before, input) {
  const barcodes = input.barcodes === void 0 ? null : normalizeBarcodes(input.barcodes);
  return withUniqueRetry(
    false,
    () => prisma.$transaction(async (tx) => {
      if (input.sku !== void 0 && input.sku !== before.sku) {
        const clash = await tx.product.findUnique({ where: { sku: input.sku }, select: { id: true } });
        if (clash && clash.id !== before.id) {
          throw conflict("DUPLICATE_SKU", `SKU "${input.sku}" is already in use`);
        }
      }
      if (barcodes) {
        await assertBarcodesAvailable(
          tx,
          barcodes.map((b) => b.barcode),
          before.id
        );
      }
      const data = {};
      if (input.sku !== void 0) data.sku = input.sku;
      if (input.nameEn !== void 0) data.nameEn = input.nameEn;
      if (input.nameFi !== void 0) data.nameFi = input.nameFi || null;
      if (input.category !== void 0) data.category = input.category || null;
      if (input.brand !== void 0) data.brand = input.brand || null;
      if (input.compatibleUnits !== void 0) data.compatibleUnits = input.compatibleUnits || null;
      if (input.costCents !== void 0) data.costCents = input.costCents ?? null;
      if (input.priceCents !== void 0) data.priceCents = input.priceCents;
      if (input.wholesaleCents !== void 0) data.wholesaleCents = input.wholesaleCents ?? null;
      if (input.vatRateBp !== void 0) data.vatRateBp = input.vatRateBp;
      if (input.trackStock !== void 0) data.trackStock = input.trackStock;
      if (input.reorderLevel !== void 0) data.reorderLevel = input.reorderLevel;
      if (input.location !== void 0) data.location = input.location || null;
      if (input.supplierId !== void 0) data.supplierId = input.supplierId ?? null;
      if (input.active !== void 0) data.active = input.active;
      await tx.product.update({ where: { id: before.id }, data });
      if (barcodes) {
        await tx.productBarcode.deleteMany({ where: { productId: before.id } });
        if (barcodes.length > 0) {
          await tx.productBarcode.createMany({
            data: barcodes.map((b) => ({ productId: before.id, barcode: b.barcode, type: b.type }))
          });
        }
      }
      return tx.product.findUniqueOrThrow({ where: { id: before.id }, include: productInclude });
    })
  );
}

// src/modules/products/pdf.ts
init_errors();
init_pdf();
import bwipjs from "bwip-js";
var COLUMNS = 3;
async function buildLabelsPdf(spec) {
  let png;
  try {
    png = await bwipjs.toBuffer({
      bcid: "code128",
      text: spec.barcodeText,
      scale: 3,
      height: 10,
      includetext: true
    });
  } catch (err2) {
    throw new AppError(400, "LABEL_RENDER_FAILED", `Cannot render "${spec.barcodeText}" as Code128`, {
      cause: err2 instanceof Error ? err2.message : String(err2)
    });
  }
  const barcodeDataUrl = `data:image/png;base64,${png.toString("base64")}`;
  const labelCell = () => ({
    stack: [
      { text: spec.name, fontSize: 8, bold: true, alignment: "center", margin: [0, 0, 0, 2] },
      { text: pdfMoney(spec.priceCents), fontSize: 10, bold: true, alignment: "center", margin: [0, 0, 0, 4] },
      { image: "barcode", fit: [150, 48], alignment: "center" }
    ],
    margin: [4, 8, 4, 8]
  });
  const body = [];
  for (let i = 0; i < spec.qty; i += COLUMNS) {
    const row = [];
    for (let c = 0; c < COLUMNS; c += 1) {
      row.push(i + c < spec.qty ? labelCell() : { text: "" });
    }
    body.push(row);
  }
  const doc = {
    pageMargins: [20, 20, 20, 20],
    info: { title: `Labels ${spec.sku}` },
    images: { barcode: barcodeDataUrl },
    content: [
      {
        table: { widths: ["*", "*", "*"], body },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#cccccc",
          vLineColor: () => "#cccccc"
        }
      }
    ]
  };
  return buildPdf(doc);
}

// src/modules/products/suppliers.ts
init_db();
init_errors();
import { Router as Router13 } from "express";
import { Prisma as Prisma4 } from "@prisma/client";
init_audit();
var suppliersRouter = Router13();
var readRoles2 = requireAuth("ADMIN", "STAFF", "ACCOUNTANT");
var writeRoles2 = requireAuth("ADMIN", "STAFF");
var supplierInclude = {
  _count: { select: { products: true } }
};
function serializeSupplier(supplier) {
  const { _count, ...rest } = supplier;
  return { ...rest, productCount: _count.products };
}
function mapSupplierUnique(err2) {
  if (err2 instanceof Prisma4.PrismaClientKnownRequestError && err2.code === "P2002") {
    return conflict("DUPLICATE_SUPPLIER", "A supplier with this name already exists");
  }
  return err2;
}
suppliersRouter.get("/", readRoles2, validate({ query: SupplierListQuery }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (query.active !== void 0) where.active = query.active;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q } },
        { contact: { contains: query.q } },
        { email: { contains: query.q } }
      ];
    }
    const [total, rows] = await Promise.all([
      prisma.supplier.count({ where }),
      prisma.supplier.findMany({
        where,
        include: supplierInclude,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize
      })
    ]);
    res.json({
      suppliers: rows.map(serializeSupplier),
      total,
      page: query.page,
      pageSize: query.pageSize
    });
  } catch (err2) {
    next(err2);
  }
});
suppliersRouter.get("/:id", readRoles2, validate({ params: idParam6 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const supplier = await prisma.supplier.findUnique({ where: { id }, include: supplierInclude });
    if (!supplier) throw notFound("Supplier");
    res.json({ supplier: serializeSupplier(supplier) });
  } catch (err2) {
    next(err2);
  }
});
suppliersRouter.post("/", writeRoles2, validate({ body: CreateSupplierSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const clash = await prisma.supplier.findUnique({ where: { name: body.name } });
    if (clash) throw conflict("DUPLICATE_SUPPLIER", `Supplier "${body.name}" already exists`);
    const supplier = await prisma.supplier.create({
      data: {
        name: body.name,
        contact: body.contact || null,
        email: body.email || null,
        notes: body.notes || null,
        active: body.active
      },
      include: supplierInclude
    });
    await audit("CREATE", "suppliers", supplier.id, void 0, supplier);
    res.status(201).json({ supplier: serializeSupplier(supplier) });
  } catch (err2) {
    next(mapSupplierUnique(err2));
  }
});
suppliersRouter.put(
  "/:id",
  writeRoles2,
  validate({ params: idParam6, body: UpdateSupplierSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await prisma.supplier.findUnique({ where: { id } });
      if (!before) throw notFound("Supplier");
      if (body.name !== void 0 && body.name !== before.name) {
        const clash = await prisma.supplier.findUnique({ where: { name: body.name } });
        if (clash && clash.id !== id) {
          throw conflict("DUPLICATE_SUPPLIER", `Supplier "${body.name}" already exists`);
        }
      }
      const data = {};
      if (body.name !== void 0) data.name = body.name;
      if (body.contact !== void 0) data.contact = body.contact || null;
      if (body.email !== void 0) data.email = body.email || null;
      if (body.notes !== void 0) data.notes = body.notes || null;
      if (body.active !== void 0) data.active = body.active;
      const supplier = await prisma.supplier.update({ where: { id }, data, include: supplierInclude });
      await audit("UPDATE", "suppliers", id, before, supplier);
      res.json({ supplier: serializeSupplier(supplier) });
    } catch (err2) {
      next(mapSupplierUnique(err2));
    }
  }
);

// src/modules/products/router.ts
var productsRouter = Router14();
var readRoles3 = requireAuth("ADMIN", "STAFF", "ACCOUNTANT");
var writeRoles3 = requireAuth("ADMIN", "STAFF");
productsRouter.use("/suppliers", suppliersRouter);
productsRouter.get("/", readRoles3, validate({ query: ProductListQuery }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (query.active !== void 0) where.active = query.active;
    if (query.category) where.category = { equals: query.category };
    if (query.q) {
      where.OR = [
        { sku: { contains: query.q } },
        { nameEn: { contains: query.q } },
        { nameFi: { contains: query.q } },
        { brand: { contains: query.q } },
        { compatibleUnits: { contains: query.q } },
        { barcodes: { some: { barcode: { contains: query.q } } } }
      ];
    }
    if (query.lowStock !== void 0) {
      const candidates = await prisma.product.findMany({
        where: { ...where, ...query.lowStock ? { trackStock: true } : {} },
        include: productInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }]
      });
      const qtys2 = await stockQtyMap(
        prisma,
        candidates.map((p) => p.id)
      );
      const filtered = candidates.map((p) => serializeProduct(p, qtys2.get(p.id) ?? 0)).filter((p) => p.lowStock === query.lowStock);
      const start = (query.page - 1) * query.pageSize;
      res.json({
        products: filtered.slice(start, start + query.pageSize),
        total: filtered.length,
        page: query.page,
        pageSize: query.pageSize
      });
      return;
    }
    const [total, rows] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: productInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize
      })
    ]);
    const qtys = await stockQtyMap(
      prisma,
      rows.map((p) => p.id)
    );
    res.json({
      products: rows.map((p) => serializeProduct(p, qtys.get(p.id) ?? 0)),
      total,
      page: query.page,
      pageSize: query.pageSize
    });
  } catch (err2) {
    next(err2);
  }
});
productsRouter.get("/barcode/:code", readRoles3, validate({ params: codeParam }), async (req, res, next) => {
  try {
    const { code } = req.params;
    const match = await prisma.productBarcode.findUnique({
      where: { barcode: code },
      select: { productId: true }
    });
    let productId = match?.productId ?? null;
    if (productId === null) productId = parseInternalProductCode(code);
    const product = productId === null ? null : await prisma.product.findUnique({ where: { id: productId }, include: productInclude });
    if (!product) throw new AppError(404, "UNKNOWN_BARCODE", `No product matches "${code}"`);
    const qty = (await stockQtyMap(prisma, [product.id])).get(product.id) ?? 0;
    res.json({ product: serializeProduct(product, qty) });
  } catch (err2) {
    next(err2);
  }
});
productsRouter.get(
  "/:id/label",
  readRoles3,
  validate({ params: idParam6, query: LabelQuery }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { qty } = req.query;
      const product = await getProductOrThrow(id);
      const barcodeText = product.barcodes[0]?.barcode ?? internalProductCode(product.id);
      const pdf = await buildLabelsPdf({
        sku: product.sku,
        name: product.nameEn,
        // shelf labels show what the customer pays (VAT included)
        priceCents: addVatToNet(product.priceCents, product.vatRateBp).grossCents,
        barcodeText,
        qty
      });
      const safeSku = product.sku.replace(/[^A-Za-z0-9._-]+/g, "_");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="labels-${safeSku}.pdf"`);
      res.send(pdf);
    } catch (err2) {
      next(err2);
    }
  }
);
productsRouter.post(
  "/:id/barcodes",
  writeRoles3,
  validate({ params: idParam6, body: BarcodeInput }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      await getProductOrThrow(id);
      const [normalized] = normalizeBarcodes([body]);
      await assertBarcodesAvailable(prisma, [normalized.barcode]);
      const barcode = await withUniqueRetry(
        false,
        () => prisma.productBarcode.create({
          data: { productId: id, barcode: normalized.barcode, type: normalized.type }
        })
      );
      await audit("CREATE", "product_barcodes", barcode.id, void 0, barcode);
      res.status(201).json({ barcode });
    } catch (err2) {
      next(err2);
    }
  }
);
productsRouter.delete(
  "/:id/barcodes/:barcodeId",
  writeRoles3,
  validate({ params: barcodeParams }),
  async (req, res, next) => {
    try {
      const { id, barcodeId } = req.params;
      const row = await prisma.productBarcode.findUnique({ where: { id: barcodeId } });
      if (!row || row.productId !== id) throw notFound("Barcode");
      await prisma.productBarcode.delete({ where: { id: barcodeId } });
      await audit("DELETE", "product_barcodes", barcodeId, row);
      res.json({ ok: true });
    } catch (err2) {
      next(err2);
    }
  }
);
productsRouter.get("/:id", readRoles3, validate({ params: idParam6 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = await getProductOrThrow(id);
    const [qtys, movements] = await Promise.all([
      stockQtyMap(prisma, [id]),
      prisma.stockMovement.findMany({
        where: { productId: id },
        include: movementInclude,
        orderBy: { id: "desc" },
        take: 50
      })
    ]);
    res.json({ product: serializeProduct(product, qtys.get(id) ?? 0), movements });
  } catch (err2) {
    next(err2);
  }
});
productsRouter.post("/", writeRoles3, validate({ body: CreateProductSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    if (body.supplierId != null) await assertSupplierUsable(prisma, body.supplierId);
    const vatRateBp = body.vatRateBp ?? await vatRateOn(todayInHelsinki());
    const { product, movement } = await createProduct(body, vatRateBp);
    await audit("CREATE", "products", product.id, void 0, product);
    if (movement) await audit("CREATE", "stock_movements", movement.id, void 0, movement);
    res.status(201).json({ product: serializeProduct(product, movement?.qty ?? 0) });
  } catch (err2) {
    next(err2);
  }
});
productsRouter.put(
  "/:id",
  writeRoles3,
  validate({ params: idParam6, body: UpdateProductSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await getProductOrThrow(id);
      if (body.supplierId != null && body.supplierId !== before.supplierId) {
        await assertSupplierUsable(prisma, body.supplierId);
      }
      const product = await updateProduct(before, body);
      await audit("UPDATE", "products", id, before, product);
      const qty = (await stockQtyMap(prisma, [id])).get(id) ?? 0;
      res.json({ product: serializeProduct(product, qty) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/stock/router.ts
init_src();
init_db();
init_context();
init_errors();
import { Router as Router15 } from "express";
init_audit();

// src/modules/stock/schemas.ts
import { z as z14 } from "zod";
var ISO_DATE_RE4 = /^\d{4}-\d{2}-\d{2}$/;
var isoDate8 = z14.string().regex(ISO_DATE_RE4, "Expected YYYY-MM-DD");
var ReceiveSchema = z14.object({
  productId: z14.number().int().positive(),
  qty: z14.number().int().min(1),
  unitCostCents: z14.number().int().min(0).nullish(),
  supplierId: z14.number().int().positive().nullish(),
  shippingCents: z14.number().int().min(0).nullish(),
  customsCents: z14.number().int().min(0).nullish(),
  importVatCents: z14.number().int().min(0).nullish(),
  notes: z14.string().trim().max(2e3).nullish()
});
var AdjustSchema = z14.object({
  productId: z14.number().int().positive(),
  qty: z14.number().int().refine((v) => v !== 0, "Adjustment quantity cannot be zero"),
  // Presence is enforced in the handler so a missing reason is a stable 400 REASON_REQUIRED.
  reason: z14.string().trim().max(500).nullish(),
  notes: z14.string().trim().max(2e3).nullish()
});
var RepairUseSchema = z14.object({
  productId: z14.number().int().positive(),
  qty: z14.number().int().min(1),
  unitId: z14.number().int().positive().nullish(),
  notes: z14.string().trim().max(2e3).nullish()
});
var MovementListQuery = z14.object({
  page: z14.coerce.number().int().min(1).default(1),
  pageSize: z14.coerce.number().int().min(1).max(200).default(50),
  productId: z14.coerce.number().int().positive().optional(),
  type: z14.enum(["PURCHASE", "SALE", "RETURN", "ADJUSTMENT", "REPAIR_USE", "TRANSFER", "IMPORT"]).optional(),
  from: isoDate8.optional(),
  to: isoDate8.optional()
});

// src/modules/stock/router.ts
var stockRouter = Router15();
var readRoles4 = requireAuth("ADMIN", "STAFF", "ACCOUNTANT");
var writeRoles4 = requireAuth("ADMIN", "STAFF");
async function getTrackedProduct(productId) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw badRequest("BAD_PRODUCT", "Product not found");
  if (!product.trackStock) {
    throw badRequest("NOT_STOCK_TRACKED", "This product does not track stock (service item)");
  }
  return product;
}
async function serializedProductWithQty(productId) {
  const product = await prisma.product.findUniqueOrThrow({
    where: { id: productId },
    include: productInclude
  });
  const qty = (await stockQtyMap(prisma, [productId])).get(productId) ?? 0;
  return serializeProduct(product, qty);
}
function landedUnitCostCents(input) {
  const extrasCents = (input.shippingCents ?? 0) + (input.customsCents ?? 0) + (input.importVatCents ?? 0);
  if (input.unitCostCents == null && extrasCents === 0) return null;
  return roundHalfAwayFromZero((input.qty * (input.unitCostCents ?? 0) + extrasCents) / input.qty);
}
stockRouter.post("/receive", writeRoles4, validate({ body: ReceiveSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const product = await getTrackedProduct(body.productId);
    if (body.supplierId != null) {
      const supplier = await prisma.supplier.findUnique({ where: { id: body.supplierId } });
      if (!supplier) throw badRequest("BAD_SUPPLIER", "Supplier not found");
    }
    const landedCents = landedUnitCostCents(body);
    const movement = await prisma.$transaction(async (tx) => {
      const created = await tx.stockMovement.create({
        data: {
          productId: body.productId,
          type: "PURCHASE",
          qty: body.qty,
          unitCostCents: landedCents,
          shippingCents: body.shippingCents ?? null,
          customsCents: body.customsCents ?? null,
          importVatCents: body.importVatCents ?? null,
          supplierId: body.supplierId ?? null,
          notes: body.notes || null,
          createdById: currentUserId() ?? null
        },
        include: movementInclude
      });
      if (landedCents != null && landedCents !== product.costCents) {
        await tx.product.update({ where: { id: body.productId }, data: { costCents: landedCents } });
      }
      return created;
    });
    await audit("CREATE", "stock_movements", movement.id, void 0, movement);
    if (landedCents != null && landedCents !== product.costCents) {
      await audit(
        "UPDATE",
        "products",
        product.id,
        { costCents: product.costCents },
        { costCents: landedCents }
      );
    }
    res.status(201).json({ movement, product: await serializedProductWithQty(body.productId) });
  } catch (err2) {
    next(err2);
  }
});
stockRouter.post("/adjust", writeRoles4, validate({ body: AdjustSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const reason = body.reason?.trim();
    if (!reason) throw badRequest("REASON_REQUIRED", "A reason is required for stock adjustments");
    await getTrackedProduct(body.productId);
    const movement = await prisma.stockMovement.create({
      data: {
        productId: body.productId,
        type: "ADJUSTMENT",
        qty: body.qty,
        reason,
        notes: body.notes || null,
        createdById: currentUserId() ?? null
      },
      include: movementInclude
    });
    await audit("CREATE", "stock_movements", movement.id, void 0, movement);
    res.status(201).json({ movement, product: await serializedProductWithQty(body.productId) });
  } catch (err2) {
    next(err2);
  }
});
stockRouter.post("/repair-use", writeRoles4, validate({ body: RepairUseSchema }), async (req, res, next) => {
  try {
    const body = req.body;
    const product = await getTrackedProduct(body.productId);
    if (body.unitId != null) {
      const unit = await prisma.unit.findUnique({ where: { id: body.unitId } });
      if (!unit) throw badRequest("BAD_UNIT", "Unit not found");
    }
    const movement = await prisma.stockMovement.create({
      data: {
        productId: body.productId,
        type: "REPAIR_USE",
        qty: -body.qty,
        // Cost snapshot at the time of use — unit payback subtracts |qty| × this.
        unitCostCents: product.costCents ?? null,
        unitId: body.unitId ?? null,
        notes: body.notes || null,
        createdById: currentUserId() ?? null
      },
      include: movementInclude
    });
    await audit("CREATE", "stock_movements", movement.id, void 0, movement);
    res.status(201).json({ movement, product: await serializedProductWithQty(body.productId) });
  } catch (err2) {
    next(err2);
  }
});
stockRouter.get("/movements", readRoles4, validate({ query: MovementListQuery }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (query.productId !== void 0) where.productId = query.productId;
    if (query.type !== void 0) where.type = query.type;
    if (query.from || query.to) {
      where.createdAt = {
        ...query.from ? { gte: /* @__PURE__ */ new Date(`${query.from}T00:00:00Z`) } : {},
        ...query.to ? { lt: /* @__PURE__ */ new Date(`${addDays(query.to, 1)}T00:00:00Z`) } : {}
      };
    }
    const [total, movements] = await Promise.all([
      prisma.stockMovement.count({ where }),
      prisma.stockMovement.findMany({
        where,
        include: movementInclude,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize
      })
    ]);
    res.json({ movements, total, page: query.page, pageSize: query.pageSize });
  } catch (err2) {
    next(err2);
  }
});
stockRouter.get("/low", readRoles4, async (_req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      where: { trackStock: true, active: true },
      include: productInclude,
      orderBy: { nameEn: "asc" }
    });
    const qtys = await stockQtyMap(
      prisma,
      products.map((p) => p.id)
    );
    const low = products.map((p) => serializeProduct(p, qtys.get(p.id) ?? 0)).filter((p) => p.lowStock);
    low.sort((a, b) => (a.stockQty ?? 0) - a.reorderLevel - ((b.stockQty ?? 0) - b.reorderLevel));
    res.json({ products: low, total: low.length });
  } catch (err2) {
    next(err2);
  }
});
stockRouter.get("/value", readRoles4, async (_req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      where: { trackStock: true },
      select: { id: true, category: true, costCents: true }
    });
    const qtys = await stockQtyMap(
      prisma,
      products.map((p) => p.id)
    );
    const byCat = /* @__PURE__ */ new Map();
    let totalCents = 0;
    for (const p of products) {
      const qty = qtys.get(p.id) ?? 0;
      if (qty === 0) continue;
      const valueCents = qty * (p.costCents ?? 0);
      totalCents += valueCents;
      const key = p.category?.trim() || "Uncategorised";
      const row = byCat.get(key) ?? { category: key, productCount: 0, qty: 0, valueCents: 0 };
      row.productCount += 1;
      row.qty += qty;
      row.valueCents += valueCents;
      byCat.set(key, row);
    }
    const byCategory = [...byCat.values()].sort(
      (a, b) => b.valueCents - a.valueCents || a.category.localeCompare(b.category)
    );
    res.json({ totalCents, byCategory });
  } catch (err2) {
    next(err2);
  }
});

// src/modules/pos/router.ts
init_src();
init_errors();
import { Router as Router16 } from "express";

// src/modules/pos/schemas.ts
import { z as z15 } from "zod";
var isoDate9 = z15.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
var blankToUndefined2 = (v) => typeof v === "string" && v.trim() === "" ? void 0 : v;
var filter2 = (schema) => z15.preprocess(blankToUndefined2, schema);
var idParam7 = z15.object({ id: z15.coerce.number().int().positive() });
var lineParams = z15.object({
  id: z15.coerce.number().int().positive(),
  lineId: z15.coerce.number().int().positive()
});
var qtySchema = z15.number().positive().max(9999999999e-2).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "At most 2 decimal places");
var SALE_STATUS = ["PARKED", "COMPLETED", "REFUNDED", "VOID"];
var CreateSaleSchema = z15.object({
  modelId: z15.number().int().positive(),
  customerId: z15.number().int().positive().nullish(),
  unitId: z15.number().int().positive().nullish(),
  /** Z-report day; defaults to today (Europe/Helsinki). */
  businessDate: isoDate9.optional(),
  notes: z15.string().trim().max(2e3).nullish()
});
var ListSalesQuerySchema = z15.object({
  status: filter2(z15.enum(SALE_STATUS).default("PARKED")),
  date: filter2(isoDate9.optional()),
  page: filter2(z15.coerce.number().int().min(1).default(1)),
  pageSize: filter2(z15.coerce.number().int().min(1).max(200).default(50))
});
var UpdateSaleSchema = z15.object({
  cartDiscountCents: z15.number().int().min(0).optional(),
  /** Percentage alternative — converted to cents of the current line total; cents win when both sent. */
  cartDiscountPct: z15.number().min(0).max(100).optional(),
  cartDiscountReason: z15.string().trim().max(200).nullish(),
  customerId: z15.number().int().positive().nullish(),
  unitId: z15.number().int().positive().nullish(),
  modelId: z15.number().int().positive().optional(),
  notes: z15.string().trim().max(2e3).nullish()
});
var lineFields = {
  productId: z15.number().int().positive().nullish(),
  description: z15.string().trim().min(1).max(300).optional(),
  qty: qtySchema,
  unitPriceCents: z15.number().int().min(0).optional(),
  discountCents: z15.number().int().min(0).optional(),
  /** Percentage alternative — cents win when both sent. */
  discountPct: z15.number().min(0).max(100).optional(),
  discountReason: z15.string().trim().max(200).nullish(),
  vatRateBp: z15.number().int().min(0).max(1e4).optional(),
  isLabour: z15.boolean().optional()
};
var AddLineSchema = z15.object(lineFields).refine((v) => v.productId != null || v.description !== void 0, {
  message: "description is required for a custom line (no productId)",
  path: ["description"]
}).refine((v) => v.productId != null || v.unitPriceCents !== void 0, {
  message: "unitPriceCents is required for a custom line (no productId)",
  path: ["unitPriceCents"]
});
var UpdateLineSchema = z15.object({ ...lineFields, qty: qtySchema.optional() });
var PaymentSplitSchema = z15.object({
  methodId: z15.number().int().positive().nullish(),
  receivedById: z15.number().int().positive(),
  /** Amount tendered for this split (incl. any change to give back). */
  amountCents: z15.number().int().min(1),
  /** Cash change given back to the customer out of this split. */
  changeCents: z15.number().int().min(0).optional()
}).refine((p) => (p.changeCents ?? 0) <= p.amountCents, {
  message: "Change cannot exceed the amount tendered",
  path: ["changeCents"]
});
var CompleteSaleSchema = z15.object({
  payments: z15.array(PaymentSplitSchema).min(1).max(10),
  /** Default: defaultVatInvoice(first receiver, first method). */
  vatInvoice: z15.boolean().optional(),
  /** Allow overselling when stock is insufficient (OUT_OF_STOCK otherwise). */
  force: z15.boolean().default(false)
});
var RefundSchema = z15.object({
  lines: z15.array(z15.object({ lineId: z15.number().int().positive(), qty: qtySchema })).min(1).max(100),
  reason: z15.string().trim().min(1).max(500),
  restock: z15.boolean(),
  refundPayments: z15.array(
    z15.object({
      methodId: z15.number().int().positive().nullish(),
      receivedById: z15.number().int().positive(),
      /** Positive amount paid back; stored as a negative Payment row. */
      amountCents: z15.number().int().min(1)
    })
  ).min(1).max(10)
});
var ZReportQuerySchema = z15.object({
  date: filter2(isoDate9.optional()),
  format: filter2(z15.enum(["json", "pdf"]).default("json"))
});
var ReceiptQuerySchema = z15.object({
  width: filter2(
    z15.coerce.number().int().refine((v) => v === 80 || v === 58, "width must be 80 or 58").default(80)
  ),
  format: filter2(z15.enum(["html", "pdf"]).default("html")),
  /** Accepted for contract compatibility; the PDF variant is always A4. */
  a4: filter2(z15.coerce.number().int().optional())
});

// src/modules/pos/service.ts
init_src();
init_db();
init_context();
init_errors();
init_audit();
init_entries();

// src/modules/pos/totals.ts
init_src();
init_errors();
function lineBasisCents(line, exclVat) {
  return exclVat ? line.lineNetCents : line.lineGrossCents;
}
function vatOfBasis(basisCents, rateBp, exclVat) {
  return exclVat ? addVatToNet(basisCents, rateBp) : splitGross(basisCents, rateBp);
}
function qtyToHundredths(qty) {
  const h = Math.round(qty * 100);
  if (!Number.isFinite(qty) || qty <= 0 || h <= 0 || Math.abs(qty * 100 - h) > 1e-6) {
    throw badRequest("BAD_QTY", "Quantity must be positive with at most 2 decimals");
  }
  return h;
}
function computeLineAmounts(args) {
  const qtyH = qtyToHundredths(args.qty);
  if (!Number.isInteger(args.unitPriceCents) || args.unitPriceCents < 0) {
    throw badRequest("BAD_PRICE", "Unit price must be a non-negative integer amount of cents");
  }
  const baseCents = roundHalfAwayFromZero(qtyH * args.unitPriceCents / 100);
  let discountCents;
  if (args.discountCents !== void 0 && args.discountCents !== null) {
    discountCents = args.discountCents;
  } else if (args.discountPct !== void 0 && args.discountPct !== null) {
    if (!Number.isFinite(args.discountPct) || args.discountPct < 0 || args.discountPct > 100) {
      throw badRequest("BAD_DISCOUNT", "Discount % must be between 0 and 100");
    }
    discountCents = roundHalfAwayFromZero(baseCents * args.discountPct / 100);
  } else {
    discountCents = 0;
  }
  if (!Number.isInteger(discountCents) || discountCents < 0) {
    throw badRequest("BAD_DISCOUNT", "Discount cannot be negative");
  }
  const amountCents = baseCents - discountCents;
  if (amountCents < 0) {
    throw badRequest("DISCOUNT_EXCEEDS_AMOUNT", "Line discount is larger than the line amount", {
      baseCents,
      discountCents
    });
  }
  const split = vatOfBasis(amountCents, args.vatRateBp, args.exclVat ?? false);
  return {
    baseCents,
    discountCents,
    lineGrossCents: split.grossCents,
    lineVatCents: split.vatCents,
    lineNetCents: split.netCents
  };
}
function distributeCartDiscount(lines, cartDiscountCents, exclVat = false) {
  if (!Number.isInteger(cartDiscountCents) || cartDiscountCents < 0) {
    throw badRequest("BAD_DISCOUNT", "Cart discount must be a non-negative integer amount of cents");
  }
  const basis = lines.map((l) => lineBasisCents(l, exclVat));
  const lineSum = basis.reduce((s, b) => s + b, 0);
  if (cartDiscountCents > lineSum) {
    throw badRequest("CART_DISCOUNT_EXCEEDS_TOTAL", "Cart discount is larger than the sum of the lines", {
      cartDiscountCents,
      lineTotalCents: lineSum
    });
  }
  const shares = new Array(lines.length).fill(0);
  if (cartDiscountCents > 0 && lineSum > 0) {
    const exact = basis.map((b) => cartDiscountCents * b / lineSum);
    let assigned = 0;
    for (let i = 0; i < lines.length; i++) {
      shares[i] = Math.floor(exact[i]);
      assigned += shares[i];
    }
    let remaining = cartDiscountCents - assigned;
    const order = lines.map((_, i) => ({ i, rem: exact[i] - shares[i], size: basis[i] })).sort((a, b) => b.rem - a.rem || b.size - a.size || a.i - b.i);
    for (const o of order) {
      if (remaining <= 0) break;
      if (shares[o.i] < basis[o.i]) {
        shares[o.i] += 1;
        remaining -= 1;
      }
    }
    for (let i = 0; i < lines.length && remaining > 0; i++) {
      const room = basis[i] - shares[i];
      const add = Math.min(room, remaining);
      shares[i] += add;
      remaining -= add;
    }
    for (let i = 0; i < lines.length && remaining < 0; i++) {
      const take = Math.min(shares[i], -remaining);
      shares[i] -= take;
      remaining += take;
    }
  }
  const out = lines.map((l, i) => {
    const split = vatOfBasis(basis[i] - shares[i], l.vatRateBp, exclVat);
    return {
      lineGrossCents: l.lineGrossCents,
      lineNetCents: l.lineNetCents,
      vatRateBp: l.vatRateBp,
      cartShareCents: shares[i],
      effectiveGrossCents: split.grossCents,
      effectiveVatCents: split.vatCents,
      effectiveNetCents: split.netCents
    };
  });
  const totalGrossCents = out.reduce((s, l) => s + l.effectiveGrossCents, 0);
  const totalVatCents = out.reduce((s, l) => s + l.effectiveVatCents, 0);
  return { totalGrossCents, totalVatCents, totalNetCents: totalGrossCents - totalVatCents, lines: out };
}
function dominantVatRate(lines, fallbackRateBp) {
  if (lines.length === 0) return fallbackRateBp;
  const byRate = /* @__PURE__ */ new Map();
  for (const l of lines) byRate.set(l.vatRateBp, (byRate.get(l.vatRateBp) ?? 0) + l.effectiveGrossCents);
  let best = null;
  for (const [rateBp, gross] of byRate) {
    if (!best || gross > best.gross || gross === best.gross && rateBp > best.rateBp) {
      best = { rateBp, gross };
    }
  }
  return best ? best.rateBp : fallbackRateBp;
}
function vatByRate(lines) {
  const map = /* @__PURE__ */ new Map();
  for (const l of lines) {
    const row = map.get(l.vatRateBp) ?? { rateBp: l.vatRateBp, grossCents: 0, vatCents: 0, netCents: 0 };
    row.grossCents += l.effectiveGrossCents;
    row.vatCents += l.effectiveVatCents;
    row.netCents += l.effectiveNetCents;
    map.set(l.vatRateBp, row);
  }
  return [...map.values()].sort((a, b) => b.rateBp - a.rateBp);
}

// src/modules/pos/service.ts
var toDbDate4 = (iso3) => /* @__PURE__ */ new Date(`${iso3}T00:00:00Z`);
var toIsoDate3 = (d) => d.toISOString().slice(0, 10);
function assertRealDate(iso3) {
  const dt = /* @__PURE__ */ new Date(`${iso3}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso3) {
    throw badRequest("BAD_DATE", `Not a calendar date: ${iso3}`);
  }
}
function formatReceiptNumber(n) {
  return `R-${String(n).padStart(6, "0")}`;
}
var saleListInclude = {
  model: { select: { id: true, code: true, nameEn: true, nameFi: true } },
  customer: { select: { id: true, name: true, type: true, language: true } },
  unit: { select: { id: true, code: true, brand: true } },
  _count: { select: { lines: true } }
};
var saleDetailInclude = {
  model: { select: { id: true, code: true, nameEn: true, nameFi: true } },
  customer: { select: { id: true, name: true, type: true, language: true } },
  unit: { select: { id: true, code: true, brand: true } },
  lines: {
    include: {
      product: { select: { id: true, sku: true, nameEn: true, nameFi: true, trackStock: true } }
    },
    orderBy: { id: "asc" }
  },
  payments: {
    include: {
      method: { select: { id: true, name: true } },
      receivedBy: { select: { id: true, name: true } }
    },
    orderBy: { id: "asc" }
  },
  entry: {
    select: {
      id: true,
      status: true,
      paymentStatus: true,
      vatInvoice: true,
      vatRateBp: true,
      grossCents: true,
      discountCents: true,
      vatCents: true,
      netCents: true
    }
  },
  creditNotes: { orderBy: { id: "asc" } }
};
function effectiveSaleTotals(lines, cartDiscountCents, exclVat) {
  const lineSum = lines.reduce((s, l) => s + lineBasisCents(l, exclVat), 0);
  return distributeCartDiscount(lines, Math.min(cartDiscountCents, lineSum), exclVat);
}
function productPriceForSale(product, exclVat) {
  return exclVat ? product.priceCents : addVatToNet(product.priceCents, product.vatRateBp).grossCents;
}
function serializeSaleSummary(s) {
  return {
    id: s.id,
    number: s.number,
    businessDate: toIsoDate3(s.businessDate),
    status: s.status,
    model: s.model,
    customerId: s.customerId,
    customer: s.customer,
    unitId: s.unitId,
    unit: s.unit,
    cartDiscountCents: s.cartDiscountCents,
    cartDiscountReason: s.cartDiscountReason,
    pricesExclVat: s.pricesExclVat,
    totalGrossCents: s.totalGrossCents,
    totalVatCents: s.totalVatCents,
    totalNetCents: s.totalNetCents,
    lineCount: s._count.lines,
    notes: s.notes,
    completedAt: s.completedAt ? s.completedAt.toISOString() : null,
    createdAt: s.createdAt.toISOString()
  };
}
function serializeSaleDetail(s) {
  const totals = effectiveSaleTotals(s.lines, s.cartDiscountCents, s.pricesExclVat);
  const lineDiscountCents = s.lines.reduce((sum, l) => sum + l.discountCents, 0);
  return {
    id: s.id,
    number: s.number,
    businessDate: toIsoDate3(s.businessDate),
    status: s.status,
    model: s.model,
    customerId: s.customerId,
    customer: s.customer,
    unitId: s.unitId,
    unit: s.unit,
    cartDiscountCents: s.cartDiscountCents,
    cartDiscountReason: s.cartDiscountReason,
    /** true = unit prices, discounts and line amounts are WITHOUT VAT; VAT is added on top. */
    pricesExclVat: s.pricesExclVat,
    lineDiscountCents,
    discountCents: lineDiscountCents + s.cartDiscountCents,
    totalGrossCents: s.totalGrossCents,
    totalVatCents: s.totalVatCents,
    totalNetCents: s.totalNetCents,
    notes: s.notes,
    completedAt: s.completedAt ? s.completedAt.toISOString() : null,
    createdAt: s.createdAt.toISOString(),
    lines: s.lines.map((l, i) => ({
      id: l.id,
      productId: l.productId,
      product: l.product,
      description: l.description,
      qty: Number(l.qty),
      unitPriceCents: l.unitPriceCents,
      discountCents: l.discountCents,
      discountReason: l.discountReason,
      vatRateBp: l.vatRateBp,
      lineGrossCents: l.lineGrossCents,
      lineVatCents: l.lineVatCents,
      lineNetCents: l.lineNetCents,
      isLabour: l.isLabour,
      /** This line's share of the cart discount + what the customer actually pays. */
      cartShareCents: totals.lines[i].cartShareCents,
      effectiveGrossCents: totals.lines[i].effectiveGrossCents,
      effectiveNetCents: totals.lines[i].effectiveNetCents
    })),
    vatByRate: vatByRate(totals.lines),
    payments: s.payments.map((p) => ({
      id: p.id,
      date: toIsoDate3(p.date),
      amountCents: p.amountCents,
      changeCents: p.changeCents,
      method: p.method,
      receivedBy: p.receivedBy,
      note: p.note,
      status: p.status
    })),
    entry: s.entry,
    creditNotes: s.creditNotes.map((cn) => ({
      id: cn.id,
      number: cn.number,
      numberFormatted: cn.numberFormatted,
      issueDate: toIsoDate3(cn.issueDate),
      reason: cn.reason,
      totalGrossCents: cn.totalGrossCents,
      totalVatCents: cn.totalVatCents,
      totalNetCents: cn.totalNetCents,
      restocked: cn.restocked,
      createdAt: cn.createdAt.toISOString()
    })),
    refundedGrossCents: s.creditNotes.reduce((sum, cn) => sum + cn.totalGrossCents, 0)
  };
}
async function loadSaleDetail(id) {
  const sale = await prisma.sale.findUnique({ where: { id }, include: saleDetailInclude });
  if (!sale) throw notFound("Sale");
  return sale;
}
async function loadEditableSale(id) {
  const sale = await prisma.sale.findUnique({
    where: { id },
    include: { lines: { orderBy: { id: "asc" } } }
  });
  if (!sale) throw notFound("Sale");
  if (sale.status !== "PARKED") {
    throw conflict("SALE_NOT_EDITABLE", `Only parked sales can be edited (sale is ${sale.status})`);
  }
  return sale;
}
function assertStockQty(trackStock, qty) {
  if (trackStock && !Number.isInteger(qty)) {
    throw badRequest("BAD_QTY", "Stock-tracked products sell in whole quantities");
  }
}
async function assertDiscountCap(db, baseSumCents, discountSumCents) {
  if (discountSumCents <= 0) return;
  let maxDiscountPct = 100;
  const userId = currentUserId();
  if (userId !== void 0) {
    const user = await db.user.findUnique({ where: { id: userId }, select: { maxDiscountPct: true } });
    if (user) maxDiscountPct = user.maxDiscountPct;
  }
  const capCents = roundHalfAwayFromZero(baseSumCents * maxDiscountPct / 100);
  if (discountSumCents > capCents) {
    throw new AppError(403, "DISCOUNT_LIMIT", `Discounts exceed your limit of ${maxDiscountPct}% of the subtotal`, {
      maxDiscountPct,
      baseSumCents,
      discountSumCents,
      capCents
    });
  }
}
async function recomputeSaleTotals(tx, saleId) {
  const sale = await tx.sale.findUniqueOrThrow({
    where: { id: saleId },
    select: { cartDiscountCents: true, pricesExclVat: true }
  });
  const lines = await tx.saleLine.findMany({
    where: { saleId },
    orderBy: { id: "asc" },
    select: { lineGrossCents: true, lineNetCents: true, vatRateBp: true }
  });
  const lineSum = lines.reduce((s, l) => s + lineBasisCents(l, sale.pricesExclVat), 0);
  const cartDiscountCents = Math.min(sale.cartDiscountCents, lineSum);
  const totals = distributeCartDiscount(lines, cartDiscountCents, sale.pricesExclVat);
  await tx.sale.update({
    where: { id: saleId },
    data: {
      cartDiscountCents,
      totalGrossCents: totals.totalGrossCents,
      totalVatCents: totals.totalVatCents,
      totalNetCents: totals.totalNetCents
    }
  });
  return totals;
}
async function listSales(q) {
  const where = { status: q.status };
  if (q.date !== void 0) {
    assertRealDate(q.date);
    where.businessDate = toDbDate4(q.date);
  }
  const [total, rows] = await Promise.all([
    prisma.sale.count({ where }),
    prisma.sale.findMany({
      where,
      include: saleListInclude,
      orderBy: [{ businessDate: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize
    })
  ]);
  return { sales: rows.map(serializeSaleSummary), total, page: q.page, pageSize: q.pageSize };
}
async function assertSaleRefs(refs) {
  if (refs.modelId !== void 0) {
    const model = await prisma.businessModel.findUnique({ where: { id: refs.modelId } });
    if (!model) throw badRequest("BAD_MODEL", "Business model not found");
  }
  if (refs.customerId !== void 0 && refs.customerId !== null) {
    const customer = await prisma.customer.findUnique({ where: { id: refs.customerId } });
    if (!customer) throw badRequest("BAD_CUSTOMER", "Customer not found");
  }
  if (refs.unitId !== void 0 && refs.unitId !== null) {
    const unit = await prisma.unit.findUnique({ where: { id: refs.unitId } });
    if (!unit) throw badRequest("BAD_UNIT", "Unit not found");
  }
}
async function createSale(body) {
  await assertSaleRefs(body);
  const businessDate = body.businessDate ?? todayInHelsinki();
  assertRealDate(businessDate);
  const id = await prisma.$transaction(async (tx) => {
    const number = await nextNumber(tx, "RECEIPT");
    const sale = await tx.sale.create({
      data: {
        number: formatReceiptNumber(number),
        businessDate: toDbDate4(businessDate),
        modelId: body.modelId,
        customerId: body.customerId ?? null,
        unitId: body.unitId ?? null,
        status: "PARKED",
        notes: body.notes ?? null,
        createdById: currentUserId() ?? null
      }
    });
    return sale.id;
  });
  const created = await prisma.sale.findUnique({ where: { id } });
  await audit("CREATE", "sales", id, void 0, created);
  return id;
}
function assertPriceOverrideAllowed(productPriceCents, requestedCents) {
  if (requestedCents === void 0 || requestedCents >= productPriceCents) return;
  if (requestContext.getStore()?.role === "STAFF") {
    throw new AppError(
      403,
      "PRICE_OVERRIDE",
      "Staff cannot lower a product price \u2014 give a discount instead (it is recorded and capped)"
    );
  }
}
async function resolveNewLine(body, exclVat) {
  if (body.productId != null) {
    const product = await prisma.product.findUnique({ where: { id: body.productId } });
    if (!product) throw badRequest("BAD_PRODUCT", "Product not found");
    if (!product.active) throw badRequest("PRODUCT_INACTIVE", "This product is inactive");
    const productPrice = productPriceForSale(product, exclVat);
    assertPriceOverrideAllowed(productPrice, body.unitPriceCents);
    return {
      productId: product.id,
      description: body.description ?? product.nameEn,
      qty: body.qty,
      unitPriceCents: body.unitPriceCents ?? productPrice,
      discountCents: body.discountCents ?? null,
      discountPct: body.discountPct ?? null,
      discountReason: body.discountReason ?? null,
      vatRateBp: body.vatRateBp ?? product.vatRateBp,
      isLabour: body.isLabour ?? false,
      trackStock: product.trackStock
    };
  }
  if (!body.description) throw badRequest("LINE_DESCRIPTION_REQUIRED", "A custom line needs a description");
  if (body.unitPriceCents === void 0) throw badRequest("LINE_PRICE_REQUIRED", "A custom line needs a unit price");
  return {
    productId: null,
    description: body.description,
    qty: body.qty,
    unitPriceCents: body.unitPriceCents,
    discountCents: body.discountCents ?? null,
    discountPct: body.discountPct ?? null,
    discountReason: body.discountReason ?? null,
    vatRateBp: body.vatRateBp ?? await vatRateOn(todayInHelsinki()),
    isLabour: body.isLabour ?? false,
    trackStock: false
  };
}
async function addLine(saleId, body) {
  const sale = await loadEditableSale(saleId);
  const exclVat = sale.pricesExclVat;
  const line = await resolveNewLine(body, exclVat);
  assertStockQty(line.trackStock, line.qty);
  const amounts = computeLineAmounts({ ...line, exclVat });
  const baseSum = sale.lines.reduce((s, l) => s + lineBasisCents(l, exclVat) + l.discountCents, 0) + amounts.baseCents;
  const discountSum = sale.lines.reduce((s, l) => s + l.discountCents, 0) + amounts.discountCents + sale.cartDiscountCents;
  await assertDiscountCap(prisma, baseSum, discountSum);
  const lineId = await prisma.$transaction(async (tx) => {
    const created = await tx.saleLine.create({
      data: {
        saleId,
        productId: line.productId,
        description: line.description,
        qty: line.qty,
        unitPriceCents: line.unitPriceCents,
        discountCents: amounts.discountCents,
        discountReason: line.discountReason,
        vatRateBp: line.vatRateBp,
        lineGrossCents: amounts.lineGrossCents,
        lineVatCents: amounts.lineVatCents,
        lineNetCents: amounts.lineNetCents,
        isLabour: line.isLabour
      }
    });
    await recomputeSaleTotals(tx, saleId);
    return created.id;
  });
  const after = await prisma.saleLine.findUnique({ where: { id: lineId } });
  await audit("CREATE", "sale_lines", lineId, void 0, after);
  return lineId;
}
async function updateLine(saleId, lineId, body) {
  const sale = await loadEditableSale(saleId);
  const line = sale.lines.find((l) => l.id === lineId);
  if (!line) throw notFound("Sale line");
  const productId = body.productId === void 0 ? line.productId : body.productId;
  let description = body.description ?? line.description;
  let unitPriceCents = body.unitPriceCents ?? line.unitPriceCents;
  let vatRateBp = body.vatRateBp ?? line.vatRateBp;
  let trackStock = false;
  if (productId != null) {
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw badRequest("BAD_PRODUCT", "Product not found");
    const productPrice = productPriceForSale(product, sale.pricesExclVat);
    assertPriceOverrideAllowed(productPrice, body.unitPriceCents);
    if (productId !== line.productId) {
      if (!product.active) throw badRequest("PRODUCT_INACTIVE", "This product is inactive");
      description = body.description ?? product.nameEn;
      unitPriceCents = body.unitPriceCents ?? productPrice;
      vatRateBp = body.vatRateBp ?? product.vatRateBp;
    }
    trackStock = product.trackStock;
  }
  const qty = body.qty ?? Number(line.qty);
  assertStockQty(trackStock, qty);
  const discountCents = body.discountCents !== void 0 ? body.discountCents : body.discountPct !== void 0 ? null : line.discountCents;
  const discountPct = body.discountCents === void 0 && body.discountPct !== void 0 ? body.discountPct : null;
  const discountReason = body.discountReason === void 0 ? line.discountReason : body.discountReason;
  const isLabour = body.isLabour ?? line.isLabour;
  const exclVat = sale.pricesExclVat;
  const amounts = computeLineAmounts({ qty, unitPriceCents, discountCents, discountPct, vatRateBp, exclVat });
  const others = sale.lines.filter((l) => l.id !== lineId);
  const baseSum = others.reduce((s, l) => s + lineBasisCents(l, exclVat) + l.discountCents, 0) + amounts.baseCents;
  const discountSum = others.reduce((s, l) => s + l.discountCents, 0) + amounts.discountCents + sale.cartDiscountCents;
  await assertDiscountCap(prisma, baseSum, discountSum);
  await prisma.$transaction(async (tx) => {
    await tx.saleLine.update({
      where: { id: lineId },
      data: {
        productId,
        description,
        qty,
        unitPriceCents,
        discountCents: amounts.discountCents,
        discountReason,
        vatRateBp,
        lineGrossCents: amounts.lineGrossCents,
        lineVatCents: amounts.lineVatCents,
        lineNetCents: amounts.lineNetCents,
        isLabour
      }
    });
    await recomputeSaleTotals(tx, saleId);
  });
  const after = await prisma.saleLine.findUnique({ where: { id: lineId } });
  await audit("UPDATE", "sale_lines", lineId, line, after);
}
async function deleteLine(saleId, lineId) {
  const sale = await loadEditableSale(saleId);
  const line = sale.lines.find((l) => l.id === lineId);
  if (!line) throw notFound("Sale line");
  await prisma.$transaction(async (tx) => {
    await tx.saleLine.delete({ where: { id: lineId } });
    await recomputeSaleTotals(tx, saleId);
  });
  await audit("DELETE", "sale_lines", lineId, line);
}
async function updateSale(saleId, body) {
  const sale = await loadEditableSale(saleId);
  await assertSaleRefs(body);
  const exclVat = sale.pricesExclVat;
  const lineSum = sale.lines.reduce((s, l) => s + lineBasisCents(l, exclVat), 0);
  let cartDiscountCents = sale.cartDiscountCents;
  if (body.cartDiscountCents !== void 0) {
    cartDiscountCents = body.cartDiscountCents;
  } else if (body.cartDiscountPct !== void 0) {
    cartDiscountCents = roundHalfAwayFromZero(lineSum * body.cartDiscountPct / 100);
  }
  if (cartDiscountCents > lineSum) {
    throw badRequest("CART_DISCOUNT_EXCEEDS_TOTAL", "Cart discount is larger than the sum of the lines", {
      cartDiscountCents,
      lineTotalCents: lineSum
    });
  }
  const baseSum = sale.lines.reduce((s, l) => s + lineBasisCents(l, exclVat) + l.discountCents, 0);
  const discountSum = sale.lines.reduce((s, l) => s + l.discountCents, 0) + cartDiscountCents;
  await assertDiscountCap(prisma, baseSum, discountSum);
  await prisma.$transaction(async (tx) => {
    await tx.sale.update({
      where: { id: saleId },
      data: {
        cartDiscountCents,
        cartDiscountReason: body.cartDiscountReason === void 0 ? void 0 : body.cartDiscountReason,
        customerId: body.customerId === void 0 ? void 0 : body.customerId,
        unitId: body.unitId === void 0 ? void 0 : body.unitId,
        modelId: body.modelId ?? void 0,
        notes: body.notes === void 0 ? void 0 : body.notes
      }
    });
    await recomputeSaleTotals(tx, saleId);
  });
  const after = await prisma.sale.findUnique({ where: { id: saleId } });
  await audit("UPDATE", "sales", saleId, sale, after);
}
async function parkSale(saleId) {
  const sale = await prisma.sale.findUnique({ where: { id: saleId } });
  if (!sale) throw notFound("Sale");
  if (sale.status !== "PARKED") {
    throw conflict("SALE_NOT_EDITABLE", `Only parked sales can be re-parked (sale is ${sale.status})`);
  }
}
async function voidParkedSale(saleId) {
  const sale = await prisma.sale.findUnique({ where: { id: saleId } });
  if (!sale) throw notFound("Sale");
  if (sale.status === "VOID") throw conflict("ALREADY_VOID", "The sale is already void");
  if (sale.status !== "PARKED") {
    throw conflict("SALE_COMPLETED", "Completed sales are corrected with a refund, not deleted");
  }
  await prisma.sale.update({ where: { id: saleId }, data: { status: "VOID" } });
  await audit("VOID", "sales", saleId, { status: sale.status }, { status: "VOID" });
}

// src/modules/pos/checkout.ts
init_src();
init_db();
init_context();
init_errors();
init_audit();
init_entries();
async function assertPaymentRefs(payments) {
  const receiverIds = [...new Set(payments.map((p) => p.receivedById))];
  const holders = await prisma.moneyHolder.findMany({
    where: { id: { in: receiverIds } },
    select: { id: true }
  });
  if (holders.length !== receiverIds.length) {
    throw badRequest("BAD_RECEIVED_BY", '"Amount received by" holder not found');
  }
  const methodIds = [...new Set(payments.flatMap((p) => p.methodId != null ? [p.methodId] : []))];
  if (methodIds.length > 0) {
    const methods = await prisma.paymentMethod.findMany({
      where: { id: { in: methodIds } },
      select: { id: true }
    });
    if (methods.length !== methodIds.length) {
      throw badRequest("BAD_PAYMENT_METHOD", "Payment method not found");
    }
  }
}
async function completeSale(saleId, body) {
  await assertPaymentRefs(body.payments);
  const first = body.payments[0];
  const vatInvoice = body.vatInvoice ?? await defaultVatInvoice(first.receivedById, first.methodId ?? null);
  const result = await prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({
      where: { id: saleId },
      include: { lines: { include: { product: true }, orderBy: { id: "asc" } } }
    });
    if (!sale) throw notFound("Sale");
    if (sale.status === "VOID") throw conflict("SALE_VOID", "A voided sale cannot be completed");
    if (sale.status !== "PARKED") throw conflict("ALREADY_COMPLETED", "The sale is already completed");
    if (sale.lines.length === 0) throw badRequest("NO_LINES", "The sale has no lines");
    const totals = effectiveSaleTotals(sale.lines, sale.cartDiscountCents, sale.pricesExclVat);
    const got = body.payments.reduce((s, p) => s + p.amountCents - (p.changeCents ?? 0), 0);
    if (got !== totals.totalGrossCents) {
      throw badRequest("PAYMENT_MISMATCH", "Payments minus change must equal the sale total", {
        expectedCents: totals.totalGrossCents,
        gotCents: got
      });
    }
    const baseSum = sale.lines.reduce(
      (s, l) => s + lineBasisCents(l, sale.pricesExclVat) + l.discountCents,
      0
    );
    const lineDiscounts = sale.lines.reduce((s, l) => s + l.discountCents, 0);
    await assertDiscountCap(tx, baseSum, lineDiscounts + sale.cartDiscountCents);
    const businessDate = toIsoDate3(sale.businessDate);
    const rateBp = dominantVatRate(totals.lines, 2550);
    const tracked = sale.lines.flatMap(
      (l) => l.productId != null && l.product != null && l.product.trackStock ? [{ lineId: l.id, productId: l.productId, product: l.product, qty: Math.round(Number(l.qty)) }] : []
    );
    if (tracked.length > 0) {
      const needByProduct = /* @__PURE__ */ new Map();
      const productById = /* @__PURE__ */ new Map();
      for (const t2 of tracked) {
        if (t2.qty <= 0) continue;
        needByProduct.set(t2.productId, (needByProduct.get(t2.productId) ?? 0) + t2.qty);
        productById.set(t2.productId, t2.product);
      }
      const ids = [...needByProduct.keys()];
      const grouped = ids.length ? await tx.stockMovement.groupBy({
        by: ["productId"],
        where: { productId: { in: ids } },
        _sum: { qty: true }
      }) : [];
      const onHand = new Map(grouped.map((g) => [g.productId, g._sum.qty ?? 0]));
      const insufficient = [];
      for (const [productId, need] of needByProduct) {
        const have = onHand.get(productId) ?? 0;
        if (have < need) {
          const product = productById.get(productId);
          insufficient.push({
            productId,
            sku: product?.sku ?? "",
            nameEn: product?.nameEn ?? "",
            requestedQty: need,
            availableQty: have
          });
        }
      }
      if (insufficient.length > 0 && !body.force) {
        throw new AppError(409, "OUT_OF_STOCK", "Not enough stock for one or more lines", {
          products: insufficient
        });
      }
      for (const t2 of tracked) {
        if (t2.qty <= 0) continue;
        await tx.stockMovement.create({
          data: {
            productId: t2.productId,
            type: "SALE",
            qty: -t2.qty,
            saleLineId: t2.lineId,
            createdById: currentUserId() ?? null
          }
        });
      }
    }
    const entryGrossBefore = sale.pricesExclVat ? sale.lines.reduce(
      (s, l) => s + addVatToNet(l.lineNetCents + l.discountCents, l.vatRateBp).grossCents,
      0
    ) : baseSum;
    const entryDiscount = sale.pricesExclVat ? Math.max(0, entryGrossBefore - totals.totalGrossCents) : lineDiscounts + sale.cartDiscountCents;
    const entry = await createEntry(tx, {
      entryDate: businessDate,
      modelId: sale.modelId,
      unitId: sale.unitId,
      customerId: sale.customerId,
      description: `POS sale ${sale.number}`,
      grossBeforeDiscountCents: entryGrossBefore,
      discountCents: entryDiscount,
      discountReason: sale.cartDiscountReason,
      vatInvoice,
      vatRateBp: rateBp,
      paymentStatus: "PAID",
      paymentMethodId: first.methodId ?? null,
      receivedById: first.receivedById,
      source: "POS",
      saleId: sale.id
    });
    if (vatInvoice && entry.vatCents !== totals.totalVatCents) {
      await tx.entry.update({
        where: { id: entry.id },
        data: { vatCents: totals.totalVatCents, netCents: entry.grossCents - totals.totalVatCents }
      });
    }
    const firstPayment = await tx.payment.findFirst({
      where: { entryId: entry.id },
      orderBy: { id: "asc" }
    });
    if (firstPayment) {
      await tx.payment.update({
        where: { id: firstPayment.id },
        data: {
          amountCents: first.amountCents - (first.changeCents ?? 0),
          changeCents: first.changeCents ?? null
        }
      });
    }
    for (const p of body.payments.slice(1)) {
      await tx.payment.create({
        data: {
          date: toDbDate4(businessDate),
          amountCents: p.amountCents - (p.changeCents ?? 0),
          methodId: p.methodId ?? null,
          receivedById: p.receivedById,
          entryId: entry.id,
          saleId: sale.id,
          changeCents: p.changeCents ?? null,
          createdById: currentUserId() ?? null
        }
      });
    }
    await tx.discountRecord.deleteMany({ where: { entryId: entry.id } });
    const date = toDbDate4(businessDate);
    for (const l of sale.lines) {
      if (l.discountCents <= 0) continue;
      await tx.discountRecord.create({
        data: {
          date,
          amountCents: l.discountCents,
          reason: l.discountReason,
          modelId: sale.modelId,
          entryId: entry.id,
          saleId: sale.id
        }
      });
    }
    if (sale.cartDiscountCents > 0) {
      await tx.discountRecord.create({
        data: {
          date,
          amountCents: sale.cartDiscountCents,
          reason: sale.cartDiscountReason,
          modelId: sale.modelId,
          entryId: entry.id,
          saleId: sale.id
        }
      });
    }
    await tx.sale.update({
      where: { id: sale.id },
      data: {
        status: "COMPLETED",
        completedAt: /* @__PURE__ */ new Date(),
        totalGrossCents: totals.totalGrossCents,
        totalVatCents: totals.totalVatCents,
        totalNetCents: totals.totalNetCents
      }
    });
    return { entryId: entry.id, saleNumber: sale.number, totalGrossCents: totals.totalGrossCents };
  });
  await audit(
    "UPDATE",
    "sales",
    saleId,
    { status: "PARKED" },
    {
      status: "COMPLETED",
      entryId: result.entryId,
      totalGrossCents: result.totalGrossCents,
      payments: body.payments.length
    }
  );
  await audit("CREATE", "entries", result.entryId, void 0, {
    saleId,
    saleNumber: result.saleNumber,
    grossCents: result.totalGrossCents,
    paymentStatus: "PAID"
  });
  return result.entryId;
}
var keyOf = (l) => `${l.productId ?? "x"}|${l.unitPriceCents}|${l.vatRateBp}|${l.description}`;
async function refundSale(saleId, body) {
  await assertPaymentRefs(body.refundPayments);
  const today = todayInHelsinki();
  const result = await prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({
      where: { id: saleId },
      include: { lines: { include: { product: true }, orderBy: { id: "asc" } }, entry: true }
    });
    if (!sale) throw notFound("Sale");
    if (sale.status === "PARKED") throw conflict("NOT_COMPLETED", "Only completed sales can be refunded");
    if (sale.status === "VOID") throw conflict("SALE_VOID", "A voided sale cannot be refunded");
    if (sale.status === "REFUNDED") throw conflict("ALREADY_REFUNDED", "The sale is already fully refunded");
    const entry = sale.entry;
    if (!entry) throw conflict("SALE_ENTRY_MISSING", "The sale has no income entry \u2014 it cannot be refunded");
    if (entry.status === "VOID") throw conflict("ENTRY_VOID", "The sale's income entry is voided");
    const totals = effectiveSaleTotals(sale.lines, sale.cartDiscountCents, sale.pricesExclVat);
    const lineIndexById = new Map(sale.lines.map((l, i) => [l.id, i]));
    const stateByKey = /* @__PURE__ */ new Map();
    sale.lines.forEach((l, i) => {
      const key = keyOf(l);
      const state = stateByKey.get(key) ?? { remainingQtyH: 0, remainingGrossCents: 0 };
      state.remainingQtyH += qtyToHundredths(Number(l.qty));
      state.remainingGrossCents += totals.lines[i].effectiveGrossCents;
      stateByKey.set(key, state);
    });
    const previousLines = await tx.creditNoteLine.findMany({
      where: { creditNote: { saleId: sale.id } }
    });
    for (const prev of previousLines) {
      const state = stateByKey.get(keyOf(prev));
      if (!state) continue;
      state.remainingQtyH -= Math.round(Number(prev.qty) * 100);
      state.remainingGrossCents -= prev.lineGrossCents;
    }
    const requested = /* @__PURE__ */ new Map();
    for (const r of body.lines) {
      requested.set(r.lineId, (requested.get(r.lineId) ?? 0) + qtyToHundredths(r.qty));
    }
    const items = [];
    for (const [lineId, qtyH] of requested) {
      const idx = lineIndexById.get(lineId);
      if (idx === void 0) {
        throw badRequest("BAD_LINE", `Line ${lineId} does not belong to this sale`);
      }
      const line = sale.lines[idx];
      const eff = totals.lines[idx];
      const state = stateByKey.get(keyOf(line));
      if (!state || qtyH > state.remainingQtyH) {
        throw badRequest("REFUND_EXCEEDS_QTY", `Line "${line.description}" has less quantity left to refund`, {
          lineId,
          requestedQty: qtyH / 100,
          remainingQty: Math.max(0, state?.remainingQtyH ?? 0) / 100
        });
      }
      if (body.restock && line.productId != null && line.product?.trackStock && qtyH % 100 !== 0) {
        throw badRequest("BAD_QTY", "Stock-tracked products restock in whole quantities");
      }
      const lineQtyH = qtyToHundredths(Number(line.qty));
      const share = qtyH === state.remainingQtyH ? state.remainingGrossCents : Math.min(
        roundHalfAwayFromZero(eff.effectiveGrossCents * qtyH / lineQtyH),
        state.remainingGrossCents
      );
      const refundGross = Math.max(0, share);
      state.remainingQtyH -= qtyH;
      state.remainingGrossCents -= refundGross;
      const split = splitGross(refundGross, line.vatRateBp);
      items.push({ line, qtyH, refundGross, vatCents: split.vatCents, netCents: split.netCents });
    }
    const cnGross = items.reduce((s, it) => s + it.refundGross, 0);
    const cnVat = items.reduce((s, it) => s + it.vatCents, 0);
    if (cnGross <= 0) {
      throw badRequest("NOTHING_TO_REFUND", "The selected lines have nothing left to refund");
    }
    const paySum = body.refundPayments.reduce((s, p) => s + p.amountCents, 0);
    if (paySum !== cnGross) {
      throw badRequest("PAYMENT_MISMATCH", "Refund payments must equal the refunded amount", {
        expectedCents: cnGross,
        gotCents: paySum
      });
    }
    const number = await nextNumber(tx, "CREDIT_NOTE");
    const numberFormatted = `CN-${today.slice(0, 4)}-${String(number).padStart(4, "0")}`;
    const creditNote = await tx.creditNote.create({
      data: {
        number,
        numberFormatted,
        saleId: sale.id,
        issueDate: toDbDate4(today),
        reason: body.reason,
        totalGrossCents: cnGross,
        totalVatCents: cnVat,
        totalNetCents: cnGross - cnVat,
        restocked: body.restock,
        createdById: currentUserId() ?? null,
        lines: {
          create: items.map((it) => ({
            productId: it.line.productId,
            description: it.line.description,
            qty: it.qtyH / 100,
            unitPriceCents: it.line.unitPriceCents,
            vatRateBp: it.line.vatRateBp,
            lineGrossCents: it.refundGross,
            lineVatCents: it.vatCents,
            lineNetCents: it.netCents
          }))
        }
      },
      include: { lines: true }
    });
    if (body.restock) {
      for (const it of items) {
        if (it.line.productId == null || it.line.product?.trackStock !== true) continue;
        const qty = Math.round(it.qtyH / 100);
        if (qty <= 0) continue;
        await tx.stockMovement.create({
          data: {
            productId: it.line.productId,
            type: "RETURN",
            qty,
            saleLineId: it.line.id,
            creditNoteId: creditNote.id,
            createdById: currentUserId() ?? null
          }
        });
      }
    }
    const reversedVat = entry.vatInvoice ? { grossCents: -cnGross, vatCents: -cnVat, netCents: -(cnGross - cnVat) } : incomeVat(-cnGross, entry.vatRateBp, false);
    const reversing = await tx.entry.create({
      data: {
        entryDate: toDbDate4(today),
        modelId: sale.modelId,
        unitId: sale.unitId,
        customerId: sale.customerId,
        description: `Credit note ${numberFormatted} for ${sale.number}`,
        grossCents: reversedVat.grossCents,
        discountCents: 0,
        vatInvoice: entry.vatInvoice,
        vatRateBp: entry.vatRateBp,
        vatCents: reversedVat.vatCents,
        netCents: reversedVat.netCents,
        paymentStatus: "PAID",
        paymentMethodId: body.refundPayments[0].methodId ?? null,
        receivedById: body.refundPayments[0].receivedById,
        segment: entry.segment,
        source: "POS",
        createdById: currentUserId() ?? null
      }
    });
    for (const p of body.refundPayments) {
      await tx.payment.create({
        data: {
          date: toDbDate4(today),
          amountCents: -p.amountCents,
          methodId: p.methodId ?? null,
          receivedById: p.receivedById,
          entryId: reversing.id,
          saleId: sale.id,
          note: `Refund ${numberFormatted}`,
          createdById: currentUserId() ?? null
        }
      });
    }
    const refundedAgg = await tx.creditNote.aggregate({
      where: { saleId: sale.id },
      _sum: { totalGrossCents: true }
    });
    const fullyRefunded = (refundedAgg._sum.totalGrossCents ?? 0) >= sale.totalGrossCents;
    if (fullyRefunded) {
      await tx.sale.update({ where: { id: sale.id }, data: { status: "REFUNDED" } });
    }
    return { creditNote, reversingEntryId: reversing.id, fullyRefunded, saleNumber: sale.number };
  });
  await audit("CREATE", "credit_notes", result.creditNote.id, void 0, {
    numberFormatted: result.creditNote.numberFormatted,
    saleId,
    totalGrossCents: result.creditNote.totalGrossCents,
    restocked: result.creditNote.restocked,
    reason: body.reason
  });
  await audit("CREATE", "entries", result.reversingEntryId, void 0, {
    saleId,
    creditNoteId: result.creditNote.id,
    grossCents: -result.creditNote.totalGrossCents
  });
  if (result.fullyRefunded) {
    await audit("UPDATE", "sales", saleId, { status: "COMPLETED" }, { status: "REFUNDED" });
  }
  const cn = result.creditNote;
  return {
    creditNote: {
      id: cn.id,
      number: cn.number,
      numberFormatted: cn.numberFormatted,
      saleId,
      saleNumber: result.saleNumber,
      issueDate: today,
      reason: cn.reason,
      totalGrossCents: cn.totalGrossCents,
      totalVatCents: cn.totalVatCents,
      totalNetCents: cn.totalNetCents,
      restocked: cn.restocked,
      reversingEntryId: result.reversingEntryId,
      lines: cn.lines.map((l) => ({
        id: l.id,
        productId: l.productId,
        description: l.description,
        qty: Number(l.qty),
        unitPriceCents: l.unitPriceCents,
        vatRateBp: l.vatRateBp,
        lineGrossCents: l.lineGrossCents,
        lineVatCents: l.lineVatCents,
        lineNetCents: l.lineNetCents
      })),
      createdAt: cn.createdAt.toISOString()
    },
    saleStatus: result.fullyRefunded ? "REFUNDED" : "COMPLETED"
  };
}

// src/modules/pos/zreport.ts
init_src();
init_db();
init_settings();
init_pdf();
async function buildZReport(date) {
  const sales = await prisma.sale.findMany({
    where: { businessDate: toDbDate4(date), status: { in: ["COMPLETED", "REFUNDED"] } },
    include: {
      model: { select: { id: true, code: true, nameEn: true, nameFi: true } },
      lines: { select: { discountCents: true } }
    },
    orderBy: { id: "asc" }
  });
  const totals = { salesCount: sales.length, grossCents: 0, vatCents: 0, netCents: 0, discountCents: 0 };
  const byModelMap = /* @__PURE__ */ new Map();
  for (const sale of sales) {
    const discount = sale.cartDiscountCents + sale.lines.reduce((s, l) => s + l.discountCents, 0);
    totals.grossCents += sale.totalGrossCents;
    totals.vatCents += sale.totalVatCents;
    totals.netCents += sale.totalNetCents;
    totals.discountCents += discount;
    const row = byModelMap.get(sale.modelId) ?? { model: sale.model, salesCount: 0, grossCents: 0, vatCents: 0, netCents: 0, discountCents: 0 };
    row.salesCount += 1;
    row.grossCents += sale.totalGrossCents;
    row.vatCents += sale.totalVatCents;
    row.netCents += sale.totalNetCents;
    row.discountCents += discount;
    byModelMap.set(sale.modelId, row);
  }
  const saleIds = sales.map((s) => s.id);
  const payments = saleIds.length ? await prisma.payment.findMany({
    where: { saleId: { in: saleIds }, status: "ACTIVE", amountCents: { gt: 0 } },
    include: {
      method: { select: { id: true, name: true } },
      receivedBy: { select: { id: true, name: true } }
    }
  }) : [];
  const byMethodMap = /* @__PURE__ */ new Map();
  const byReceiverMap = /* @__PURE__ */ new Map();
  for (const p of payments) {
    const methodKey = p.methodId ?? 0;
    const methodRow = byMethodMap.get(methodKey) ?? { method: p.method, count: 0, amountCents: 0 };
    methodRow.count += 1;
    methodRow.amountCents += p.amountCents;
    byMethodMap.set(methodKey, methodRow);
    const receiverRow = byReceiverMap.get(p.receivedById) ?? { receivedBy: p.receivedBy, count: 0, amountCents: 0 };
    receiverRow.count += 1;
    receiverRow.amountCents += p.amountCents;
    byReceiverMap.set(p.receivedById, receiverRow);
  }
  const creditNotes = await prisma.creditNote.findMany({
    where: { issueDate: toDbDate4(date), saleId: { not: null } },
    include: { sale: { select: { number: true } } },
    orderBy: { id: "asc" }
  });
  const refunds = {
    count: creditNotes.length,
    grossCents: creditNotes.reduce((s, cn) => s + cn.totalGrossCents, 0),
    vatCents: creditNotes.reduce((s, cn) => s + cn.totalVatCents, 0),
    netCents: creditNotes.reduce((s, cn) => s + cn.totalNetCents, 0),
    creditNotes: creditNotes.map((cn) => ({
      id: cn.id,
      numberFormatted: cn.numberFormatted,
      saleNumber: cn.sale?.number ?? null,
      reason: cn.reason,
      grossCents: cn.totalGrossCents,
      restocked: cn.restocked
    }))
  };
  return {
    date,
    totals,
    byModel: [...byModelMap.values()].sort((a, b) => b.grossCents - a.grossCents),
    byMethod: [...byMethodMap.values()].sort((a, b) => b.amountCents - a.amountCents),
    byReceiver: [...byReceiverMap.values()].sort((a, b) => b.amountCents - a.amountCents),
    refunds
  };
}
var th = (text2) => ({ text: text2, bold: true, fontSize: 8, color: "#fff", fillColor: PDF_COLORS.navy });
var td = (text2, opts) => ({
  text: text2,
  fontSize: 8,
  bold: opts?.bold ?? false,
  alignment: opts?.right ? "right" : "left",
  ...opts?.color ? { color: opts.color } : {}
});
var emptyRow = (text2, cols) => [
  { text: text2, colSpan: cols, fontSize: 8, color: "#888" },
  ...new Array(cols - 1).fill({})
];
var sectionTitle = (text2) => ({ text: text2, bold: true, fontSize: 10, margin: [0, 10, 0, 4] });
var tableLayout = { hLineColor: () => "#e5e5e5", vLineColor: () => "#fff" };
async function zReportPdf(report) {
  const company = await getSetting("company", {});
  const name = company.name ?? "E Motion Works Oy";
  const t2 = report.totals;
  const totalsBody = [
    ["Sales", "Gross (incl. VAT)", "VAT", "Net", "Discounts given"].map(th),
    [
      td(String(t2.salesCount), { right: true }),
      td(pdfMoney(t2.grossCents), { right: true, bold: true }),
      td(pdfMoney(t2.vatCents), { right: true }),
      td(pdfMoney(t2.netCents), { right: true }),
      td(pdfMoney(t2.discountCents), { right: true })
    ]
  ];
  const modelBody = [
    ["Model", "Sales", "Gross", "VAT", "Net", "Discounts"].map(th),
    ...report.byModel.map((r) => [
      td(r.model.nameEn),
      td(String(r.salesCount), { right: true }),
      td(pdfMoney(r.grossCents), { right: true }),
      td(pdfMoney(r.vatCents), { right: true }),
      td(pdfMoney(r.netCents), { right: true }),
      td(pdfMoney(r.discountCents), { right: true })
    ]),
    ...report.byModel.length === 0 ? [emptyRow("No completed sales on this day", 6)] : []
  ];
  const methodBody = [
    ["Payment method", "Payments", "Amount"].map(th),
    ...report.byMethod.map((r) => [
      td(r.method?.name ?? "(not set)"),
      td(String(r.count), { right: true }),
      td(pdfMoney(r.amountCents), { right: true })
    ]),
    ...report.byMethod.length === 0 ? [emptyRow("No payments", 3)] : []
  ];
  const receiverBody = [
    ["Amount received by", "Payments", "Amount"].map(th),
    ...report.byReceiver.map((r) => [
      td(r.receivedBy.name),
      td(String(r.count), { right: true }),
      td(pdfMoney(r.amountCents), { right: true })
    ]),
    ...report.byReceiver.length === 0 ? [emptyRow("No payments", 3)] : []
  ];
  const refundBody = [
    ["Credit note", "Sale", "Reason", "Restocked", "Amount"].map(th),
    ...report.refunds.creditNotes.map((cn) => [
      td(cn.numberFormatted),
      td(cn.saleNumber ?? "\u2014"),
      td(cn.reason),
      td(cn.restocked ? "yes" : "no"),
      td(pdfMoney(cn.grossCents), { right: true, color: PDF_COLORS.red })
    ]),
    ...report.refunds.creditNotes.length === 0 ? [emptyRow("No refunds on this day", 5)] : [],
    ...report.refunds.count > 0 ? [
      [
        td("TOTAL", { bold: true }),
        td(""),
        td(""),
        td(""),
        td(pdfMoney(report.refunds.grossCents), { bold: true, right: true, color: PDF_COLORS.red })
      ]
    ] : []
  ];
  const doc = {
    content: [
      ...pdfHeader(name, "Z-report \u2014 POS day summary", `Business date ${report.date}`),
      sectionTitle("Totals"),
      { table: { headerRows: 1, widths: ["auto", "*", "*", "*", "*"], body: totalsBody }, layout: tableLayout },
      sectionTitle("By business model"),
      { table: { headerRows: 1, widths: ["*", "auto", "auto", "auto", "auto", "auto"], body: modelBody }, layout: tableLayout },
      sectionTitle("Payments by method"),
      { table: { headerRows: 1, widths: ["*", "auto", "auto"], body: methodBody }, layout: tableLayout },
      sectionTitle('Payments by receiver ("Amount received by")'),
      { table: { headerRows: 1, widths: ["*", "auto", "auto"], body: receiverBody }, layout: tableLayout },
      sectionTitle(`Refunds (credit notes issued ${report.date})`),
      { table: { headerRows: 1, widths: ["auto", "auto", "*", "auto", "auto"], body: refundBody }, layout: tableLayout },
      {
        text: `VAT amounts are per-line splits at each line's own rate (e.g. ${bpToPct(2550)} %). Generated ${(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 16)} UTC \u2014 E Motion Works business system`,
        fontSize: 7,
        color: "#999",
        margin: [0, 14, 0, 0]
      }
    ]
  };
  return buildPdf(doc);
}

// src/modules/pos/receipt.ts
init_src();
init_settings();
init_pdf();
async function loadCompany() {
  const raw = await getSetting("company", {});
  return {
    name: raw.name ?? "E Motion Works Oy",
    businessId: raw.businessId ?? "",
    vatNumber: raw.vatNumber ?? "",
    address: raw.address ?? "",
    postalCode: raw.postalCode ?? "",
    city: raw.city ?? "",
    country: raw.country ?? "Finland",
    phone: raw.phone ?? "",
    email: raw.email ?? ""
  };
}
var DICT = {
  EN: {
    receipt: "Receipt",
    date: "Date",
    item: "Item",
    customer: "Customer",
    discount: "Discount",
    cartDiscount: "Cart discount",
    subtotal: "Subtotal",
    total: "TOTAL",
    vatPct: "VAT %",
    net: "Net",
    vat: "VAT",
    gross: "Total",
    payments: "Payments",
    change: "Change",
    businessId: "Business ID (Y-tunnus)",
    vatNumber: "VAT no.",
    phone: "Tel.",
    creditNotes: "Credit notes",
    notVatInvoice: "This is not a VAT invoice",
    proforma: "NOT COMPLETED \u2014 PROFORMA",
    refunded: "REFUNDED",
    voided: "VOID",
    thanks: "Thank you!"
  },
  FI: {
    receipt: "Kuitti",
    date: "P\xE4iv\xE4ys",
    item: "Tuote",
    customer: "Asiakas",
    discount: "Alennus",
    cartDiscount: "Alennus (kori)",
    subtotal: "V\xE4lisumma",
    total: "YHTEENS\xC4",
    vatPct: "ALV %",
    net: "Veroton",
    vat: "ALV",
    gross: "Yhteens\xE4",
    payments: "Maksut",
    change: "Vaihtoraha",
    businessId: "Y-tunnus",
    vatNumber: "ALV-tunnus",
    phone: "Puh.",
    creditNotes: "Hyvityslaskut",
    notVatInvoice: "T\xE4m\xE4 ei ole ALV-kuitti",
    proforma: "KESKEN \u2014 PROFORMA",
    refunded: "HYVITETTY",
    voided: "MIT\xC4T\xD6ITY",
    thanks: "Kiitos!"
  }
};
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function helsinkiDateTime(d) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Helsinki",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")} ${get("hour")}:${get("minute")}`;
}
function receiptModel(sale) {
  const lang = sale.customer?.language === "FI" ? "FI" : "EN";
  const t2 = DICT[lang];
  const locale = lang === "FI" ? "fi" : "en";
  const exclVat = sale.pricesExclVat;
  const totals = effectiveSaleTotals(sale.lines, sale.cartDiscountCents, exclVat);
  const lineAmount = (l) => lineBasisCents(l, exclVat);
  const statusLabel = sale.status === "PARKED" ? t2.proforma : sale.status === "REFUNDED" ? t2.refunded : sale.status === "VOID" ? t2.voided : null;
  return {
    t: t2,
    locale,
    fmt: (cents2) => formatEUR(cents2, locale),
    qtyStr: (qty) => locale === "fi" ? String(qty).replace(".", ",") : String(qty),
    pctStr: (rateBp) => locale === "fi" ? String(bpToPct(rateBp)).replace(".", ",") : String(bpToPct(rateBp)),
    datetime: helsinkiDateTime(sale.completedAt ?? sale.createdAt),
    statusLabel,
    // A completed non-VAT sale must not present itself as a VAT invoice.
    showVatTable: sale.entry ? sale.entry.vatInvoice : true,
    vatRows: vatByRate(totals.lines),
    exclVat,
    lineAmount,
    lineSum: sale.lines.reduce((s, l) => s + lineAmount(l), 0),
    payments: sale.payments.filter((p) => p.status === "ACTIVE" && p.amountCents >= 0)
  };
}
function receiptHtml(sale, company, width) {
  const m = receiptModel(sale);
  const t2 = m.t;
  const esc2 = escapeHtml;
  const row = (left, right, cls = "") => `<div class="row${cls ? ` ${cls}` : ""}"><span>${left}</span><span>${right}</span></div>`;
  const companyLines = [
    [company.address, [company.postalCode, company.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),
    [company.phone ? `${t2.phone} ${company.phone}` : "", company.email].filter(Boolean).join(" \xB7 ")
  ].filter((l) => l !== "");
  const lineBlocks = sale.lines.map((l) => {
    const parts = [
      row(esc2(l.description), m.fmt(m.lineAmount(l))),
      row(`${m.qtyStr(Number(l.qty))} \xD7 ${m.fmt(l.unitPriceCents)}`, "", "muted")
    ];
    if (l.discountCents > 0) {
      parts.splice(
        1,
        0,
        row(
          `${t2.discount}${l.discountReason ? ` (${esc2(l.discountReason)})` : ""}`,
          `\u2212${m.fmt(l.discountCents)}`,
          "muted"
        )
      );
    }
    return parts.join("\n");
  }).join("\n");
  const cartDiscountBlock = [
    ...sale.cartDiscountCents > 0 || m.exclVat ? [row(t2.subtotal, m.fmt(m.lineSum))] : [],
    ...sale.cartDiscountCents > 0 ? [
      row(
        `${t2.cartDiscount}${sale.cartDiscountReason ? ` (${esc2(sale.cartDiscountReason)})` : ""}`,
        `\u2212${m.fmt(sale.cartDiscountCents)}`
      )
    ] : [],
    // excl.-VAT sale: the VAT is added on top of the subtotal before the total
    ...m.exclVat ? [row(t2.vat, m.fmt(sale.totalVatCents))] : []
  ].join("\n");
  const vatBlock = m.showVatTable ? `<table>
<tr><th>${t2.vatPct}</th><th class="r">${t2.net}</th><th class="r">${t2.vat}</th><th class="r">${t2.gross}</th></tr>
${m.vatRows.map(
    (r) => `<tr><td>${m.pctStr(r.rateBp)}</td><td class="r">${m.fmt(r.netCents)}</td><td class="r">${m.fmt(
      r.vatCents
    )}</td><td class="r">${m.fmt(r.grossCents)}</td></tr>`
  ).join("\n")}
</table>` : `<div class="c muted">${t2.notVatInvoice}</div>`;
  const paymentBlocks = m.payments.map((p) => {
    const tendered = p.amountCents + (p.changeCents ?? 0);
    const parts = [row(esc2(p.method?.name ?? "\u2014"), m.fmt(tendered))];
    if ((p.changeCents ?? 0) > 0) parts.push(row(t2.change, `\u2212${m.fmt(p.changeCents ?? 0)}`));
    return parts.join("\n");
  }).join("\n");
  const creditNoteBlock = sale.creditNotes.length > 0 ? `<hr/>
<div class="muted">${t2.creditNotes}</div>
${sale.creditNotes.map((cn) => row(esc2(cn.numberFormatted), `\u2212${m.fmt(cn.totalGrossCents)}`)).join("\n")}` : "";
  const contentWidthMm = width === 80 ? 72 : 50;
  return `<!doctype html>
<html lang="${m.locale}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${esc2(t2.receipt)} ${esc2(sale.number)}</title>
<style>
@page { size: ${width}mm auto; margin: 3mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  width: ${contentWidthMm}mm;
  margin: 0 auto;
  padding: 2mm 0;
  font-family: "Courier New", ui-monospace, Menlo, monospace;
  font-size: ${width === 58 ? "10px" : "11px"};
  line-height: 1.35;
  color: #000;
  background: #fff;
}
.c { text-align: center; }
.r { text-align: right; }
.muted { font-size: 0.9em; color: #333; }
.row { display: flex; justify-content: space-between; gap: 6px; }
.row span:last-child { white-space: nowrap; }
.total { font-weight: bold; font-size: 1.15em; }
.status { font-weight: bold; letter-spacing: 1px; margin: 4px 0; }
h1 { font-size: 1.2em; margin: 0 0 2px; }
hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 1px 0; font-weight: normal; text-align: left; font-size: 0.95em; }
th { border-bottom: 1px dashed #000; }
@media screen { body { max-width: 420px; padding: 12px; } }
</style>
</head>
<body>
<header class="c">
<h1>${esc2(company.name)}</h1>
${companyLines.map((l) => `<div class="muted">${esc2(l)}</div>`).join("\n")}
<div class="muted">${esc2(t2.businessId)}: ${esc2(company.businessId || "\u2014")}</div>
${company.vatNumber ? `<div class="muted">${esc2(t2.vatNumber)}: ${esc2(company.vatNumber)}</div>` : ""}
</header>
<hr/>
${row(t2.receipt, esc2(sale.number))}
${row(t2.date, esc2(m.datetime))}
${sale.customer ? row(t2.customer, esc2(sale.customer.name)) : ""}
${m.statusLabel ? `<div class="c status">${esc2(m.statusLabel)}</div>` : ""}
<hr/>
${lineBlocks}
<hr/>
${cartDiscountBlock}
${row(t2.total, m.fmt(sale.totalGrossCents), "total")}
<hr/>
${vatBlock}
<hr/>
<div class="muted">${t2.payments}</div>
${paymentBlocks}
${creditNoteBlock}
<hr/>
<div class="c">${esc2(t2.thanks)}</div>
</body>
</html>`;
}
var th2 = (text2) => ({ text: text2, bold: true, fontSize: 8, color: "#fff", fillColor: PDF_COLORS.navy });
var td2 = (text2, opts) => ({
  text: text2,
  fontSize: 8.5,
  bold: opts?.bold ?? false,
  alignment: opts?.right ? "right" : "left",
  ...opts?.color ? { color: opts.color } : {}
});
var tableLayout2 = { hLineColor: () => "#e5e5e5", vLineColor: () => "#fff" };
async function receiptPdf(sale, company) {
  const m = receiptModel(sale);
  const t2 = m.t;
  const money2 = (cents2) => pdfMoney(cents2, m.locale);
  const sellerLines = [
    [company.address, [company.postalCode, company.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),
    `${t2.businessId}: ${company.businessId || "\u2014"}${company.vatNumber ? `   ${t2.vatNumber}: ${company.vatNumber}` : ""}`,
    [company.phone ? `${t2.phone} ${company.phone}` : "", company.email].filter(Boolean).join(" \xB7 ")
  ].filter((l) => l !== "");
  const linesBody = [
    ["#", t2.item, "Qty", "\xE0", t2.discount, m.exclVat ? t2.net : t2.gross, t2.vatPct].map(th2),
    ...sale.lines.map((l, i) => [
      td2(String(i + 1)),
      td2(l.description),
      td2(m.qtyStr(Number(l.qty)), { right: true }),
      td2(money2(l.unitPriceCents), { right: true }),
      td2(l.discountCents > 0 ? `\u2212${money2(l.discountCents)}` : "", { right: true }),
      td2(money2(m.lineAmount(l)), { right: true }),
      td2(m.pctStr(l.vatRateBp), { right: true })
    ])
  ];
  const totalsStack = [
    ...sale.cartDiscountCents > 0 || m.exclVat ? [{ text: `${t2.subtotal}: ${money2(m.lineSum)}`, fontSize: 9, alignment: "right" }] : [],
    ...sale.cartDiscountCents > 0 ? [
      {
        text: `${t2.cartDiscount}${sale.cartDiscountReason ? ` (${sale.cartDiscountReason})` : ""}: \u2212${money2(sale.cartDiscountCents)}`,
        fontSize: 9,
        alignment: "right"
      }
    ] : [],
    ...m.exclVat ? [{ text: `${t2.vat}: ${money2(sale.totalVatCents)}`, fontSize: 9, alignment: "right" }] : [],
    {
      text: `${t2.total}: ${money2(sale.totalGrossCents)}`,
      fontSize: 12,
      bold: true,
      alignment: "right",
      margin: [0, 2, 0, 0]
    }
  ];
  const vatBody = [
    [t2.vatPct, t2.net, t2.vat, t2.gross].map(th2),
    ...m.vatRows.map((r) => [
      td2(m.pctStr(r.rateBp), { right: true }),
      td2(money2(r.netCents), { right: true }),
      td2(money2(r.vatCents), { right: true }),
      td2(money2(r.grossCents), { right: true })
    ])
  ];
  const paymentsBody = [
    [t2.payments, "", t2.change].map(th2),
    ...m.payments.map((p) => [
      td2(p.method?.name ?? "\u2014"),
      td2(money2(p.amountCents + (p.changeCents ?? 0)), { right: true }),
      td2((p.changeCents ?? 0) > 0 ? `\u2212${money2(p.changeCents ?? 0)}` : "", { right: true })
    ]),
    ...m.payments.length === 0 ? [[{ text: "\u2014", colSpan: 3, fontSize: 8.5, color: "#888" }, {}, {}]] : []
  ];
  const doc = {
    content: [
      ...pdfHeader(company.name, `${t2.receipt} ${sale.number}`, `${t2.date} ${m.datetime}`),
      ...sellerLines.map((l) => ({ text: l, fontSize: 8.5, color: "#555" })),
      ...sale.customer ? [{ text: `${t2.customer}: ${sale.customer.name}`, fontSize: 9, margin: [0, 6, 0, 0] }] : [],
      ...m.statusLabel ? [{ text: m.statusLabel, fontSize: 10, bold: true, color: PDF_COLORS.red, margin: [0, 6, 0, 0] }] : [],
      { text: " ", fontSize: 4 },
      {
        table: { headerRows: 1, widths: ["auto", "*", "auto", "auto", "auto", "auto", "auto"], body: linesBody },
        layout: tableLayout2,
        margin: [0, 4, 0, 6]
      },
      { stack: totalsStack, margin: [0, 0, 0, 8] },
      ...m.showVatTable ? [
        {
          table: { headerRows: 1, widths: ["auto", "auto", "auto", "auto"], body: vatBody },
          layout: tableLayout2,
          margin: [0, 0, 0, 8]
        }
      ] : [{ text: t2.notVatInvoice, fontSize: 9, italics: true, margin: [0, 0, 0, 8] }],
      { table: { headerRows: 1, widths: ["*", "auto", "auto"], body: paymentsBody }, layout: tableLayout2 },
      ...sale.creditNotes.length > 0 ? [
        { text: t2.creditNotes, bold: true, fontSize: 9, margin: [0, 8, 0, 2] },
        ...sale.creditNotes.map((cn) => ({
          text: `${cn.numberFormatted} (${toIsoDate3(cn.issueDate)}): \u2212${money2(cn.totalGrossCents)} \u2014 ${cn.reason}`,
          fontSize: 8.5,
          color: PDF_COLORS.red
        }))
      ] : [],
      { text: t2.thanks, fontSize: 10, margin: [0, 14, 0, 0], alignment: "center" }
    ]
  };
  return buildPdf(doc);
}

// src/modules/pos/router.ts
var posRouter = Router16();
posRouter.use(requireAuth("ADMIN", "STAFF"));
async function saleResponse(id) {
  return serializeSaleDetail(await loadSaleDetail(id));
}
posRouter.post("/sales", validate({ body: CreateSaleSchema }), async (req, res, next) => {
  try {
    const id = await createSale(req.body);
    res.status(201).json({ sale: await saleResponse(id) });
  } catch (err2) {
    next(err2);
  }
});
posRouter.get("/sales", validate({ query: ListSalesQuerySchema }), async (req, res, next) => {
  try {
    res.json(await listSales(req.query));
  } catch (err2) {
    next(err2);
  }
});
posRouter.get("/sales/:id", validate({ params: idParam7 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    res.json({ sale: await saleResponse(id) });
  } catch (err2) {
    next(err2);
  }
});
posRouter.post(
  "/sales/:id/lines",
  validate({ params: idParam7, body: AddLineSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      await addLine(id, req.body);
      res.status(201).json({ sale: await saleResponse(id) });
    } catch (err2) {
      next(err2);
    }
  }
);
posRouter.put(
  "/sales/:id/lines/:lineId",
  validate({ params: lineParams, body: UpdateLineSchema }),
  async (req, res, next) => {
    try {
      const { id, lineId } = req.params;
      await updateLine(id, lineId, req.body);
      res.json({ sale: await saleResponse(id) });
    } catch (err2) {
      next(err2);
    }
  }
);
posRouter.delete("/sales/:id/lines/:lineId", validate({ params: lineParams }), async (req, res, next) => {
  try {
    const { id, lineId } = req.params;
    await deleteLine(id, lineId);
    res.json({ sale: await saleResponse(id) });
  } catch (err2) {
    next(err2);
  }
});
posRouter.put("/sales/:id", validate({ params: idParam7, body: UpdateSaleSchema }), async (req, res, next) => {
  try {
    const { id } = req.params;
    await updateSale(id, req.body);
    res.json({ sale: await saleResponse(id) });
  } catch (err2) {
    next(err2);
  }
});
posRouter.post(
  "/sales/:id/complete",
  validate({ params: idParam7, body: CompleteSaleSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const entryId = await completeSale(id, req.body);
      res.json({ sale: await saleResponse(id), entryId });
    } catch (err2) {
      next(err2);
    }
  }
);
posRouter.post("/sales/:id/park", validate({ params: idParam7 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    await parkSale(id);
    res.json({ sale: await saleResponse(id) });
  } catch (err2) {
    next(err2);
  }
});
posRouter.delete("/sales/:id", validate({ params: idParam7 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    await voidParkedSale(id);
    res.json({ sale: await saleResponse(id) });
  } catch (err2) {
    next(err2);
  }
});
posRouter.post(
  "/sales/:id/refund",
  validate({ params: idParam7, body: RefundSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await refundSale(id, req.body);
      res.json({
        creditNote: result.creditNote,
        receiptPdfUrl: `/api/pos/sales/${id}/receipt?format=pdf`,
        saleStatus: result.saleStatus
      });
    } catch (err2) {
      next(err2);
    }
  }
);
posRouter.get(
  "/sales/:id/receipt",
  validate({ params: idParam7, query: ReceiptQuerySchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const query = req.query;
      const sale = await loadSaleDetail(id);
      if (sale.status === "VOID") {
        throw conflict("SALE_VOID", "A voided sale has no receipt");
      }
      const company = await loadCompany();
      if (query.format === "pdf") {
        const pdf = await receiptPdf(sale, company);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `inline; filename="receipt-${sale.number}.pdf"`);
        res.send(pdf);
        return;
      }
      res.type("html").send(receiptHtml(sale, company, query.width === 58 ? 58 : 80));
    } catch (err2) {
      next(err2);
    }
  }
);
posRouter.get("/z-report", validate({ query: ZReportQuerySchema }), async (req, res, next) => {
  try {
    const query = req.query;
    const date = query.date ?? todayInHelsinki();
    assertRealDate(date);
    const report = await buildZReport(date);
    if (query.format === "pdf") {
      const pdf = await zReportPdf(report);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="z-report-${date}.pdf"`);
      res.send(pdf);
      return;
    }
    res.json(report);
  } catch (err2) {
    next(err2);
  }
});

// src/modules/invoices/router.ts
init_src();
init_db();
init_errors();
import { Router as Router17 } from "express";

// src/modules/invoices/schemas.ts
import { z as z16 } from "zod";
var isoDate10 = z16.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
var InvoiceStatusEnum = z16.enum(["DRAFT", "SENT", "PARTIALLY_PAID", "PAID", "CANCELLED"]);
var blankToUndefined3 = (v) => typeof v === "string" && v.trim() === "" ? void 0 : v;
var filter3 = (schema) => z16.preprocess(blankToUndefined3, schema);
var boolParam2 = z16.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");
var ListInvoicesQuery = z16.object({
  status: filter3(InvoiceStatusEnum.optional()),
  customerId: filter3(z16.coerce.number().int().positive().optional()),
  overdue: filter3(boolParam2.optional()),
  from: filter3(isoDate10.optional()),
  to: filter3(isoDate10.optional()),
  q: filter3(z16.string().trim().min(1).max(120).optional()),
  page: filter3(z16.coerce.number().int().min(1).default(1)),
  pageSize: filter3(z16.coerce.number().int().min(1).max(200).default(50))
});
var OverdueQuery = z16.object({
  page: filter3(z16.coerce.number().int().min(1).default(1)),
  pageSize: filter3(z16.coerce.number().int().min(1).max(200).default(50))
});
var ListCreditNotesQuery = z16.object({
  from: filter3(isoDate10.optional()),
  to: filter3(isoDate10.optional()),
  q: filter3(z16.string().trim().min(1).max(120).optional()),
  page: filter3(z16.coerce.number().int().min(1).default(1)),
  pageSize: filter3(z16.coerce.number().int().min(1).max(200).default(50))
});
var PdfQuery = z16.object({
  format: filter3(z16.enum(["a4", "thermal"]).default("a4")),
  width: filter3(
    z16.coerce.number().int().refine((w) => w === 58 || w === 80, "width must be 58 or 80").default(80)
  )
});
var IdParam2 = z16.object({ id: z16.coerce.number().int().positive() });
var qtySchema2 = z16.number().positive().max(1e5).transform((q) => Math.round(q * 100) / 100).refine((q) => q > 0, "Quantity is too small");
var InvoiceLineInput = z16.object({
  productId: z16.number().int().positive().nullish(),
  description: z16.string().trim().min(1).max(300).nullish(),
  qty: qtySchema2,
  unitPriceCents: z16.number().int().min(0).max(1e8).nullish(),
  discountCents: z16.number().int().min(0).max(1e8).default(0),
  discountReason: z16.string().trim().max(200).nullish(),
  vatRateBp: z16.number().int().min(0).max(1e4).nullish(),
  isLabour: z16.boolean().default(false)
}).refine((l) => l.productId != null || l.description != null && l.description !== "", {
  message: "Each line needs a productId or a description"
}).refine((l) => l.productId != null || l.unitPriceCents != null, {
  message: "unitPriceCents is required for free-text lines"
});
var CreateInvoiceSchema = z16.object({
  customerId: z16.number().int().positive(),
  modelId: z16.number().int().positive().nullish(),
  unitId: z16.number().int().positive().nullish(),
  rentalId: z16.number().int().positive().nullish(),
  language: z16.enum(["EN", "FI"]).optional(),
  issueDate: isoDate10,
  deliveryDate: isoDate10.nullish(),
  periodText: z16.string().trim().min(1).max(120).nullish(),
  termsDays: z16.number().int().min(0).max(365).optional(),
  dueDate: isoDate10.optional(),
  notes: z16.string().trim().max(2e3).nullish(),
  lines: z16.array(InvoiceLineInput).min(1).max(200),
  /** true = send right after saving (lock, book income, email the PDF to the customer). */
  send: z16.boolean().optional()
});
var UpdateInvoiceSchema = CreateInvoiceSchema.partial();
var SendInvoiceSchema = z16.object({
  email: z16.string().trim().email().max(200).optional()
});
var AddPaymentSchema = z16.object({
  date: isoDate10,
  amountCents: z16.number().int().min(1).max(1e8),
  methodId: z16.number().int().positive().nullish(),
  receivedById: z16.number().int().positive(),
  reference: z16.string().trim().max(70).nullish()
});
var CreditNoteSchema = z16.object({
  reason: z16.string().trim().min(1).max(500),
  /** Absent = FULL credit (all lines, invoice CANCELLED + entry voided). */
  lines: z16.array(z16.object({ lineId: z16.number().int().positive(), qty: qtySchema2 })).min(1).max(200).optional(),
  restock: z16.boolean().default(false)
});
var RemindSchema = z16.object({
  email: z16.string().trim().email().max(200).optional()
});

// src/modules/invoices/router.ts
init_service2();

// src/modules/invoices/credit-notes.ts
init_src();
init_db();
init_errors();
init_context();
init_audit();
init_entries();
init_service2();
var creditNoteListInclude = {
  invoice: {
    select: { id: true, numberFormatted: true, customer: { select: { id: true, name: true } } }
  },
  sale: { select: { id: true, number: true } }
};
var creditNoteDetailInclude = {
  invoice: { include: { customer: true } },
  sale: { include: { customer: true } },
  lines: {
    include: { product: { select: { id: true, sku: true, nameEn: true, nameFi: true } } },
    orderBy: { id: "asc" }
  }
};
function serializeCreditNoteSummary(cn) {
  return {
    id: cn.id,
    number: cn.number,
    numberFormatted: cn.numberFormatted,
    invoice: cn.invoice ? {
      id: cn.invoice.id,
      numberFormatted: cn.invoice.numberFormatted,
      customer: { id: cn.invoice.customer.id, name: cn.invoice.customer.name }
    } : null,
    sale: cn.sale ? { id: cn.sale.id, number: cn.sale.number } : null,
    issueDate: fromDbDate2(cn.issueDate),
    reason: cn.reason,
    totalGrossCents: cn.totalGrossCents,
    totalVatCents: cn.totalVatCents,
    totalNetCents: cn.totalNetCents,
    restocked: cn.restocked,
    createdAt: cn.createdAt.toISOString()
  };
}
function serializeCreditNote(cn) {
  return {
    ...serializeCreditNoteSummary(cn),
    lines: cn.lines.map((l) => ({
      id: l.id,
      productId: l.productId,
      product: l.product ? { id: l.product.id, sku: l.product.sku, nameEn: l.product.nameEn, nameFi: l.product.nameFi } : null,
      description: l.description,
      qty: Number(l.qty),
      unitPriceCents: l.unitPriceCents,
      vatRateBp: l.vatRateBp,
      lineGrossCents: l.lineGrossCents,
      lineVatCents: l.lineVatCents,
      lineNetCents: l.lineNetCents
    }))
  };
}
async function loadCreditNoteDetail(id) {
  const cn = await prisma.creditNote.findUnique({ where: { id }, include: creditNoteDetailInclude });
  if (!cn) throw notFound("Credit note");
  return cn;
}
async function listCreditNotes(q) {
  const and = [];
  if (q.from) and.push({ issueDate: { gte: toDbDate5(q.from) } });
  if (q.to) and.push({ issueDate: { lte: toDbDate5(q.to) } });
  if (q.q) {
    and.push({
      OR: [
        { numberFormatted: { contains: q.q } },
        { reason: { contains: q.q } },
        { invoice: { is: { numberFormatted: { contains: q.q } } } },
        { invoice: { is: { customer: { is: { name: { contains: q.q } } } } } }
      ]
    });
  }
  const where = and.length ? { AND: and } : {};
  const [total, rows] = await Promise.all([
    prisma.creditNote.count({ where }),
    prisma.creditNote.findMany({
      where,
      include: creditNoteListInclude,
      orderBy: [{ issueDate: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize
    })
  ]);
  return {
    creditNotes: rows.map(serializeCreditNoteSummary),
    total,
    page: q.page,
    pageSize: q.pageSize
  };
}
function partialGross(line, qty) {
  const origH = Math.round(Number(line.qty) * 100);
  const qtyH = Math.round(qty * 100);
  if (qtyH === origH) return line.lineGrossCents;
  return roundHalfAwayFromZero(line.lineGrossCents * qtyH / origH);
}
async function createCreditNote(invoiceId, body) {
  const invoice = await loadInvoiceDetail(invoiceId);
  if (invoice.status === "DRAFT") {
    throw conflict("NOT_SENT", "Draft invoices are edited or deleted, not credited");
  }
  if (invoice.status === "CANCELLED") {
    throw conflict("INVOICE_CANCELLED", "The invoice is already cancelled");
  }
  const previousCredited = invoice.creditNotes.reduce((sum, cn) => sum + cn.totalGrossCents, 0);
  const full = body.lines === void 0;
  if (full && previousCredited > 0) {
    throw conflict(
      "ALREADY_CREDITED",
      "Partial credit notes exist for this invoice \u2014 credit the remaining lines explicitly"
    );
  }
  const credited = [];
  if (full) {
    for (const line of invoice.lines) {
      credited.push({
        invoiceLine: line,
        qty: Number(line.qty),
        grossCents: line.lineGrossCents,
        vatCents: line.lineVatCents,
        netCents: line.lineNetCents
      });
    }
  } else {
    const byId = new Map(invoice.lines.map((l) => [l.id, l]));
    const lineKey = (l) => `${l.productId ?? ""}|${l.description}|${l.unitPriceCents}|${l.vatRateBp}`;
    const creditNoteLines = await prisma.creditNoteLine.findMany({
      where: { creditNote: { invoiceId } },
      select: { productId: true, description: true, unitPriceCents: true, vatRateBp: true, qty: true }
    });
    const creditedH = /* @__PURE__ */ new Map();
    for (const cl of creditNoteLines) {
      creditedH.set(lineKey(cl), (creditedH.get(lineKey(cl)) ?? 0) + Math.round(Number(cl.qty) * 100));
    }
    const invoicedH = /* @__PURE__ */ new Map();
    for (const l of invoice.lines) {
      invoicedH.set(lineKey(l), (invoicedH.get(lineKey(l)) ?? 0) + Math.round(Number(l.qty) * 100));
    }
    for (const sel of body.lines ?? []) {
      const line = byId.get(sel.lineId);
      if (!line) {
        throw badRequest("BAD_LINE", `Line ${sel.lineId} does not belong to invoice ${invoice.numberFormatted}`);
      }
      if (credited.some((c) => c.invoiceLine.id === line.id)) {
        throw badRequest("DUPLICATE_LINE", `Line ${sel.lineId} appears twice in the credit note`);
      }
      if (Math.round(sel.qty * 100) > Math.round(Number(line.qty) * 100)) {
        throw badRequest("BAD_QTY", `Line ${sel.lineId}: cannot credit more than the invoiced quantity`);
      }
      const key = lineKey(line);
      const remainingH = (invoicedH.get(key) ?? 0) - (creditedH.get(key) ?? 0);
      if (Math.round(sel.qty * 100) > remainingH) {
        throw conflict(
          "ALREADY_CREDITED",
          `Line ${sel.lineId}: only ${(Math.max(0, remainingH) / 100).toString()} left to credit`
        );
      }
      creditedH.set(key, (creditedH.get(key) ?? 0) + Math.round(sel.qty * 100));
      const grossCents = partialGross(line, sel.qty);
      const split = splitGross(grossCents, line.vatRateBp);
      credited.push({ invoiceLine: line, qty: sel.qty, grossCents, vatCents: split.vatCents, netCents: split.netCents });
    }
  }
  const totalGross = credited.reduce((s, c) => s + c.grossCents, 0);
  const totalVat = credited.reduce((s, c) => s + c.vatCents, 0);
  const totalNet = credited.reduce((s, c) => s + c.netCents, 0);
  if (!full && totalGross <= 0) {
    throw badRequest("NOTHING_TO_CREDIT", "The selected lines amount to nothing");
  }
  if (previousCredited + totalGross > invoice.totalGrossCents) {
    throw conflict("CREDIT_EXCEEDS_INVOICE", "Credit notes would exceed the invoice total");
  }
  const today = todayInHelsinki();
  const issueDb = toDbDate5(today);
  const rate = dominantRateBp(credited.map((c) => ({ vatRateBp: c.invoiceLine.vatRateBp, lineGrossCents: c.grossCents })));
  const entry = invoice.entry && invoice.entry.status === "ACTIVE" ? invoice.entry : null;
  const creditedTotal = previousCredited + totalGross;
  let finalStatus = full ? "CANCELLED" : invoice.status === "PAID" ? "PAID" : invoice.status;
  if (!full && (invoice.status === "SENT" || invoice.status === "PARTIALLY_PAID")) {
    const dueAfter = invoice.totalGrossCents - creditedTotal;
    if (invoice.paidCents > 0 && invoice.paidCents >= dueAfter) finalStatus = "PAID";
    else if (invoice.paidCents === 0 && dueAfter <= 0) finalStatus = "CANCELLED";
  }
  let receiverId = entry?.receivedById ?? null;
  if (receiverId == null && invoice.paidCents > 0) {
    const lastPayment = await prisma.payment.findFirst({
      where: { invoiceId, status: "ACTIVE", amountCents: { gt: 0 } },
      orderBy: { id: "desc" },
      select: { receivedById: true }
    });
    receiverId = lastPayment?.receivedById ?? null;
  }
  const dueAfterCredit = Math.max(0, invoice.totalGrossCents - creditedTotal);
  const refundCents = !full && receiverId != null ? Math.min(totalGross, Math.max(0, invoice.paidCents - dueAfterCredit)) : 0;
  const cnId = await prisma.$transaction(async (tx) => {
    const number = await nextNumber(tx, "CREDIT_NOTE");
    const numberFormatted = `CN-${today.slice(0, 4)}-${String(number).padStart(4, "0")}`;
    const cn = await tx.creditNote.create({
      data: {
        number,
        numberFormatted,
        invoiceId,
        issueDate: issueDb,
        reason: body.reason,
        totalGrossCents: totalGross,
        totalVatCents: totalVat,
        totalNetCents: totalNet,
        restocked: body.restock,
        createdById: currentUserId() ?? null,
        lines: {
          create: credited.map((c) => ({
            productId: c.invoiceLine.productId,
            description: c.invoiceLine.description,
            qty: c.qty,
            unitPriceCents: c.invoiceLine.unitPriceCents,
            vatRateBp: c.invoiceLine.vatRateBp,
            lineGrossCents: c.grossCents,
            lineVatCents: c.vatCents,
            lineNetCents: c.netCents
          }))
        }
      }
    });
    if (body.restock) {
      for (const c of credited) {
        if (c.invoiceLine.productId == null || !c.invoiceLine.product?.trackStock) continue;
        const moveQty = roundHalfAwayFromZero(c.qty);
        if (moveQty <= 0) continue;
        await tx.stockMovement.create({
          data: {
            productId: c.invoiceLine.productId,
            type: "RETURN",
            qty: moveQty,
            creditNoteId: cn.id,
            notes: `Credit note ${numberFormatted} for invoice ${invoice.numberFormatted}`,
            createdById: currentUserId() ?? null
          }
        });
      }
    }
    if (full) {
      if (entry) await voidEntry(tx, entry.id, `Credit note ${numberFormatted}: ${body.reason}`);
      await tx.payment.updateMany({
        where: { invoiceId, status: "ACTIVE" },
        data: { status: "VOID" }
      });
      await tx.invoice.update({
        where: { id: invoiceId },
        data: { status: "CANCELLED", paidCents: 0 }
      });
      return cn.id;
    }
    const reversingStatus = finalStatus === "PAID" && receiverId != null ? "PAID" : "INVOICED";
    const reversing = await tx.entry.create({
      data: {
        entryDate: issueDb,
        modelId: entry?.modelId ?? invoice.modelId ?? await sparePartsModelId(tx),
        unitId: invoice.unitId,
        customerId: invoice.customerId,
        description: `Credit note ${numberFormatted} for invoice ${invoice.numberFormatted}`,
        grossCents: -totalGross,
        discountCents: 0,
        vatInvoice: true,
        vatRateBp: rate,
        vatCents: -totalVat,
        netCents: -totalNet,
        paymentStatus: reversingStatus,
        paymentMethodId: entry?.paymentMethodId ?? null,
        receivedById: reversingStatus === "PAID" ? receiverId : null,
        segment: invoice.customer.type,
        source: "WEB",
        createdById: currentUserId() ?? null
      }
    });
    if (refundCents > 0 && receiverId != null) {
      await tx.payment.create({
        data: {
          date: issueDb,
          amountCents: -refundCents,
          methodId: entry?.paymentMethodId ?? null,
          receivedById: receiverId,
          entryId: reversing.id,
          invoiceId,
          note: `Refund \u2014 credit note ${numberFormatted}`,
          createdById: currentUserId() ?? null
        }
      });
    }
    if (entry && finalStatus === "PAID" && entry.paymentStatus !== "PAID" && receiverId != null) {
      await tx.entry.update({
        where: { id: entry.id },
        data: { paymentStatus: "PAID", receivedById: receiverId }
      });
    }
    await tx.invoice.update({
      where: { id: invoiceId },
      data: { status: finalStatus, paidCents: invoice.paidCents - refundCents }
    });
    return cn.id;
  });
  const created = await prisma.creditNote.findUnique({ where: { id: cnId }, include: { lines: true } });
  await audit("CREATE", "credit_notes", cnId, void 0, created);
  if (entry && full) {
    await audit("VOID", "entries", entry.id, { status: "ACTIVE" }, {
      status: "VOID",
      voidReason: `Credit note for invoice ${invoice.numberFormatted}: ${body.reason}`
    });
  }
  await audit(
    "UPDATE",
    "invoices",
    invoiceId,
    { status: invoice.status, paidCents: invoice.paidCents },
    {
      status: full ? "CANCELLED" : finalStatus,
      paidCents: full ? 0 : invoice.paidCents - refundCents,
      creditNoteId: cnId
    }
  );
  return cnId;
}

// src/modules/invoices/router.ts
init_pdf2();
var invoicesRouter = Router17();
invoicesRouter.use(requireAuth());
function buildListWhere(q, today) {
  const and = [];
  if (q.status) and.push({ status: q.status });
  if (q.customerId) and.push({ customerId: q.customerId });
  if (q.from) and.push({ issueDate: { gte: toDbDate5(q.from) } });
  if (q.to) and.push({ issueDate: { lte: toDbDate5(q.to) } });
  if (q.overdue === true) {
    and.push({ status: { in: ["SENT", "PARTIALLY_PAID"] }, dueDate: { lt: toDbDate5(today) } });
  }
  if (q.overdue === false) {
    and.push({
      OR: [{ status: { notIn: ["SENT", "PARTIALLY_PAID"] } }, { dueDate: { gte: toDbDate5(today) } }]
    });
  }
  if (q.q) {
    and.push({
      OR: [
        { numberFormatted: { contains: q.q } },
        { referenceNumber: { contains: q.q } },
        { notes: { contains: q.q } },
        { customer: { is: { name: { contains: q.q } } } }
      ]
    });
  }
  return and.length ? { AND: and } : {};
}
invoicesRouter.get("/", validate({ query: ListInvoicesQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const today = todayInHelsinki();
    const where = buildListWhere(q, today);
    const openWhere = {
      AND: [where, { status: { in: ["SENT", "PARTIALLY_PAID"] } }]
    };
    const overdueWhere = {
      AND: [where, { status: { in: ["SENT", "PARTIALLY_PAID"] }, dueDate: { lt: toDbDate5(today) } }]
    };
    const [total, rows, allAgg, openOutstanding, overdueOutstanding] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        include: invoiceListInclude,
        orderBy: [{ issueDate: "desc" }, { id: "desc" }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize
      }),
      prisma.invoice.aggregate({
        where,
        _sum: { totalGrossCents: true, totalVatCents: true, totalNetCents: true, paidCents: true }
      }),
      outstandingSum(openWhere),
      outstandingSum(overdueWhere)
    ]);
    res.json({
      invoices: rows.map((inv) => serializeInvoice(inv, today)),
      total,
      page: q.page,
      pageSize: q.pageSize,
      sums: {
        grossCents: allAgg._sum.totalGrossCents ?? 0,
        vatCents: allAgg._sum.totalVatCents ?? 0,
        netCents: allAgg._sum.totalNetCents ?? 0,
        paidCents: allAgg._sum.paidCents ?? 0,
        outstandingCents: openOutstanding,
        overdueCents: overdueOutstanding
      }
    });
  } catch (err2) {
    next(err2);
  }
});
invoicesRouter.get("/credit-notes", validate({ query: ListCreditNotesQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    res.json(await listCreditNotes(q));
  } catch (err2) {
    next(err2);
  }
});
invoicesRouter.get("/credit-notes/:id/pdf", validate({ params: IdParam2 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const cn = await loadCreditNoteDetail(id);
    const [company, texts] = await Promise.all([companySetting(), invoiceTexts()]);
    const pdf = await buildCreditNotePdf(cn, company, texts);
    const lang = cn.invoice?.language ?? "EN";
    const fileName = `${lang === "FI" ? "Hyvityslasku" : "CreditNote"}-${cn.numberFormatted}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
    res.send(pdf);
  } catch (err2) {
    next(err2);
  }
});
invoicesRouter.get("/overdue", validate({ query: OverdueQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const today = todayInHelsinki();
    const where = {
      status: { in: ["SENT", "PARTIALLY_PAID"] },
      dueDate: { lt: toDbDate5(today) }
    };
    const [total, rows, agg] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        include: invoiceListInclude,
        // deviation from the "newest first" default: most-overdue first is the actionable order
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize
      }),
      outstandingSum(where)
    ]);
    res.json({
      invoices: rows.map((inv) => serializeInvoice(inv, today)),
      total,
      page: q.page,
      pageSize: q.pageSize,
      sums: {
        outstandingCents: agg
      }
    });
  } catch (err2) {
    next(err2);
  }
});
async function sendAfterSave(id) {
  try {
    return await sendInvoice(id);
  } catch (err2) {
    if (err2 instanceof AppError) return { sendError: { code: err2.code, message: err2.message } };
    throw err2;
  }
}
invoicesRouter.post(
  "/",
  requireAuth("ADMIN", "STAFF"),
  validate({ body: CreateInvoiceSchema }),
  async (req, res, next) => {
    try {
      const body = req.body;
      const id = await createInvoice(body);
      const sent = body.send ? await sendAfterSave(id) : {};
      res.status(201).json({ invoice: serializeInvoiceDetail(await loadInvoiceDetail(id), todayInHelsinki()), ...sent });
    } catch (err2) {
      next(err2);
    }
  }
);
invoicesRouter.get("/:id", validate({ params: IdParam2 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    res.json({ invoice: serializeInvoiceDetail(await loadInvoiceDetail(id), todayInHelsinki()) });
  } catch (err2) {
    next(err2);
  }
});
invoicesRouter.put(
  "/:id",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: IdParam2, body: UpdateInvoiceSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      await updateInvoice(id, body);
      const sent = body.send ? await sendAfterSave(id) : {};
      res.json({ invoice: serializeInvoiceDetail(await loadInvoiceDetail(id), todayInHelsinki()), ...sent });
    } catch (err2) {
      next(err2);
    }
  }
);
invoicesRouter.post(
  "/:id/send",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: IdParam2, body: SendInvoiceSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const { emailQueued } = await sendInvoice(id, body.email);
      res.json({
        invoice: serializeInvoiceDetail(await loadInvoiceDetail(id), todayInHelsinki()),
        emailQueued
      });
    } catch (err2) {
      next(err2);
    }
  }
);
invoicesRouter.post(
  "/:id/payments",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: IdParam2, body: AddPaymentSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      await addInvoicePayment(id, body);
      res.status(201).json({
        invoice: serializeInvoiceDetail(await loadInvoiceDetail(id), todayInHelsinki())
      });
    } catch (err2) {
      next(err2);
    }
  }
);
invoicesRouter.post(
  "/:id/credit-note",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: IdParam2, body: CreditNoteSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const cnId = await createCreditNote(id, body);
      res.status(201).json({
        creditNote: serializeCreditNote(await loadCreditNoteDetail(cnId)),
        invoice: serializeInvoiceDetail(await loadInvoiceDetail(id), todayInHelsinki())
      });
    } catch (err2) {
      next(err2);
    }
  }
);
invoicesRouter.get(
  "/:id/pdf",
  validate({ params: IdParam2, query: PdfQuery }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const q = req.query;
      const invoice = await loadInvoiceDetail(id);
      const [company, texts] = await Promise.all([companySetting(), invoiceTexts()]);
      if (q.format === "thermal") {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.send(invoiceThermalHtml(invoice, company, texts, q.width));
        return;
      }
      const pdf = await buildInvoicePdf(invoice, company, texts);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${invoicePdfFileName(invoice.language, invoice.numberFormatted)}"`
      );
      res.send(pdf);
    } catch (err2) {
      next(err2);
    }
  }
);
invoicesRouter.post(
  "/:id/remind",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: IdParam2, body: RemindSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const { to } = await queueInvoiceReminder(id, body.email);
      res.json({ ok: true, to });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/dashboard/router.ts
init_db();
import { Router as Router18 } from "express";
import { z as z17 } from "zod";
init_audit();

// src/modules/dashboard/service.ts
init_src();
init_db();
init_settings();
init_entries();
init_balances();
function dateRange(from, to) {
  return { gte: /* @__PURE__ */ new Date(`${from}T00:00:00Z`), lte: /* @__PURE__ */ new Date(`${to}T00:00:00Z`) };
}
async function loadEntries(f) {
  const where = {
    status: "ACTIVE",
    entryDate: dateRange(f.from, f.to),
    ...f.modelId ? { modelId: f.modelId } : {},
    ...f.unitId ? { unitId: f.unitId } : {},
    ...f.segment ? { segment: f.segment } : {},
    ...f.receivedById ? { receivedById: f.receivedById } : {}
  };
  const rows = await prisma.entry.findMany({
    where,
    select: {
      id: true,
      entryDate: true,
      modelId: true,
      unitId: true,
      customerId: true,
      customerName: true,
      grossCents: true,
      discountCents: true,
      vatInvoice: true,
      vatCents: true,
      netCents: true,
      paymentStatus: true,
      receivedById: true,
      segment: true,
      unit: { select: { id: true, code: true, category: true } },
      model: { select: { id: true, code: true, nameEn: true, nameFi: true, color: true } },
      receivedBy: { select: { id: true, name: true } }
    }
  });
  return withBalances(rows);
}
async function salariesInPeriod(from, to) {
  const salaries = await prisma.salary.findMany({ orderBy: { validFrom: "asc" } });
  if (salaries.length === 0) return 0;
  let total = 0;
  let m = startOfMonth(from);
  while (m <= to) {
    const byHolder = /* @__PURE__ */ new Map();
    for (const s of salaries) {
      if (s.validFrom.toISOString().slice(0, 10) <= m) byHolder.set(s.holderId, s.monthlyCents);
    }
    for (const cents2 of byHolder.values()) total += cents2;
    m = startOfMonth(addMonths(m, 1));
  }
  return total;
}
async function dashboardSummary(f) {
  const sharedCostsInScope = !f.unitId && !f.segment;
  const [entries, pnlSettings, taxRateBp] = await Promise.all([
    loadEntries(f),
    getSetting(
      "pnl",
      {
        countUnitPurchasesAsCost: false,
        allocateSharedCostsByRevenue: false
      }
    ),
    taxRateOn(f.to)
  ]);
  const sum = (rows, pick) => rows.reduce((acc, e) => acc + pick(e), 0);
  const totalSalesCents = sum(entries, (e) => e.grossCents);
  const totalNetCents = sum(entries, (e) => e.netCents);
  const paid = entries.filter((e) => e.paymentStatus === "PAID");
  const outstanding = entries.filter((e) => e.outstandingCents > 0);
  const receivedCents = sum(entries, (e) => e.receivedCents);
  const outstandingCents = sum(entries, (e) => e.outstandingCents);
  const outstandingCustomers = new Set(
    outstanding.map((e) => e.customerId ?? `n:${(e.customerName ?? "unknown").toLowerCase()}`)
  ).size;
  let expensesOperatingCents = 0;
  let unitPurchaseExpensesCents = 0;
  let expensesByType = [];
  if (sharedCostsInScope) {
    const expenses = await prisma.expense.findMany({
      where: {
        status: "ACTIVE",
        OR: [{ expenseDate: null }, { expenseDate: dateRange(f.from, f.to) }]
      },
      select: { grossCents: true, category: { select: { nameEn: true } } }
    });
    const byCat = /* @__PURE__ */ new Map();
    for (const e of expenses) {
      if (e.grossCents === null) continue;
      if (e.category.nameEn === "Unit purchases") {
        unitPurchaseExpensesCents += e.grossCents;
        continue;
      }
      expensesOperatingCents += e.grossCents;
      byCat.set(e.category.nameEn, (byCat.get(e.category.nameEn) ?? 0) + e.grossCents);
    }
    expensesByType = [...byCat.entries()].map(([category, grossCents]) => ({ category, grossCents })).sort((a, b) => b.grossCents - a.grossCents);
  }
  let unitPurchasesCents = 0;
  if (!f.segment) {
    const units = await prisma.unit.findMany({
      where: {
        active: true,
        purchaseCents: { not: null },
        ...f.unitId ? { id: f.unitId } : {},
        // Excel counts ALL unit purchases regardless of date (no purchase dates in source);
        // dated purchases outside the period are excluded only when the unit has a date.
        OR: [{ purchaseDate: null }, { purchaseDate: dateRange(f.from, f.to) }]
      },
      select: { purchaseCents: true }
    });
    unitPurchasesCents = units.reduce((a, u) => a + (u.purchaseCents ?? 0), 0) + unitPurchaseExpensesCents;
  }
  const salariesCents = sharedCostsInScope ? await salariesInPeriod(f.from, f.to) : 0;
  if (salariesCents > 0 && sharedCostsInScope) {
    expensesByType = [...expensesByType, { category: "Salaries", grossCents: salariesCents }].sort(
      (a, b) => b.grossCents - a.grossCents
    );
  }
  const countUnits = pnlSettings.countUnitPurchasesAsCost;
  const costsCountedCents = expensesOperatingCents + salariesCents + (countUnits ? unitPurchasesCents : 0);
  const netProfitCents = totalNetCents - costsCountedCents;
  const expensesKpiCents = expensesOperatingCents + salariesCents + (countUnits ? unitPurchasesCents : 0);
  const vatCollectedCents = sum(
    entries.filter((e) => e.vatInvoice),
    (e) => e.vatCents
  );
  const nonVatIncomeCents = sum(
    entries.filter((e) => !e.vatInvoice),
    (e) => e.grossCents
  );
  let vatReclaimableCents = 0;
  if (sharedCostsInScope) {
    const agg = await prisma.expense.aggregate({
      where: {
        status: "ACTIVE",
        OR: [{ expenseDate: null }, { expenseDate: dateRange(f.from, f.to) }]
      },
      _sum: { reclaimableVatCents: true }
    });
    vatReclaimableCents = agg._sum.reclaimableVatCents ?? 0;
  }
  const vatPayableCents = vatCollectedCents - vatReclaimableCents;
  const discountWhere = {
    date: dateRange(f.from, f.to),
    ...f.modelId ? { modelId: f.modelId } : {},
    entry: {
      is: {
        status: "ACTIVE",
        ...f.unitId ? { unitId: f.unitId } : {},
        ...f.segment ? { segment: f.segment } : {},
        ...f.receivedById ? { receivedById: f.receivedById } : {}
      }
    }
  };
  const [discountAgg, discountCount] = await Promise.all([
    prisma.discountRecord.aggregate({ where: discountWhere, _sum: { amountCents: true } }),
    prisma.discountRecord.count({ where: discountWhere })
  ]);
  const discountsCents = discountAgg._sum.amountCents ?? 0;
  const rentalEntries = entries.filter((e) => e.model.code === "RENTAL");
  const rentalRevenueCents = sum(rentalEntries, (e) => e.grossCents);
  const orders = entries.filter((e) => e.grossCents >= 0).length;
  const rentalOrders = rentalEntries.filter((e) => e.grossCents >= 0).length;
  const salesOrders = orders - rentalOrders;
  const avgOrderCents = orders > 0 ? Math.round(totalSalesCents / orders) : 0;
  const rentalPaybackPct = unitPurchasesCents > 0 && sharedCostsInScope ? roundHalfAwayFromZero(rentalRevenueCents / unitPurchasesCents * 1e3) / 10 : null;
  const marginPct = profitMarginPct(netProfitCents, totalNetCents);
  const taxEstimateCents = taxEstimate(netProfitCents, taxRateBp);
  const byModel = /* @__PURE__ */ new Map();
  for (const e of entries) {
    const bucket = byModel.get(e.modelId) ?? {
      model: e.model,
      grossCents: 0,
      netCents: 0,
      receivedCents: 0,
      outstandingCents: 0
    };
    bucket.grossCents += e.grossCents;
    bucket.netCents += e.netCents;
    bucket.receivedCents += e.receivedCents;
    bucket.outstandingCents += e.outstandingCents;
    byModel.set(e.modelId, bucket);
  }
  const revenueByModel = [...byModel.values()].map((b) => ({
    model: b.model,
    grossCents: b.grossCents,
    receivedCents: b.receivedCents,
    outstandingCents: b.outstandingCents
  })).sort((a, b) => b.grossCents - a.grossCents);
  const allocate = pnlSettings.allocateSharedCostsByRevenue;
  const totalNetForAlloc = [...byModel.values()].reduce((a, b) => a + Math.max(0, b.netCents), 0);
  const profitByModel = [...byModel.values()].map((b) => {
    const share = allocate && totalNetForAlloc > 0 ? Math.round(Math.max(0, b.netCents) / totalNetForAlloc * costsCountedCents) : 0;
    return { model: b.model, profitCents: b.netCents - share, allocatedCostsCents: share };
  }).sort((a, b) => b.profitCents - a.profitCents);
  const sharedCostsRow = allocate ? null : { label: "Shared costs", amountCents: -costsCountedCents };
  const months = [];
  {
    let m = startOfMonth(f.from);
    const end = startOfMonth(f.to);
    while (m <= end && months.length < 12) {
      months.push(monthKey(m));
      m = startOfMonth(addMonths(m, 1));
    }
    while (months.length < 6) {
      months.unshift(monthKey(startOfMonth(addMonths(`${months[0]}-01`, -1))));
    }
  }
  const monthlyTrend = months.map((key) => {
    const inMonth = entries.filter((e) => monthKey(e.entryDate.toISOString().slice(0, 10)) === key);
    return {
      key,
      label: monthLabel(key),
      receivedCents: sum(inMonth, (e) => e.receivedCents),
      outstandingCents: sum(inMonth, (e) => e.outstandingCents)
    };
  });
  const byReceiver = /* @__PURE__ */ new Map();
  for (const e of paid) {
    const name = e.receivedBy?.name ?? "\u2014";
    byReceiver.set(name, (byReceiver.get(name) ?? 0) + e.grossCents);
  }
  const revenueByReceiver = [...byReceiver.entries()].map(([label, grossCents]) => ({ label, grossCents })).sort((a, b) => b.grossCents - a.grossCents);
  if (unitPurchasesCents > 0) {
    expensesByType = [
      { category: "Unit purchases", grossCents: unitPurchasesCents },
      ...expensesByType
    ].sort((a, b) => b.grossCents - a.grossCents);
  }
  const catMap = /* @__PURE__ */ new Map();
  for (const e of rentalEntries) {
    const cat = e.unit?.category ?? "Unassigned";
    const label = cat === "E_SCOOTER" ? "E-Scooter" : cat === "E_BIKE" ? "E-Bike" : cat === "MOPED" ? "Moped" : cat;
    const bucket = catMap.get(label) ?? { receivedCents: 0, outstandingCents: 0 };
    bucket.receivedCents += e.receivedCents;
    bucket.outstandingCents += e.outstandingCents;
    catMap.set(label, bucket);
  }
  const rentalByCategory = [...catMap.entries()].map(([category, v]) => ({ category, ...v }));
  return {
    filters: { ...f, sharedCostsInScope },
    note: sharedCostsInScope ? "Showing all data: every cost category is included." : "Filtered view: tools, spare parts and other expenses cannot be assigned to a single unit or segment, so they are excluded." + (f.segment ? " Unit purchases are hidden when a segment is selected." : ""),
    kpis: {
      totalSalesCents,
      totalNetCents,
      receivedCents,
      outstandingCents,
      outstandingCustomers,
      expensesCents: expensesKpiCents,
      operatingExpensesCents: expensesOperatingCents,
      salariesCents,
      unitPurchasesCents,
      unitPurchasesCounted: countUnits,
      netProfitCents,
      profitMarginPct: marginPct,
      vatCollectedCents,
      vatReclaimableCents,
      vatPayableCents,
      nonVatIncomeCents,
      discountsCents,
      discountCount,
      orders,
      rentalOrders,
      salesOrders,
      avgOrderCents,
      rentalRevenueCents,
      rentalPaybackPct,
      taxRateBp,
      taxEstimateCents,
      profitAfterTaxCents: netProfitCents - taxEstimateCents
    },
    revenueByModel,
    profitByModel,
    sharedCostsRow,
    monthlyTrend,
    revenueByChannel: revenueByModel.map((r) => ({
      label: r.model.nameEn,
      grossCents: r.grossCents
    })),
    revenueByReceiver,
    expensesByType,
    rentalByCategory
  };
}
async function growthSeries(params) {
  const buckets = {
    weekly: 7 * (params.count + 1),
    monthly: 32 * (params.count + 1),
    yearly: 366 * (params.count + 1)
  };
  const earliest = /* @__PURE__ */ new Date(`${params.endDate}T00:00:00Z`);
  earliest.setUTCDate(earliest.getUTCDate() - buckets[params.granularity]);
  const entries = await prisma.entry.findMany({
    where: {
      status: "ACTIVE",
      entryDate: { gte: earliest, lte: /* @__PURE__ */ new Date(`${params.endDate}T00:00:00Z`) },
      ...params.modelId ? { modelId: params.modelId } : {},
      ...params.unitId ? { unitId: params.unitId } : {},
      ...params.segment ? { segment: params.segment } : {},
      ...params.receivedById ? { receivedById: params.receivedById } : {},
      ...params.metric === "received" ? { paymentStatus: "PAID" } : {}
    },
    select: { entryDate: true, grossCents: true, netCents: true }
  });
  const rows = entries.map((e) => ({
    date: e.entryDate.toISOString().slice(0, 10),
    amountCents: params.metric === "net" ? e.netCents : e.grossCents
  }));
  return buildGrowthSeries(rows, params.granularity, params.count, params.endDate);
}
async function unitPerformance(f) {
  const [units, entries] = await Promise.all([
    prisma.unit.findMany({
      where: { active: true },
      select: {
        id: true,
        code: true,
        brand: true,
        category: true,
        status: true,
        purchaseCents: true
      },
      orderBy: { code: "asc" }
    }),
    prisma.entry.findMany({
      where: {
        status: "ACTIVE",
        unitId: { not: null },
        entryDate: dateRange(f.from, f.to),
        model: { code: "RENTAL" },
        ...f.segment ? { segment: f.segment } : {}
      },
      select: { unitId: true, grossCents: true }
    })
  ]);
  const revByUnit = /* @__PURE__ */ new Map();
  for (const e of entries) {
    const b = revByUnit.get(e.unitId) ?? { revenue: 0, orders: 0 };
    b.revenue += e.grossCents;
    b.orders += 1;
    revByUnit.set(e.unitId, b);
  }
  const rows = units.map((u) => {
    const r = revByUnit.get(u.id) ?? { revenue: 0, orders: 0 };
    const cost = u.purchaseCents ?? 0;
    return {
      unitId: u.id,
      code: u.code,
      brand: u.brand,
      category: u.category,
      status: u.status,
      rentalOrders: r.orders,
      rentalRevenueCents: r.revenue,
      purchaseCents: cost,
      diffCents: r.revenue - cost,
      paybackPct: paybackPct(r.revenue, cost || null)
    };
  });
  const totals = rows.reduce(
    (acc, r) => ({
      rentalOrders: acc.rentalOrders + r.rentalOrders,
      rentalRevenueCents: acc.rentalRevenueCents + r.rentalRevenueCents,
      purchaseCents: acc.purchaseCents + r.purchaseCents
    }),
    { rentalOrders: 0, rentalRevenueCents: 0, purchaseCents: 0 }
  );
  return {
    rows,
    totals: {
      ...totals,
      diffCents: totals.rentalRevenueCents - totals.purchaseCents,
      paybackPct: paybackPct(totals.rentalRevenueCents, totals.purchaseCents || null)
    }
  };
}
async function profitBridge(f) {
  const s = await dashboardSummary(f);
  const rows = [];
  const rental = s.revenueByModel.find((r) => r.model.code === "RENTAL");
  const others = s.revenueByModel.filter((r) => r.model.code !== "RENTAL");
  rows.push({
    label: "Rental revenue (billed)",
    amountCents: rental?.grossCents ?? 0,
    kind: "add"
  });
  rows.push({
    label: "Parts, repair & other sales revenue",
    amountCents: others.reduce((a, r) => a + r.grossCents, 0),
    kind: "add"
  });
  rows.push({ label: "Total revenue", amountCents: s.kpis.totalSalesCents, kind: "total" });
  if (s.kpis.totalSalesCents !== s.kpis.totalNetCents) {
    rows.push({
      label: "Less: VAT included in sales",
      amountCents: -(s.kpis.totalSalesCents - s.kpis.totalNetCents),
      kind: "subtract"
    });
  }
  for (const e of s.expensesByType) {
    if (e.category === "Unit purchases") continue;
    rows.push({ label: `Less: ${e.category}`, amountCents: -e.grossCents, kind: "subtract" });
  }
  if (s.kpis.unitPurchasesCounted && s.kpis.unitPurchasesCents > 0) {
    rows.push({
      label: "Less: unit purchases (included)",
      amountCents: -s.kpis.unitPurchasesCents,
      kind: "subtract"
    });
  } else if (s.kpis.unitPurchasesCents > 0) {
    rows.push({
      label: `Unit purchases (excluded \u2014 investment): ${(s.kpis.unitPurchasesCents / 100).toFixed(2)} \u20AC`,
      amountCents: null,
      kind: "info"
    });
  }
  rows.push({ label: "NET PROFIT", amountCents: s.kpis.netProfitCents, kind: "total" });
  rows.push({
    label: `Profit margin: ${s.kpis.profitMarginPct ?? "\u2013"} % \xB7 Estimated tax (${(s.kpis.taxRateBp / 100).toFixed(0)} %): ${(s.kpis.taxEstimateCents / 100).toFixed(2)} \u20AC \xB7 After tax: ${(s.kpis.profitAfterTaxCents / 100).toFixed(2)} \u20AC`,
    amountCents: null,
    kind: "info"
  });
  return { rows, split: splitFiftyFifty(s.kpis.netProfitCents) };
}

// src/modules/dashboard/export.ts
init_settings();
init_pdf();

// src/services/excel.ts
import ExcelJS from "exceljs";
function createWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "E Motion Works Oy";
  wb.created = /* @__PURE__ */ new Date();
  return wb;
}
function addTableSheet(wb, name, columns, rows) {
  const ws = wb.addWorksheet(name.slice(0, 31));
  ws.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width ?? Math.max(12, c.header.length + 4)
  }));
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } };
  headerRow.alignment = { vertical: "middle" };
  for (const row of rows) {
    const out = {};
    for (const c of columns) {
      let v = row[c.key];
      if (c.money && typeof v === "number") v = v / 100;
      out[c.key] = v ?? "";
    }
    ws.addRow(out);
  }
  columns.forEach((c, idx) => {
    if (c.money) ws.getColumn(idx + 1).numFmt = "#,##0.00";
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return ws;
}
async function workbookBuffer(wb) {
  const data = await wb.xlsx.writeBuffer();
  return Buffer.from(data);
}
function sendXlsx(res, fileName) {
  return (buf) => {
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.send(buf);
  };
}

// src/modules/dashboard/export.ts
async function companyName() {
  const company = await getSetting("company", {});
  return company.name ?? "E Motion Works Oy";
}
async function dashboardPdf(f) {
  const [name, s, units, growth] = await Promise.all([
    companyName(),
    dashboardSummary(f),
    unitPerformance({ from: f.from, to: f.to, segment: f.segment }),
    growthSeries({ granularity: "weekly", count: 4, endDate: f.to, modelId: f.modelId, metric: "gross" })
  ]);
  const k = s.kpis;
  const kpiCell = (label, value, sub) => ({
    stack: [
      { text: label, fontSize: 8, color: "#666" },
      { text: value, fontSize: 13, bold: true, margin: [0, 2, 0, 0] },
      ...sub ? [{ text: sub, fontSize: 7.5, color: "#888" }] : []
    ],
    margin: [6, 6, 6, 6]
  });
  const doc = {
    content: [
      ...pdfHeader(name, "Dashboard", `Period ${f.from} \u2014 ${f.to} \xB7 ${s.note}`),
      {
        table: {
          widths: ["*", "*", "*"],
          body: [
            [
              kpiCell("Total sales (incl. VAT)", pdfMoney(k.totalSalesCents)),
              kpiCell("Expenses", pdfMoney(k.expensesCents), "all categories"),
              kpiCell("Net profit", pdfMoney(k.netProfitCents), k.profitMarginPct !== null ? `margin ${k.profitMarginPct} %` : void 0)
            ],
            [
              kpiCell("VAT payable", pdfMoney(k.vatPayableCents), "collected \u2212 reclaimable"),
              kpiCell("Discounts given", pdfMoney(k.discountsCents), `${k.discountCount} promotions`),
              kpiCell("Unpaid", pdfMoney(k.outstandingCents), `${k.outstandingCustomers} customers`)
            ],
            [
              kpiCell("Received", pdfMoney(k.receivedCents)),
              kpiCell("Orders", String(k.orders), `avg ${pdfMoney(k.avgOrderCents)} / order`),
              kpiCell("Rental payback on units", k.rentalPaybackPct !== null ? `${k.rentalPaybackPct} %` : "\u2013")
            ]
          ]
        },
        layout: {
          hLineColor: () => "#e5e5e5",
          vLineColor: () => "#e5e5e5"
        },
        margin: [0, 0, 0, 14]
      },
      { text: "Revenue by model", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        svg: hBarChartSvg(
          s.revenueByModel.map((r) => ({ label: r.model.nameEn, value: r.grossCents, display: pdfMoney(r.grossCents) }))
        ),
        margin: [0, 0, 0, 4]
      },
      { text: "Longest bar = where to invest more", fontSize: 7.5, color: "#888", margin: [0, 0, 0, 10] },
      { text: "Profit and loss by model", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        svg: hBarChartSvg(
          [
            ...s.profitByModel.map((r) => ({
              label: r.model.nameEn,
              value: r.profitCents,
              display: pdfMoney(r.profitCents),
              color: r.profitCents < 0 ? PDF_COLORS.red : PDF_COLORS.green
            })),
            ...s.sharedCostsRow ? [{ label: s.sharedCostsRow.label, value: s.sharedCostsRow.amountCents, display: pdfMoney(s.sharedCostsRow.amountCents), color: PDF_COLORS.red }] : []
          ]
        ),
        margin: [0, 0, 0, 4]
      },
      { text: "Green = profit, red = loss", fontSize: 7.5, color: "#888", margin: [0, 0, 0, 10] },
      { text: "Growth \u2014 last 4 weeks (gross revenue)", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        svg: vBarChartSvg(
          growth.map((p) => ({
            label: p.label,
            value: p.valueCents,
            display: pdfMoney(p.valueCents),
            subLabel: p.pctChange === null ? "" : `${p.pctChange > 0 ? "+" : ""}${p.pctChange} %`
          }))
        ),
        margin: [0, 0, 0, 10]
      },
      { text: "Expenses by type", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        svg: hBarChartSvg(
          s.expensesByType.slice(0, 10).map((r) => ({
            label: r.category,
            value: r.grossCents,
            display: pdfMoney(r.grossCents),
            color: r.category === "Unit purchases" ? PDF_COLORS.grey : PDF_COLORS.teal
          }))
        ),
        margin: [0, 0, 0, 10]
      },
      { text: "Unit performance \u2014 rental revenue vs. purchase cost", bold: true, fontSize: 10, margin: [0, 6, 0, 4] },
      {
        table: {
          headerRows: 1,
          widths: ["*", "auto", "auto", "auto", "auto", "auto", "auto"],
          body: [
            ["Unit", "Category", "Status", "Orders", "Rental revenue", "Cost", "Payback"].map((h) => ({
              text: h,
              bold: true,
              fontSize: 8,
              color: "#fff",
              fillColor: PDF_COLORS.navy
            })),
            ...units.rows.map((r) => [
              { text: r.code, fontSize: 8 },
              { text: r.category.replace("E_", "E-").replace("SCOOTER", "Scooter").replace("BIKE", "Bike"), fontSize: 8 },
              { text: r.status, fontSize: 8 },
              { text: String(r.rentalOrders), fontSize: 8, alignment: "right" },
              { text: pdfMoney(r.rentalRevenueCents), fontSize: 8, alignment: "right" },
              { text: pdfMoney(r.purchaseCents), fontSize: 8, alignment: "right" },
              {
                text: r.paybackPct === null ? "\u2013" : r.paybackPct >= 100 ? "Paid back" : `${r.paybackPct} %`,
                fontSize: 8,
                alignment: "right",
                color: r.paybackPct !== null && r.paybackPct >= 100 ? PDF_COLORS.green : void 0
              }
            ]),
            [
              { text: "TOTAL", bold: true, fontSize: 8 },
              { text: "", fontSize: 8 },
              { text: "", fontSize: 8 },
              { text: String(units.totals.rentalOrders), bold: true, fontSize: 8, alignment: "right" },
              { text: pdfMoney(units.totals.rentalRevenueCents), bold: true, fontSize: 8, alignment: "right" },
              { text: pdfMoney(units.totals.purchaseCents), bold: true, fontSize: 8, alignment: "right" },
              { text: units.totals.paybackPct === null ? "\u2013" : `${units.totals.paybackPct} %`, bold: true, fontSize: 8, alignment: "right" }
            ]
          ]
        },
        layout: { hLineColor: () => "#e5e5e5", vLineColor: () => "#fff" }
      },
      {
        text: `Generated ${(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 16)} UTC \u2014 E Motion Works business system`,
        fontSize: 7,
        color: "#999",
        margin: [0, 14, 0, 0]
      }
    ]
  };
  return buildPdf(doc);
}
async function dashboardXlsx(f) {
  const [s, units, growth] = await Promise.all([
    dashboardSummary(f),
    unitPerformance({ from: f.from, to: f.to, segment: f.segment }),
    growthSeries({ granularity: "weekly", count: 12, endDate: f.to, modelId: f.modelId, metric: "gross" })
  ]);
  const wb = createWorkbook();
  const k = s.kpis;
  addTableSheet(
    wb,
    "KPIs",
    [
      { header: "KPI", key: "label", width: 36 },
      { header: "Value (\u20AC / n / %)", key: "value", width: 18 }
    ],
    [
      { label: "Period", value: `${f.from} \u2014 ${f.to}` },
      { label: "Total sales (incl. VAT) \u20AC", value: k.totalSalesCents / 100 },
      { label: "Revenue net of VAT \u20AC", value: k.totalNetCents / 100 },
      { label: "Received \u20AC", value: k.receivedCents / 100 },
      { label: "Outstanding \u20AC", value: k.outstandingCents / 100 },
      { label: "Outstanding customers", value: k.outstandingCustomers },
      { label: "Expenses \u20AC", value: k.expensesCents / 100 },
      { label: "of which salaries \u20AC", value: k.salariesCents / 100 },
      { label: "Unit purchases \u20AC (capital)", value: k.unitPurchasesCents / 100 },
      { label: "Net profit \u20AC", value: k.netProfitCents / 100 },
      { label: "Profit margin %", value: k.profitMarginPct ?? "" },
      { label: "VAT collected \u20AC", value: k.vatCollectedCents / 100 },
      { label: "VAT reclaimable \u20AC", value: k.vatReclaimableCents / 100 },
      { label: "VAT payable \u20AC", value: k.vatPayableCents / 100 },
      { label: "Non-VAT income \u20AC", value: k.nonVatIncomeCents / 100 },
      { label: "Discounts given \u20AC", value: k.discountsCents / 100 },
      { label: "Promotions", value: k.discountCount },
      { label: "Orders", value: k.orders },
      { label: "Avg revenue / order \u20AC", value: k.avgOrderCents / 100 },
      { label: "Rental payback on units %", value: k.rentalPaybackPct ?? "" },
      { label: "Estimated tax \u20AC", value: k.taxEstimateCents / 100 },
      { label: "Profit after tax \u20AC", value: k.profitAfterTaxCents / 100 },
      { label: "Note", value: s.note }
    ]
  );
  addTableSheet(
    wb,
    "Revenue by model",
    [
      { header: "Model", key: "model", width: 24 },
      { header: "Revenue \u20AC", key: "gross", money: true },
      { header: "Received \u20AC", key: "received", money: true },
      { header: "Outstanding \u20AC", key: "outstanding", money: true }
    ],
    s.revenueByModel.map((r) => ({
      model: r.model.nameEn,
      gross: r.grossCents,
      received: r.receivedCents,
      outstanding: r.outstandingCents
    }))
  );
  addTableSheet(
    wb,
    "P&L by model",
    [
      { header: "Model", key: "model", width: 24 },
      { header: "Profit \u20AC", key: "profit", money: true }
    ],
    [
      ...s.profitByModel.map((r) => ({ model: r.model.nameEn, profit: r.profitCents })),
      ...s.sharedCostsRow ? [{ model: s.sharedCostsRow.label, profit: s.sharedCostsRow.amountCents }] : []
    ]
  );
  addTableSheet(
    wb,
    "Monthly trend",
    [
      { header: "Month", key: "label", width: 14 },
      { header: "Received \u20AC", key: "received", money: true },
      { header: "Outstanding \u20AC", key: "outstanding", money: true }
    ],
    s.monthlyTrend.map((m) => ({ label: m.label, received: m.receivedCents, outstanding: m.outstandingCents }))
  );
  addTableSheet(
    wb,
    "Growth weekly",
    [
      { header: "Week", key: "label", width: 12 },
      { header: "Revenue \u20AC", key: "value", money: true },
      { header: "Change %", key: "pct", width: 10 }
    ],
    growth.map((p) => ({ label: `${p.key}`, value: p.valueCents, pct: p.pctChange ?? "" }))
  );
  addTableSheet(
    wb,
    "Expenses by type",
    [
      { header: "Type", key: "category", width: 26 },
      { header: "Amount \u20AC", key: "gross", money: true }
    ],
    s.expensesByType.map((e) => ({ category: e.category, gross: e.grossCents }))
  );
  addTableSheet(
    wb,
    "Unit performance",
    [
      { header: "Unit", key: "code", width: 16 },
      { header: "Category", key: "category", width: 12 },
      { header: "Status", key: "status", width: 14 },
      { header: "Rental orders", key: "orders", width: 12 },
      { header: "Rental revenue \u20AC", key: "revenue", money: true },
      { header: "Cost \u20AC", key: "cost", money: true },
      { header: "Revenue \u2212 cost \u20AC", key: "diff", money: true },
      { header: "Payback %", key: "payback", width: 10 }
    ],
    units.rows.map((r) => ({
      code: r.code,
      category: r.category,
      status: r.status,
      orders: r.rentalOrders,
      revenue: r.rentalRevenueCents,
      cost: r.purchaseCents,
      diff: r.diffCents,
      payback: r.paybackPct ?? ""
    }))
  );
  return workbookBuffer(wb);
}

// src/modules/dashboard/router.ts
var dashboardRouter = Router18();
var isoDate11 = z17.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
var FiltersSchema = z17.object({
  from: isoDate11,
  to: isoDate11,
  modelId: z17.coerce.number().int().optional(),
  unitId: z17.coerce.number().int().optional(),
  segment: z17.enum(["INDIVIDUAL", "BUSINESS"]).optional(),
  receivedById: z17.coerce.number().int().optional()
});
function redactSummaryForStaff(s) {
  const salaries = s.expensesByType.find((e) => e.category === "Salaries");
  const rest = s.expensesByType.filter((e) => e.category !== "Salaries");
  if (salaries) {
    const other = rest.find((e) => e.category === "Other");
    if (other) other.grossCents += salaries.grossCents;
    else rest.push({ category: "Other", grossCents: salaries.grossCents });
  }
  return { ...s, kpis: { ...s.kpis, salariesCents: null }, expensesByType: rest };
}
dashboardRouter.get("/summary", requireAuth(), validate({ query: FiltersSchema }), async (req, res, next) => {
  try {
    const summary = await dashboardSummary(req.query);
    res.json(req.user?.role === "STAFF" ? redactSummaryForStaff(summary) : summary);
  } catch (err2) {
    next(err2);
  }
});
var GrowthSchema = z17.object({
  granularity: z17.enum(["weekly", "monthly", "yearly"]).default("weekly"),
  count: z17.coerce.number().int().min(2).max(24).default(4),
  endDate: isoDate11.optional(),
  modelId: z17.coerce.number().int().optional(),
  unitId: z17.coerce.number().int().optional(),
  segment: z17.enum(["INDIVIDUAL", "BUSINESS"]).optional(),
  receivedById: z17.coerce.number().int().optional(),
  metric: z17.enum(["gross", "net", "received"]).default("gross")
});
dashboardRouter.get("/growth", requireAuth(), validate({ query: GrowthSchema }), async (req, res, next) => {
  try {
    const q = req.query;
    const { todayInHelsinki: todayInHelsinki2 } = await Promise.resolve().then(() => (init_src(), src_exports));
    const points = await growthSeries({
      granularity: q.granularity,
      count: q.count,
      endDate: q.endDate ?? todayInHelsinki2(),
      modelId: q.modelId,
      unitId: q.unitId,
      segment: q.segment,
      receivedById: q.receivedById,
      metric: q.metric
    });
    res.json({ points });
  } catch (err2) {
    next(err2);
  }
});
dashboardRouter.get(
  "/compare-models",
  requireAuth(),
  validate({ query: GrowthSchema.omit({ modelId: true }) }),
  async (req, res, next) => {
    try {
      const q = req.query;
      const { todayInHelsinki: todayInHelsinki2 } = await Promise.resolve().then(() => (init_src(), src_exports));
      const endDate = q.endDate ?? todayInHelsinki2();
      const models = await prisma.businessModel.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
      const series = await Promise.all(
        models.map(async (model) => ({
          model: { id: model.id, code: model.code, nameEn: model.nameEn, nameFi: model.nameFi, color: model.color },
          points: await growthSeries({
            granularity: q.granularity,
            count: q.count,
            endDate,
            modelId: model.id,
            metric: q.metric,
            segment: q.segment,
            receivedById: q.receivedById
          })
        }))
      );
      res.json({ series: series.filter((s) => s.points.some((p) => p.valueCents !== 0)) });
    } catch (err2) {
      next(err2);
    }
  }
);
dashboardRouter.get(
  "/unit-performance",
  requireAuth(),
  validate({ query: z17.object({ from: isoDate11, to: isoDate11, segment: z17.enum(["INDIVIDUAL", "BUSINESS"]).optional() }) }),
  async (req, res, next) => {
    try {
      res.json(
        await unitPerformance(req.query)
      );
    } catch (err2) {
      next(err2);
    }
  }
);
dashboardRouter.get("/profit-bridge", requireAuth(), validate({ query: FiltersSchema }), async (req, res, next) => {
  try {
    const bridge = await profitBridge(req.query);
    if (req.user?.role === "STAFF") {
      res.json({
        rows: bridge.rows.map((r) => r.label === "Less: Salaries" ? { ...r, label: "Less: Other" } : r)
      });
      return;
    }
    res.json(bridge);
  } catch (err2) {
    next(err2);
  }
});
dashboardRouter.get(
  "/export",
  // the export itemises salaries — partner data, not for STAFF
  requireAuth("ADMIN", "ACCOUNTANT"),
  validate({ query: FiltersSchema.extend({ format: z17.enum(["pdf", "xlsx"]).default("pdf") }) }),
  async (req, res, next) => {
    try {
      const q = req.query;
      await audit("EXPORT", "dashboard", `${q.from}..${q.to}`, void 0, { format: q.format });
      if (q.format === "xlsx") {
        const buf = await dashboardXlsx(q);
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="dashboard-${q.from}-${q.to}.xlsx"`);
        res.send(buf);
      } else {
        const buf = await dashboardPdf(q);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="dashboard-${q.from}-${q.to}.pdf"`);
        res.send(buf);
      }
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/vat/router.ts
init_src();
import { Router as Router19 } from "express";
import { z as z18 } from "zod";
init_audit();

// src/modules/vat/service.ts
init_src();
init_db();
init_settings();
var toDbDate6 = (iso3) => /* @__PURE__ */ new Date(`${iso3}T00:00:00Z`);
var toIsoDate4 = (d) => d.toISOString().slice(0, 10);
var yesNo = (b) => b ? "Yes" : "No";
var vatEntryInclude = {
  model: { select: { id: true, code: true, nameEn: true, nameFi: true, sortOrder: true } },
  unit: { select: { id: true, code: true, brand: true } },
  customer: { select: { id: true, name: true, type: true } },
  receivedBy: { select: { id: true, name: true } }
};
var vatExpenseInclude = {
  category: { select: { id: true, nameEn: true, nameFi: true } },
  paidBy: { select: { id: true, name: true } }
};
function serializeIncomeLine(e) {
  return {
    id: e.id,
    entryDate: toIsoDate4(e.entryDate),
    model: { id: e.model.id, code: e.model.code, nameEn: e.model.nameEn, nameFi: e.model.nameFi },
    unit: e.unit ? { id: e.unit.id, code: e.unit.code, brand: e.unit.brand } : null,
    customer: e.customer ? { id: e.customer.id, name: e.customer.name, type: e.customer.type } : null,
    customerName: e.customerName,
    description: e.description,
    grossCents: e.grossCents,
    discountCents: e.discountCents,
    vatInvoice: e.vatInvoice,
    vatRateBp: e.vatRateBp,
    vatCents: e.vatCents,
    netCents: e.netCents,
    nonVatCents: e.vatInvoice ? 0 : e.grossCents,
    paymentStatus: e.paymentStatus,
    receivedBy: e.receivedBy ? { id: e.receivedBy.id, name: e.receivedBy.name } : null,
    source: e.source,
    needsReview: e.needsReview
  };
}
function serializePurchaseLine(x) {
  return {
    id: x.id,
    // The period query filters on expenseDate, so it is always set here.
    expenseDate: x.expenseDate ? toIsoDate4(x.expenseDate) : "",
    category: { id: x.category.id, nameEn: x.category.nameEn, nameFi: x.category.nameFi },
    description: x.description,
    vendor: x.vendor,
    qtyText: x.qtyText,
    grossCents: x.grossCents,
    vatRateBp: x.vatRateBp,
    hasValidReceipt: x.hasValidReceipt,
    businessUsePct: x.businessUsePct,
    reclaimableVatCents: x.reclaimableVatCents,
    paidBy: x.paidBy ? { id: x.paidBy.id, name: x.paidBy.name } : null,
    needsReview: x.needsReview
  };
}
async function buildVatReport(from, to) {
  const [entries, expenses, undated, vatDefaults] = await Promise.all([
    prisma.entry.findMany({
      where: { status: "ACTIVE", entryDate: { gte: toDbDate6(from), lte: toDbDate6(to) } },
      include: vatEntryInclude,
      orderBy: [{ entryDate: "asc" }, { id: "asc" }]
    }),
    prisma.expense.findMany({
      // a gte/lte range never matches NULL dates, so undated expenses stay out of the period
      where: { status: "ACTIVE", expenseDate: { gte: toDbDate6(from), lte: toDbDate6(to) } },
      include: vatExpenseInclude,
      orderBy: [{ expenseDate: "asc" }, { id: "asc" }]
    }),
    prisma.expense.aggregate({
      where: { status: "ACTIVE", expenseDate: null },
      _count: { _all: true },
      _sum: { grossCents: true, reclaimableVatCents: true }
    }),
    getSetting("vatDefaults", {
      byHolder: {}
    })
  ]);
  let collectedCents = 0;
  let nonVatIncomeCents = 0;
  for (const e of entries) {
    if (e.vatInvoice) collectedCents += e.vatCents;
    else nonVatIncomeCents += e.grossCents;
  }
  let reclaimableCents = 0;
  for (const x of expenses) reclaimableCents += x.reclaimableVatCents;
  const payableCents = vatPayable(collectedCents, reclaimableCents);
  const byModelMap = /* @__PURE__ */ new Map();
  for (const e of entries) {
    let row = byModelMap.get(e.modelId);
    if (!row) {
      row = {
        model: { id: e.model.id, code: e.model.code, nameEn: e.model.nameEn, nameFi: e.model.nameFi },
        sortOrder: e.model.sortOrder,
        withVatGrossCents: 0,
        vatCents: 0,
        noVatCents: 0
      };
      byModelMap.set(e.modelId, row);
    }
    if (e.vatInvoice) {
      row.withVatGrossCents += e.grossCents;
      row.vatCents += e.vatCents;
    } else {
      row.noVatCents += e.grossCents;
    }
  }
  const byModel = [...byModelMap.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.model.id - b.model.id).map((r) => ({
    model: r.model,
    withVatGrossCents: r.withVatGrossCents,
    vatCents: r.vatCents,
    noVatCents: r.noVatCents
  }));
  const undatedCount = undated._count._all;
  return {
    cards: { collectedCents, reclaimableCents, payableCents, nonVatIncomeCents },
    byModel,
    incomeLines: entries.map(serializeIncomeLine),
    purchaseLines: expenses.map(serializePurchaseLine),
    note: vatDefaults.warningText ?? null,
    undatedNote: undatedCount > 0 ? {
      count: undatedCount,
      grossCents: undated._sum.grossCents ?? 0,
      reclaimableVatCents: undated._sum.reclaimableVatCents ?? 0
    } : null
  };
}
function byModelTotals(report) {
  let withVatGrossCents = 0;
  let vatCents = 0;
  let noVatCents = 0;
  for (const r of report.byModel) {
    withVatGrossCents += r.withVatGrossCents;
    vatCents += r.vatCents;
    noVatCents += r.noVatCents;
  }
  return { withVatGrossCents, vatCents, noVatCents };
}
async function vatReportXlsx(report, from, to) {
  const wb = createWorkbook();
  addTableSheet(
    wb,
    "Income lines",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Model", key: "model", width: 18 },
      { header: "Unit", key: "unit", width: 14 },
      { header: "Customer", key: "customer", width: 24 },
      { header: "Description", key: "description", width: 32 },
      { header: "VAT invoice", key: "vatInvoice", width: 11 },
      { header: "VAT %", key: "vatPct", width: 8 },
      { header: "Gross \u20AC", key: "gross", money: true },
      { header: "VAT \u20AC", key: "vat", money: true },
      { header: "Net \u20AC", key: "net", money: true },
      { header: "Non-VAT \u20AC", key: "nonVat", money: true },
      { header: "Payment status", key: "paymentStatus", width: 14 },
      { header: "Received by", key: "receivedBy", width: 14 },
      { header: "Source", key: "source", width: 10 }
    ],
    report.incomeLines.map((l) => ({
      date: l.entryDate,
      model: l.model.nameEn,
      unit: l.unit?.code ?? "",
      customer: l.customer?.name ?? l.customerName ?? "",
      description: l.description ?? "",
      vatInvoice: yesNo(l.vatInvoice),
      vatPct: l.vatInvoice ? bpToPct(l.vatRateBp) : "",
      gross: l.grossCents,
      vat: l.vatCents,
      net: l.netCents,
      nonVat: l.nonVatCents,
      paymentStatus: l.paymentStatus,
      receivedBy: l.receivedBy?.name ?? "",
      source: l.source
    }))
  );
  addTableSheet(
    wb,
    "Purchase lines",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Category", key: "category", width: 20 },
      { header: "Description", key: "description", width: 32 },
      { header: "Vendor", key: "vendor", width: 20 },
      { header: "Gross \u20AC", key: "gross", money: true },
      { header: "VAT %", key: "vatPct", width: 8 },
      { header: "Valid receipt", key: "receipt", width: 12 },
      { header: "Business use %", key: "businessUse", width: 13 },
      { header: "Reclaimable VAT \u20AC", key: "reclaimable", money: true, width: 16 },
      { header: "Paid by", key: "paidBy", width: 14 },
      { header: "Needs review", key: "needsReview", width: 12 }
    ],
    report.purchaseLines.map((l) => ({
      date: l.expenseDate,
      category: l.category.nameEn,
      description: l.description,
      vendor: l.vendor ?? "",
      gross: l.grossCents ?? "",
      vatPct: bpToPct(l.vatRateBp),
      receipt: yesNo(l.hasValidReceipt),
      businessUse: l.businessUsePct,
      reclaimable: l.reclaimableVatCents,
      paidBy: l.paidBy?.name ?? "",
      needsReview: yesNo(l.needsReview)
    }))
  );
  const totals = byModelTotals(report);
  addTableSheet(
    wb,
    "By model",
    [
      { header: "Model", key: "model", width: 24 },
      { header: "With-VAT gross \u20AC", key: "withVat", money: true, width: 16 },
      { header: "VAT \u20AC", key: "vat", money: true },
      { header: "Non-VAT income \u20AC", key: "noVat", money: true, width: 16 }
    ],
    [
      ...report.byModel.map((r) => ({
        model: r.model.nameEn,
        withVat: r.withVatGrossCents,
        vat: r.vatCents,
        noVat: r.noVatCents
      })),
      { model: "TOTAL", withVat: totals.withVatGrossCents, vat: totals.vatCents, noVat: totals.noVatCents }
    ]
  );
  const c = report.cards;
  const withVatCount = report.incomeLines.filter((l) => l.vatInvoice).length;
  addTableSheet(
    wb,
    "Summary",
    [
      { header: "Item", key: "label", width: 44 },
      { header: "Value (\u20AC / n)", key: "value", width: 20 }
    ],
    [
      { label: "Period", value: `${from} \u2014 ${to}` },
      { label: "VAT collected \u20AC", value: c.collectedCents / 100 },
      { label: "VAT reclaimable \u20AC", value: c.reclaimableCents / 100 },
      { label: "VAT payable \u20AC (negative = refund due)", value: c.payableCents / 100 },
      { label: "Non-VAT income \u20AC", value: c.nonVatIncomeCents / 100 },
      { label: "Income lines", value: report.incomeLines.length },
      { label: "\u2014 with VAT invoice", value: withVatCount },
      { label: "\u2014 non-VAT income", value: report.incomeLines.length - withVatCount },
      { label: "Purchase lines", value: report.purchaseLines.length },
      {
        label: "Undated expenses (excluded from every period)",
        value: report.undatedNote?.count ?? 0
      },
      ...report.undatedNote ? [
        { label: "\u2014 undated gross \u20AC", value: report.undatedNote.grossCents / 100 },
        {
          label: "\u2014 undated reclaimable VAT \u20AC",
          value: report.undatedNote.reclaimableVatCents / 100
        }
      ] : [],
      ...report.note ? [{ label: "Note", value: report.note }] : []
    ]
  );
  return workbookBuffer(wb);
}

// src/modules/vat/pdf.ts
init_settings();
init_pdf();
async function companyName2() {
  const company = await getSetting("company", {});
  return company.name ?? "E Motion Works Oy";
}
async function vatReportPdf(report, from, to) {
  const name = await companyName2();
  const c = report.cards;
  const withVatCount = report.incomeLines.filter((l) => l.vatInvoice).length;
  const nonVatCount = report.incomeLines.length - withVatCount;
  const totals = byModelTotals(report);
  const card = (label, value, sub, valueColor) => ({
    stack: [
      { text: label, fontSize: 8, color: "#666" },
      { text: value, fontSize: 13, bold: true, margin: [0, 2, 0, 0], color: valueColor ?? "#111" },
      ...sub ? [{ text: sub, fontSize: 7.5, color: "#888" }] : []
    ],
    margin: [6, 6, 6, 6]
  });
  const th5 = (text2) => ({
    text: text2,
    bold: true,
    fontSize: 8,
    color: "#fff",
    fillColor: PDF_COLORS.navy
  });
  const td5 = (text2, opts) => ({
    text: text2,
    fontSize: 8,
    bold: opts?.bold ?? false,
    alignment: opts?.right ? "right" : "left"
  });
  const modelBody = [
    ["Model", "With-VAT gross", "VAT", "Non-VAT income"].map(th5),
    ...report.byModel.map((r) => [
      td5(r.model.nameEn),
      td5(pdfMoney(r.withVatGrossCents), { right: true }),
      td5(pdfMoney(r.vatCents), { right: true }),
      td5(pdfMoney(r.noVatCents), { right: true })
    ]),
    ...report.byModel.length === 0 ? [[{ ...td5("No income lines in this period"), colSpan: 4, color: "#888" }, {}, {}, {}]] : [],
    [
      td5("TOTAL", { bold: true }),
      td5(pdfMoney(totals.withVatGrossCents), { bold: true, right: true }),
      td5(pdfMoney(totals.vatCents), { bold: true, right: true }),
      td5(pdfMoney(totals.noVatCents), { bold: true, right: true })
    ]
  ];
  const doc = {
    content: [
      ...pdfHeader(name, "VAT report", `Period ${from} \u2014 ${to}`),
      {
        table: {
          widths: ["*", "*", "*", "*"],
          body: [
            [
              card("VAT collected", pdfMoney(c.collectedCents), `${withVatCount} income lines with VAT invoice`),
              card("VAT reclaimable", pdfMoney(c.reclaimableCents), `${report.purchaseLines.length} purchase lines`),
              card(
                "VAT payable",
                pdfMoney(c.payableCents),
                c.payableCents < 0 ? "collected \u2212 reclaimable (refund due)" : "collected \u2212 reclaimable",
                c.payableCents < 0 ? PDF_COLORS.green : PDF_COLORS.navy
              ),
              card("Non-VAT income", pdfMoney(c.nonVatIncomeCents), `${nonVatCount} lines without VAT invoice`)
            ]
          ]
        },
        layout: { hLineColor: () => "#e5e5e5", vLineColor: () => "#e5e5e5" },
        margin: [0, 0, 0, 14]
      },
      { text: "By business model", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        table: { headerRows: 1, widths: ["*", "auto", "auto", "auto"], body: modelBody },
        layout: { hLineColor: () => "#e5e5e5", vLineColor: () => "#fff" },
        margin: [0, 0, 0, 12]
      },
      { text: "Lines composing the numbers", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        ul: [
          `Income lines: ${report.incomeLines.length} (${withVatCount} with VAT invoice, ${nonVatCount} non-VAT)`,
          `Purchase lines: ${report.purchaseLines.length}`,
          ...report.undatedNote ? [
            `Undated expenses excluded from every period: ${report.undatedNote.count} (gross ${pdfMoney(report.undatedNote.grossCents)}, reclaimable VAT ${pdfMoney(report.undatedNote.reclaimableVatCents)})`
          ] : []
        ],
        fontSize: 9,
        margin: [0, 0, 0, 10]
      },
      {
        text: "The full income and purchase line lists are in the Excel export of this report.",
        fontSize: 8,
        color: "#888",
        margin: [0, 0, 0, 6]
      },
      ...report.note ? [{ text: report.note, fontSize: 8.5, italics: true, color: "#555", margin: [0, 4, 0, 0] }] : [],
      {
        text: `Generated ${(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 16)} UTC \u2014 E Motion Works business system`,
        fontSize: 7,
        color: "#999",
        margin: [0, 14, 0, 0]
      }
    ]
  };
  return buildPdf(doc);
}

// src/modules/vat/router.ts
var vatRouter = Router19();
vatRouter.use(requireAuth());
var isoDate12 = z18.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine((v) => parseFlexibleDate(v) === v, "Not a real calendar date");
var rangeCheck = {
  check: (q) => q.from <= q.to,
  opts: { message: '"from" must not be after "to"', path: ["from"] }
};
var ReportQuerySchema = z18.object({ from: isoDate12, to: isoDate12 }).refine(rangeCheck.check, rangeCheck.opts);
var ExportQuerySchema = z18.object({ from: isoDate12, to: isoDate12, format: z18.enum(["pdf", "xlsx"]).default("xlsx") }).refine(rangeCheck.check, rangeCheck.opts);
vatRouter.get("/report", validate({ query: ReportQuerySchema }), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    res.json(await buildVatReport(from, to));
  } catch (err2) {
    next(err2);
  }
});
vatRouter.get("/export", validate({ query: ExportQuerySchema }), async (req, res, next) => {
  try {
    const q = req.query;
    const report = await buildVatReport(q.from, q.to);
    await audit("EXPORT", "vat", `${q.from}..${q.to}`, void 0, {
      format: q.format,
      collectedCents: report.cards.collectedCents,
      reclaimableCents: report.cards.reclaimableCents,
      payableCents: report.cards.payableCents,
      nonVatIncomeCents: report.cards.nonVatIncomeCents,
      incomeLines: report.incomeLines.length,
      purchaseLines: report.purchaseLines.length,
      undatedExpenses: report.undatedNote?.count ?? 0
    });
    if (q.format === "pdf") {
      const buf = await vatReportPdf(report, q.from, q.to);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="vat-report-${q.from}-${q.to}.pdf"`);
      res.send(buf);
    } else {
      const buf = await vatReportXlsx(report, q.from, q.to);
      sendXlsx(res, `vat-report-${q.from}-${q.to}.xlsx`)(buf);
    }
  } catch (err2) {
    next(err2);
  }
});

// src/modules/partners/router.ts
init_src();
import { Router as Router20 } from "express";
import { z as z19 } from "zod";

// src/modules/partners/service.ts
init_src();
init_db();
init_entries();
init_settings();
var INVESTMENT_CATEGORIES2 = [
  "UNITS",
  "SPARE_PARTS",
  "TOOLS",
  "EXPENSES",
  "CASH_INJECTED"
];
var UNIT_PURCHASES_CATEGORY = "Unit purchases";
function emptyBreakdown() {
  return { UNITS: 0, SPARE_PARTS: 0, TOOLS: 0, EXPENSES: 0, CASH_INJECTED: 0 };
}
function dateRange2(from, to) {
  return { gte: /* @__PURE__ */ new Date(`${from}T00:00:00Z`), lte: /* @__PURE__ */ new Date(`${to}T00:00:00Z`) };
}
function monthStartsIn(from, to) {
  const months = [];
  let m = startOfMonth(from);
  while (m <= to) {
    months.push(m);
    m = startOfMonth(addMonths(m, 1));
  }
  return months;
}
function applicableMonthlyCents(steps, on) {
  if (!steps) return 0;
  let monthly = 0;
  for (const step of steps) {
    if (step.validFrom <= on) monthly = step.monthlyCents;
    else break;
  }
  return monthly;
}
async function buildPartnerSummary(from, to) {
  const periodRange2 = dateRange2(from, to);
  const [
    holders,
    pnlSettings,
    taxRateBp,
    investedGroups,
    jointAgg,
    collectedGroups,
    paymentSumsAllTime,
    handoverOutSums,
    handoverInSums,
    salaryRows,
    revenueAgg,
    saleMovements,
    expenseAgg,
    unitPurchaseAgg,
    personalSpendGroups
  ] = await Promise.all([
    prisma.moneyHolder.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    getSetting(
      "pnl",
      { countUnitPurchasesAsCost: false, partnerPayableForPersonalSpend: true }
    ),
    taxRateOn(to),
    // invested: ALL ACTIVE personal investments, per holder per category (all-time)
    prisma.investment.groupBy({
      by: ["holderId", "category"],
      where: { status: "ACTIVE", isJoint: false, holderId: { not: null } },
      _sum: { amountCents: true }
    }),
    // joint (reinvested 50/50) investments (all-time)
    prisma.investment.aggregate({
      where: { status: "ACTIVE", isJoint: true },
      _sum: { amountCents: true }
    }),
    // money collected per holder within the period
    prisma.payment.groupBy({
      by: ["receivedById"],
      where: { status: "ACTIVE", date: periodRange2 },
      _sum: { amountCents: true }
    }),
    // cash balance components (all-time, same math as /cash/balances)
    prisma.payment.groupBy({
      by: ["receivedById"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    }),
    prisma.cashHandover.groupBy({
      by: ["fromHolderId"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    }),
    prisma.cashHandover.groupBy({
      by: ["toHolderId"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    }),
    prisma.salary.findMany({ orderBy: [{ validFrom: "asc" }, { id: "asc" }] }),
    // revenue net of VAT & discounts for the period
    prisma.entry.aggregate({
      where: { status: "ACTIVE", entryDate: periodRange2 },
      _sum: { netCents: true }
    }),
    // COGS = Σ |qty| × unitCost of SALE stock movements in the period. SALE movements do
    // not carry a unit cost today (parts are expensed when bought — cash basis, like the
    // Excel), so this evaluates to 0 until unit costs are recorded on SALE movements.
    prisma.stockMovement.findMany({
      where: {
        type: "SALE",
        createdAt: { gte: /* @__PURE__ */ new Date(`${from}T00:00:00Z`), lt: /* @__PURE__ */ new Date(`${addDays(to, 1)}T00:00:00Z`) }
      },
      select: { qty: true, unitCostCents: true }
    }),
    // operating expenses: ACTIVE, dated within the period OR undated (undated legacy rows
    // count in every period until dated — same rule as the dashboard and the P&L report,
    // so all three show the same profit); unit purchases excluded (capital)
    prisma.expense.aggregate({
      where: {
        status: "ACTIVE",
        OR: [{ expenseDate: null }, { expenseDate: periodRange2 }],
        grossCents: { not: null },
        category: { nameEn: { not: UNIT_PURCHASES_CATEGORY } }
      },
      _sum: { grossCents: true }
    }),
    // unit purchases in the period, undated ones included (counted as cost only when the toggle says so)
    prisma.unit.aggregate({
      where: {
        active: true,
        purchaseCents: { not: null },
        OR: [{ purchaseDate: null }, { purchaseDate: periodRange2 }]
      },
      _sum: { purchaseCents: true }
    }),
    // payables: auto investment rows = partner personal spend the company owes back (all-time)
    prisma.investment.groupBy({
      by: ["holderId"],
      where: { status: "ACTIVE", isJoint: false, auto: true, holderId: { not: null } },
      _sum: { amountCents: true }
    })
  ]);
  const holderById = new Map(
    holders.map((h) => [h.id, { id: h.id, name: h.name, kind: h.kind }])
  );
  const activeHolders = holders.filter((h) => h.active);
  const activePartners = activeHolders.filter((h) => h.kind === "PARTNER");
  const holderRows = (ids, build) => holders.filter((h) => ids.has(h.id)).map((h) => build(holderById.get(h.id)));
  const investedByHolder = /* @__PURE__ */ new Map();
  for (const g of investedGroups) {
    if (g.holderId == null) continue;
    const breakdown = investedByHolder.get(g.holderId) ?? emptyBreakdown();
    breakdown[g.category] += g._sum.amountCents ?? 0;
    investedByHolder.set(g.holderId, breakdown);
  }
  const investedIds = new Set(activePartners.map((h) => h.id));
  for (const id of investedByHolder.keys()) {
    const holder = holderById.get(id);
    if (holder && holder.kind === "PARTNER") investedIds.add(id);
  }
  const invested = holderRows(investedIds, (holder) => {
    const byCategory = investedByHolder.get(holder.id) ?? emptyBreakdown();
    const totalCents = INVESTMENT_CATEGORIES2.reduce((acc, c) => acc + byCategory[c], 0);
    return { holder, totalCents, byCategory };
  });
  const jointCents = jointAgg._sum.amountCents ?? 0;
  const collectedMap = new Map(
    collectedGroups.map((g) => [g.receivedById, g._sum.amountCents ?? 0])
  );
  const collectedIds = new Set(activeHolders.map((h) => h.id));
  for (const id of collectedMap.keys()) collectedIds.add(id);
  const collectedByHolder = holderRows(collectedIds, (holder) => ({
    holder,
    amountCents: collectedMap.get(holder.id) ?? 0
  }));
  const receivedAllTime = new Map(
    paymentSumsAllTime.map((g) => [g.receivedById, g._sum.amountCents ?? 0])
  );
  const handedOverBy = new Map(
    handoverOutSums.map((g) => [g.fromHolderId, g._sum.amountCents ?? 0])
  );
  const handedInTo = new Map(
    handoverInSums.map((g) => [g.toHolderId, g._sum.amountCents ?? 0])
  );
  const holdings = activeHolders.map((h) => {
    const holder = holderById.get(h.id);
    if (h.kind === "COMPANY") {
      const receivedCents2 = (receivedAllTime.get(h.id) ?? 0) + (handedInTo.get(h.id) ?? 0);
      return { holder, receivedCents: receivedCents2, handedOverCents: 0, holdingCents: receivedCents2 };
    }
    const receivedCents = receivedAllTime.get(h.id) ?? 0;
    const handedOverCents = handedOverBy.get(h.id) ?? 0;
    return { holder, receivedCents, handedOverCents, holdingCents: receivedCents - handedOverCents };
  });
  const salaryStepsByHolder = /* @__PURE__ */ new Map();
  for (const s of salaryRows) {
    const steps = salaryStepsByHolder.get(s.holderId) ?? [];
    steps.push({ validFrom: s.validFrom.toISOString().slice(0, 10), monthlyCents: s.monthlyCents });
    salaryStepsByHolder.set(s.holderId, steps);
  }
  const monthStarts = monthStartsIn(from, to);
  const salaryIds = new Set(activePartners.map((h) => h.id));
  for (const id of salaryStepsByHolder.keys()) salaryIds.add(id);
  const salaries = holderRows(salaryIds, (holder) => {
    const steps = salaryStepsByHolder.get(holder.id);
    let periodTotalCents = 0;
    for (const monthStart of monthStarts) {
      periodTotalCents += applicableMonthlyCents(steps, monthStart);
    }
    return { holder, monthlyCents: applicableMonthlyCents(steps, to), periodTotalCents };
  });
  const salariesCents = salaries.reduce((acc, s) => acc + s.periodTotalCents, 0);
  const revenueNetCents = revenueAgg._sum.netCents ?? 0;
  const cogsCents = saleMovements.reduce(
    (acc, m) => acc + Math.abs(m.qty) * (m.unitCostCents ?? 0),
    0
  );
  const expensesCents = expenseAgg._sum.grossCents ?? 0;
  const unitPurchasesCents = unitPurchaseAgg._sum.purchaseCents ?? 0;
  const unitPurchasesCounted = pnlSettings.countUnitPurchasesAsCost === true;
  const netProfitCents = revenueNetCents - cogsCents - expensesCents - (unitPurchasesCounted ? unitPurchasesCents : 0);
  const afterSalariesCents = netProfitCents - salariesCents;
  const halves = splitFiftyFifty(afterSalariesCents);
  const split = activePartners.slice(0, 2).map((h, index) => ({
    holder: holderById.get(h.id),
    shareCents: halves[index]
  }));
  const taxEstimateCents = taxEstimate(afterSalariesCents, taxRateBp);
  const afterTaxCents = afterSalariesCents - taxEstimateCents;
  const payablesEnabled = pnlSettings.partnerPayableForPersonalSpend !== false;
  let payables = [];
  if (payablesEnabled) {
    const payableMap = /* @__PURE__ */ new Map();
    for (const g of personalSpendGroups) {
      if (g.holderId == null) continue;
      payableMap.set(g.holderId, g._sum.amountCents ?? 0);
    }
    const payableIds = new Set(activePartners.map((h) => h.id));
    for (const id of payableMap.keys()) {
      const holder = holderById.get(id);
      if (holder && holder.kind === "PARTNER") payableIds.add(id);
    }
    payables = holderRows(payableIds, (holder) => ({
      holder,
      payableCents: payableMap.get(holder.id) ?? 0
    }));
  }
  return {
    invested,
    jointCents,
    collectedByHolder,
    holdings,
    salaries,
    profit: {
      revenueNetCents,
      cogsCents,
      expensesCents,
      salariesCents,
      unitPurchasesCents,
      unitPurchasesCounted,
      netProfitCents,
      afterSalariesCents,
      split,
      taxRateBp,
      taxEstimateCents,
      afterTaxCents
    },
    payables
  };
}

// src/modules/partners/router.ts
var partnersRouter = Router20();
partnersRouter.use(requireAuth("ADMIN", "ACCOUNTANT"));
var isoDate13 = z19.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD").refine((s) => parseFlexibleDate(s) === s, "Not a real calendar date");
var SummaryQuery = z19.object({ from: isoDate13, to: isoDate13 }).refine((q) => compareISO(q.from, q.to) <= 0, {
  message: "`from` must not be after `to`",
  path: ["from"]
});
partnersRouter.get("/summary", validate({ query: SummaryQuery }), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    res.json(await buildPartnerSummary(from, to));
  } catch (err2) {
    next(err2);
  }
});

// src/modules/reports/router.ts
init_src();
import { Router as Router21 } from "express";
import { z as z20 } from "zod";
init_audit();

// src/modules/reports/service.ts
init_src();
init_db();
init_errors();
init_entries();
init_balances();
init_settings();
function dateRange3(from, to) {
  return { gte: /* @__PURE__ */ new Date(`${from}T00:00:00Z`), lte: /* @__PURE__ */ new Date(`${to}T00:00:00Z`) };
}
function iso(d) {
  return d.toISOString().slice(0, 10);
}
function round2(n) {
  return Math.round(n * 100) / 100;
}
async function salesFromEntries(groupBy, from, to) {
  const entries = await prisma.entry.findMany({
    where: { status: "ACTIVE", entryDate: dateRange3(from, to) },
    select: {
      modelId: true,
      unitId: true,
      customerId: true,
      customerName: true,
      receivedById: true,
      grossCents: true,
      vatCents: true,
      netCents: true,
      discountCents: true,
      model: { select: { nameEn: true } },
      unit: { select: { code: true } },
      customer: { select: { name: true } },
      receivedBy: { select: { name: true } }
    }
  });
  const map = /* @__PURE__ */ new Map();
  for (const e of entries) {
    let key;
    let label;
    if (groupBy === "model") {
      key = `model:${e.modelId}`;
      label = e.model.nameEn;
    } else if (groupBy === "unit") {
      key = e.unitId !== null ? `unit:${e.unitId}` : "unit:none";
      label = e.unit?.code ?? "No unit";
    } else if (groupBy === "customer") {
      if (e.customerId !== null) {
        key = `customer:${e.customerId}`;
        label = e.customer?.name ?? `Customer #${e.customerId}`;
      } else if (e.customerName && e.customerName.trim() !== "") {
        key = `name:${e.customerName.trim().toLowerCase()}`;
        label = e.customerName.trim();
      } else {
        key = "customer:none";
        label = "Walk-in / unknown";
      }
    } else {
      key = e.receivedById !== null ? `holder:${e.receivedById}` : "holder:none";
      label = e.receivedBy?.name ?? "Not received yet";
    }
    const row = map.get(key) ?? {
      key,
      label,
      orders: 0,
      qty: null,
      grossCents: 0,
      vatCents: 0,
      netCents: 0,
      discountCents: 0
    };
    if (e.grossCents >= 0) row.orders += 1;
    row.grossCents += e.grossCents;
    row.vatCents += e.vatCents;
    row.netCents += e.netCents;
    row.discountCents += e.discountCents;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.grossCents - a.grossCents);
}
async function salesByProduct(from, to) {
  const lineSelect = {
    productId: true,
    qty: true,
    discountCents: true,
    lineGrossCents: true,
    lineVatCents: true,
    lineNetCents: true,
    product: { select: { sku: true, nameEn: true } }
  };
  const [saleLines, invoiceLines] = await Promise.all([
    prisma.saleLine.findMany({
      where: { sale: { status: "COMPLETED", businessDate: dateRange3(from, to) } },
      select: lineSelect
    }),
    prisma.invoiceLine.findMany({
      where: {
        invoice: {
          status: { in: ["SENT", "PARTIALLY_PAID", "PAID"] },
          issueDate: dateRange3(from, to)
        }
      },
      select: lineSelect
    })
  ]);
  const map = /* @__PURE__ */ new Map();
  const add = (l) => {
    const key = l.productId !== null ? `product:${l.productId}` : "product:none";
    const label = l.product ? `${l.product.nameEn} (${l.product.sku})` : "Custom lines (no product)";
    const row = map.get(key) ?? {
      key,
      label,
      orders: 0,
      qty: 0,
      grossCents: 0,
      vatCents: 0,
      netCents: 0,
      discountCents: 0
    };
    row.orders += 1;
    row.qty = round2((row.qty ?? 0) + Number(l.qty));
    row.grossCents += l.lineGrossCents;
    row.vatCents += l.lineVatCents;
    row.netCents += l.lineNetCents;
    row.discountCents += l.discountCents;
    map.set(key, row);
  };
  for (const l of saleLines) add(l);
  for (const l of invoiceLines) add(l);
  return [...map.values()].sort((a, b) => b.grossCents - a.grossCents);
}
async function salesReport(groupBy, from, to) {
  const rows = groupBy === "product" ? await salesByProduct(from, to) : await salesFromEntries(groupBy, from, to);
  const totals = {
    orders: 0,
    qty: groupBy === "product" ? 0 : null,
    grossCents: 0,
    vatCents: 0,
    netCents: 0,
    discountCents: 0
  };
  for (const r of rows) {
    totals.orders += r.orders;
    if (totals.qty !== null) totals.qty = round2(totals.qty + (r.qty ?? 0));
    totals.grossCents += r.grossCents;
    totals.vatCents += r.vatCents;
    totals.netCents += r.netCents;
    totals.discountCents += r.discountCents;
  }
  return { groupBy, from, to, rows, totals };
}
async function salariesInPeriod2(from, to) {
  const salaries = await prisma.salary.findMany({ orderBy: { validFrom: "asc" } });
  if (salaries.length === 0) return 0;
  let total = 0;
  let m = startOfMonth(from);
  while (m <= to) {
    const byHolder = /* @__PURE__ */ new Map();
    for (const s of salaries) {
      if (iso(s.validFrom) <= m) byHolder.set(s.holderId, s.monthlyCents);
    }
    for (const cents2 of byHolder.values()) total += cents2;
    m = startOfMonth(addMonths(m, 1));
  }
  return total;
}
async function unitPurchasesInPeriod(from, to) {
  const units = await prisma.unit.findMany({
    where: {
      active: true,
      purchaseCents: { not: null },
      OR: [{ purchaseDate: null }, { purchaseDate: dateRange3(from, to) }]
    },
    select: { purchaseCents: true }
  });
  return units.reduce((a, u) => a + (u.purchaseCents ?? 0), 0);
}
async function pnlReport(from, to, modelId) {
  let [entries, expenses, salariesCents, unitPurchasesCents, pnlSettings, taxRateBp, filterModel] = await Promise.all([
    prisma.entry.findMany({
      where: { status: "ACTIVE", entryDate: dateRange3(from, to) },
      select: {
        modelId: true,
        grossCents: true,
        netCents: true,
        model: { select: { id: true, code: true, nameEn: true, nameFi: true } }
      }
    }),
    prisma.expense.findMany({
      where: {
        status: "ACTIVE",
        OR: [{ expenseDate: null }, { expenseDate: dateRange3(from, to) }]
      },
      select: { grossCents: true, category: { select: { nameEn: true } } }
    }),
    salariesInPeriod2(from, to),
    unitPurchasesInPeriod(from, to),
    getSetting("pnl", {
      countUnitPurchasesAsCost: false
    }),
    taxRateOn(to),
    modelId !== void 0 ? prisma.businessModel.findUnique({
      where: { id: modelId },
      select: { id: true, code: true, nameEn: true, nameFi: true }
    }) : Promise.resolve(null)
  ]);
  if (modelId !== void 0 && !filterModel) throw notFound("Model");
  const byCategory = /* @__PURE__ */ new Map();
  let expensesCents = 0;
  let unitPurchaseExpensesCents = 0;
  for (const e of expenses) {
    if (e.grossCents === null) continue;
    if (e.category.nameEn === "Unit purchases") {
      unitPurchaseExpensesCents += e.grossCents;
      continue;
    }
    expensesCents += e.grossCents;
    byCategory.set(e.category.nameEn, (byCategory.get(e.category.nameEn) ?? 0) + e.grossCents);
  }
  const expensesByCategory = [...byCategory.entries()].map(([category, grossCents]) => ({ category, grossCents })).sort((a, b) => b.grossCents - a.grossCents);
  unitPurchasesCents += unitPurchaseExpensesCents;
  const countUnitPurchases = pnlSettings.countUnitPurchasesAsCost ?? false;
  const costsCountedCents = expensesCents + salariesCents + (countUnitPurchases ? unitPurchasesCents : 0);
  const perModelMap = /* @__PURE__ */ new Map();
  let allGross = 0;
  let allNet = 0;
  for (const e of entries) {
    allGross += e.grossCents;
    allNet += e.netCents;
    const row = perModelMap.get(e.modelId) ?? {
      model: e.model,
      revenueGrossCents: 0,
      revenueNetCents: 0,
      costsCents: 0,
      profitCents: 0,
      isAllModels: false
    };
    row.revenueGrossCents += e.grossCents;
    row.revenueNetCents += e.netCents;
    row.profitCents = row.revenueNetCents;
    perModelMap.set(e.modelId, row);
  }
  const perModel = [...perModelMap.values()].sort(
    (a, b) => b.revenueGrossCents - a.revenueGrossCents
  );
  perModel.push({
    model: { id: 0, code: "ALL_MODELS", nameEn: "All models", nameFi: "Kaikki mallit" },
    revenueGrossCents: allGross,
    revenueNetCents: allNet,
    costsCents: costsCountedCents,
    profitCents: allNet - costsCountedCents,
    isAllModels: true
  });
  const scoped = filterModel ? entries.filter((e) => e.modelId === filterModel.id) : entries;
  let revenueGrossCents = 0;
  let revenueNetCents = 0;
  for (const e of scoped) {
    revenueGrossCents += e.grossCents;
    revenueNetCents += e.netCents;
  }
  const cogsCents = 0;
  const netProfitCents = revenueNetCents - cogsCents - costsCountedCents;
  const taxEstimateCents = taxEstimate(netProfitCents, taxRateBp);
  return {
    from,
    to,
    model: filterModel,
    revenueGrossCents,
    revenueNetCents,
    cogsCents,
    expensesByCategory,
    expensesCents,
    salariesCents,
    unitPurchasesCents,
    countUnitPurchases,
    netProfitCents,
    marginPct: profitMarginPct(netProfitCents, revenueNetCents),
    taxRateBp,
    taxEstimateCents,
    afterTaxCents: netProfitCents - taxEstimateCents,
    perModel,
    note: filterModel ? `Revenue is filtered to ${filterModel.nameEn}. Shared costs (expenses and salaries) cannot be split per model and stay company-wide, so the headline profit is the model's revenue minus ALL shared costs. Per-model rows show gross margin only; full costs sit on the "All models" row.` : 'Per-model rows show revenue and gross margin only (no cost can be assigned to a single model); shared costs appear once on the "All models" row \u2014 matching the Excel Calc sheet.'
  };
}
async function discountsReport(from, to) {
  const records = await prisma.discountRecord.findMany({
    where: { date: dateRange3(from, to) },
    select: {
      id: true,
      date: true,
      amountCents: true,
      reason: true,
      entryId: true,
      saleId: true,
      invoiceId: true,
      model: { select: { id: true, code: true, nameEn: true } }
    },
    orderBy: [{ date: "desc" }, { id: "desc" }]
  });
  const byReasonMap = /* @__PURE__ */ new Map();
  let totalCents = 0;
  for (const r of records) {
    totalCents += r.amountCents;
    const reason = r.reason && r.reason.trim() !== "" ? r.reason.trim() : "No reason given";
    const bucketKey = reason.toLowerCase();
    const bucket = byReasonMap.get(bucketKey) ?? { reason, count: 0, amountCents: 0 };
    bucket.count += 1;
    bucket.amountCents += r.amountCents;
    byReasonMap.set(bucketKey, bucket);
  }
  return {
    from,
    to,
    rows: records.map((r) => ({
      id: r.id,
      date: iso(r.date),
      amountCents: r.amountCents,
      reason: r.reason,
      model: r.model,
      entryId: r.entryId,
      saleId: r.saleId,
      invoiceId: r.invoiceId
    })),
    totalCents,
    count: records.length,
    byReason: [...byReasonMap.values()].sort((a, b) => b.amountCents - a.amountCents)
  };
}
async function outstandingReport() {
  const entries = await withBalances(
    await prisma.entry.findMany({
      where: { status: "ACTIVE", paymentStatus: { in: [...OPEN_STATUSES] } },
      select: {
        id: true,
        entryDate: true,
        grossCents: true,
        paymentStatus: true,
        customerId: true,
        customerName: true,
        customer: { select: { name: true } }
      }
    })
  );
  const map = /* @__PURE__ */ new Map();
  let totalCents = 0;
  for (const e of entries.filter((x) => x.outstandingCents !== 0)) {
    const key = e.customerId !== null ? `customer:${e.customerId}` : e.customerName && e.customerName.trim() !== "" ? `name:${e.customerName.trim().toLowerCase()}` : "customer:none";
    const name = e.customer?.name ?? (e.customerName && e.customerName.trim() !== "" ? e.customerName.trim() : "Unknown customer");
    const date = iso(e.entryDate);
    const row = map.get(key) ?? {
      customerId: e.customerId,
      customerName: name,
      items: 0,
      amountCents: 0,
      oldestDate: date
    };
    row.items += 1;
    row.amountCents += e.outstandingCents;
    if (date < row.oldestDate) row.oldestDate = date;
    map.set(key, row);
    totalCents += e.outstandingCents;
  }
  return { rows: [...map.values()].sort((a, b) => b.amountCents - a.amountCents), totalCents };
}
async function inventoryReport() {
  const [products, qtySums] = await Promise.all([
    prisma.product.findMany({
      where: { trackStock: true },
      select: { id: true, sku: true, nameEn: true, category: true, costCents: true }
    }),
    prisma.stockMovement.groupBy({ by: ["productId"], _sum: { qty: true } })
  ]);
  const qtyByProduct = new Map(qtySums.map((s) => [s.productId, s._sum.qty ?? 0]));
  const rows = [];
  for (const p of products) {
    const qty = qtyByProduct.get(p.id) ?? 0;
    if (qty <= 0) continue;
    const costCents = p.costCents ?? 0;
    rows.push({
      productId: p.id,
      sku: p.sku,
      name: p.nameEn,
      category: p.category,
      qty,
      costCents,
      valueCents: qty * costCents
    });
  }
  rows.sort((a, b) => b.valueCents - a.valueCents);
  const totals = { products: rows.length, qty: 0, valueCents: 0 };
  for (const r of rows) {
    totals.qty += r.qty;
    totals.valueCents += r.valueCents;
  }
  return { rows, totals };
}
async function cashLedgerReport(from, to) {
  const [handovers, holders, paymentSums, outSums, inSums] = await Promise.all([
    prisma.cashHandover.findMany({
      where: { status: "ACTIVE", date: dateRange3(from, to) },
      select: {
        id: true,
        date: true,
        amountCents: true,
        note: true,
        fromHolder: { select: { id: true, name: true } },
        toHolder: { select: { id: true, name: true } }
      },
      orderBy: [{ date: "desc" }, { id: "desc" }]
    }),
    prisma.moneyHolder.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }]
    }),
    prisma.payment.groupBy({
      by: ["receivedById"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    }),
    prisma.cashHandover.groupBy({
      by: ["fromHolderId"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    }),
    prisma.cashHandover.groupBy({
      by: ["toHolderId"],
      where: { status: "ACTIVE" },
      _sum: { amountCents: true }
    })
  ]);
  const receivedBy = new Map(
    paymentSums.map((r) => [r.receivedById, r._sum.amountCents ?? 0])
  );
  const handedOverBy = new Map(
    outSums.map((r) => [r.fromHolderId, r._sum.amountCents ?? 0])
  );
  const handedInTo = new Map(
    inSums.map((r) => [r.toHolderId, r._sum.amountCents ?? 0])
  );
  const balances = holders.map((h) => {
    const holder = { id: h.id, name: h.name, kind: h.kind };
    if (h.kind === "COMPANY") {
      const receivedCents2 = (receivedBy.get(h.id) ?? 0) + (handedInTo.get(h.id) ?? 0);
      return { holder, receivedCents: receivedCents2, handedOverCents: 0, holdingCents: receivedCents2 };
    }
    const receivedCents = receivedBy.get(h.id) ?? 0;
    const handedOverCents = handedOverBy.get(h.id) ?? 0;
    return {
      holder,
      receivedCents,
      handedOverCents,
      holdingCents: receivedCents - handedOverCents
    };
  });
  return {
    from,
    to,
    handovers: handovers.map((h) => ({
      id: h.id,
      date: iso(h.date),
      fromHolder: h.fromHolder,
      toHolder: h.toHolder,
      amountCents: h.amountCents,
      note: h.note
    })),
    handoverTotalCents: handovers.reduce((a, h) => a + h.amountCents, 0),
    balances
  };
}
async function zReportsReport(from, to) {
  const sales = await prisma.sale.findMany({
    // a sale refunded later still happened on its own day (refunds are reported separately)
    where: { status: { in: ["COMPLETED", "REFUNDED"] }, businessDate: dateRange3(from, to) },
    select: {
      id: true,
      businessDate: true,
      totalGrossCents: true,
      totalVatCents: true,
      totalNetCents: true
    }
  });
  const payments = sales.length > 0 ? await prisma.payment.findMany({
    // positive rows only: refund rows (negative) belong to the refund's day, not the sale's
    where: {
      status: "ACTIVE",
      saleId: { in: sales.map((s) => s.id) },
      amountCents: { gt: 0 }
    },
    select: { saleId: true, amountCents: true, method: { select: { name: true } } }
  }) : [];
  const dateBySale = new Map(sales.map((s) => [s.id, iso(s.businessDate)]));
  const rowsByDate = /* @__PURE__ */ new Map();
  for (const s of sales) {
    const date = iso(s.businessDate);
    const row = rowsByDate.get(date) ?? {
      date,
      salesCount: 0,
      grossCents: 0,
      vatCents: 0,
      netCents: 0,
      byMethod: []
    };
    row.salesCount += 1;
    row.grossCents += s.totalGrossCents;
    row.vatCents += s.totalVatCents;
    row.netCents += s.totalNetCents;
    rowsByDate.set(date, row);
  }
  const methodSums = /* @__PURE__ */ new Map();
  for (const p of payments) {
    const date = p.saleId !== null ? dateBySale.get(p.saleId) : void 0;
    if (!date) continue;
    const perDate = methodSums.get(date) ?? /* @__PURE__ */ new Map();
    const method = p.method?.name ?? "Unspecified";
    perDate.set(method, (perDate.get(method) ?? 0) + p.amountCents);
    methodSums.set(date, perDate);
  }
  for (const [date, perDate] of methodSums) {
    const row = rowsByDate.get(date);
    if (!row) continue;
    row.byMethod = [...perDate.entries()].map(([method, amountCents]) => ({ method, amountCents })).sort((a, b) => b.amountCents - a.amountCents);
  }
  const rows = [...rowsByDate.values()].sort((a, b) => a.date < b.date ? 1 : -1);
  const totals = { salesCount: 0, grossCents: 0, vatCents: 0, netCents: 0 };
  for (const r of rows) {
    totals.salesCount += r.salesCount;
    totals.grossCents += r.grossCents;
    totals.vatCents += r.vatCents;
    totals.netCents += r.netCents;
  }
  return { from, to, rows, totals };
}

// src/modules/reports/xlsx.ts
init_src();
var SALES_GROUP_LABELS = {
  model: "Model",
  unit: "Unit",
  customer: "Customer",
  product: "Product",
  receivedBy: "Received by"
};
async function salesXlsx(report) {
  const wb = createWorkbook();
  const isProduct = report.groupBy === "product";
  const columns = [
    { header: SALES_GROUP_LABELS[report.groupBy], key: "label", width: 32 },
    { header: isProduct ? "Lines" : "Orders", key: "orders", width: 9 },
    ...isProduct ? [{ header: "Qty", key: "qty", width: 9 }] : [],
    { header: "Gross \u20AC", key: "gross", money: true },
    { header: "VAT \u20AC", key: "vat", money: true },
    { header: "Net \u20AC", key: "net", money: true },
    { header: "Discounts \u20AC", key: "discount", money: true }
  ];
  addTableSheet(wb, `Sales by ${SALES_GROUP_LABELS[report.groupBy]}`, columns, [
    ...report.rows.map((r) => ({
      label: r.label,
      orders: r.orders,
      qty: r.qty ?? "",
      gross: r.grossCents,
      vat: r.vatCents,
      net: r.netCents,
      discount: r.discountCents
    })),
    {
      label: "TOTAL",
      orders: report.totals.orders,
      qty: report.totals.qty ?? "",
      gross: report.totals.grossCents,
      vat: report.totals.vatCents,
      net: report.totals.netCents,
      discount: report.totals.discountCents
    }
  ]);
  return workbookBuffer(wb);
}
async function pnlXlsx(report) {
  const wb = createWorkbook();
  addTableSheet(
    wb,
    "P&L summary",
    [
      { header: "Item", key: "item", width: 42 },
      { header: "Amount \u20AC", key: "amount", money: true, width: 14 },
      { header: "Info", key: "info", width: 34 }
    ],
    [
      { item: "Period", amount: "", info: `${report.from} \u2014 ${report.to}` },
      ...report.model ? [{ item: "Revenue filtered to model", amount: "", info: report.model.nameEn }] : [],
      { item: "Revenue (incl. VAT)", amount: report.revenueGrossCents, info: "" },
      { item: "Revenue (net of VAT)", amount: report.revenueNetCents, info: "" },
      { item: "Cost of goods sold", amount: report.cogsCents, info: "cash basis \u2014 parts expensed when bought" },
      { item: "Expenses", amount: report.expensesCents, info: "all categories, see next sheet" },
      { item: "Salaries", amount: report.salariesCents, info: "" },
      {
        item: "Unit purchases (capital)",
        amount: report.unitPurchasesCents,
        info: report.countUnitPurchases ? "counted in net profit" : "NOT counted in net profit"
      },
      { item: "NET PROFIT", amount: report.netProfitCents, info: "" },
      { item: "Profit margin %", amount: "", info: report.marginPct ?? "" },
      { item: "Corporate tax rate %", amount: "", info: bpToPct(report.taxRateBp) },
      { item: "Tax estimate", amount: report.taxEstimateCents, info: "on positive profit" },
      { item: "Profit after tax", amount: report.afterTaxCents, info: "" },
      { item: "Note", amount: "", info: report.note }
    ]
  );
  addTableSheet(
    wb,
    "Expenses by category",
    [
      { header: "Category", key: "category", width: 28 },
      { header: "Amount \u20AC", key: "amount", money: true }
    ],
    [
      ...report.expensesByCategory.map((e) => ({ category: e.category, amount: e.grossCents })),
      { category: "TOTAL", amount: report.expensesCents }
    ]
  );
  addTableSheet(
    wb,
    "Per model",
    [
      { header: "Model", key: "model", width: 26 },
      { header: "Revenue (incl. VAT) \u20AC", key: "gross", money: true, width: 18 },
      { header: "Revenue net \u20AC", key: "net", money: true, width: 14 },
      { header: "Costs \u20AC", key: "costs", money: true },
      { header: "Profit \u20AC", key: "profit", money: true }
    ],
    report.perModel.map((r) => ({
      model: r.model.nameEn,
      gross: r.revenueGrossCents,
      net: r.revenueNetCents,
      costs: r.costsCents,
      profit: r.profitCents
    }))
  );
  return workbookBuffer(wb);
}
async function discountsXlsx(report) {
  const wb = createWorkbook();
  addTableSheet(
    wb,
    "By reason",
    [
      { header: "Reason", key: "reason", width: 32 },
      { header: "Count", key: "count", width: 9 },
      { header: "Amount \u20AC", key: "amount", money: true }
    ],
    [
      ...report.byReason.map((r) => ({ reason: r.reason, count: r.count, amount: r.amountCents })),
      { reason: "TOTAL", count: report.count, amount: report.totalCents }
    ]
  );
  addTableSheet(
    wb,
    "Discount rows",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Amount \u20AC", key: "amount", money: true },
      { header: "Reason", key: "reason", width: 28 },
      { header: "Model", key: "model", width: 20 },
      { header: "Entry #", key: "entryId", width: 9 },
      { header: "Sale #", key: "saleId", width: 9 },
      { header: "Invoice #", key: "invoiceId", width: 10 }
    ],
    report.rows.map((r) => ({
      date: r.date,
      amount: r.amountCents,
      reason: r.reason ?? "",
      model: r.model?.nameEn ?? "",
      entryId: r.entryId ?? "",
      saleId: r.saleId ?? "",
      invoiceId: r.invoiceId ?? ""
    }))
  );
  return workbookBuffer(wb);
}
async function outstandingXlsx(report) {
  const wb = createWorkbook();
  addTableSheet(
    wb,
    "Outstanding",
    [
      { header: "Customer", key: "customer", width: 32 },
      { header: "Open items", key: "items", width: 10 },
      { header: "Amount \u20AC", key: "amount", money: true },
      { header: "Oldest date", key: "oldest", width: 12, date: true }
    ],
    [
      ...report.rows.map((r) => ({
        customer: r.customerName,
        items: r.items,
        amount: r.amountCents,
        oldest: r.oldestDate
      })),
      {
        customer: "TOTAL",
        items: report.rows.reduce((a, r) => a + r.items, 0),
        amount: report.totalCents,
        oldest: ""
      }
    ]
  );
  return workbookBuffer(wb);
}
async function inventoryXlsx(report) {
  const wb = createWorkbook();
  addTableSheet(
    wb,
    "Inventory valuation",
    [
      { header: "SKU", key: "sku", width: 14 },
      { header: "Product", key: "name", width: 34 },
      { header: "Category", key: "category", width: 18 },
      { header: "Qty", key: "qty", width: 8 },
      { header: "Unit cost \u20AC", key: "cost", money: true, width: 12 },
      { header: "Value \u20AC", key: "value", money: true }
    ],
    [
      ...report.rows.map((r) => ({
        sku: r.sku,
        name: r.name,
        category: r.category ?? "",
        qty: r.qty,
        cost: r.costCents,
        value: r.valueCents
      })),
      { sku: "TOTAL", name: `${report.totals.products} products`, category: "", qty: report.totals.qty, cost: "", value: report.totals.valueCents }
    ]
  );
  return workbookBuffer(wb);
}
async function cashLedgerXlsx(report) {
  const wb = createWorkbook();
  addTableSheet(
    wb,
    "Handovers",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "From", key: "from", width: 20 },
      { header: "To", key: "to", width: 20 },
      { header: "Amount \u20AC", key: "amount", money: true },
      { header: "Note", key: "note", width: 32 }
    ],
    [
      ...report.handovers.map((h) => ({
        date: h.date,
        from: h.fromHolder.name,
        to: h.toHolder.name,
        amount: h.amountCents,
        note: h.note ?? ""
      })),
      { date: "", from: "TOTAL", to: "", amount: report.handoverTotalCents, note: "" }
    ]
  );
  addTableSheet(
    wb,
    "Balances now",
    [
      { header: "Holder", key: "holder", width: 22 },
      { header: "Kind", key: "kind", width: 12 },
      { header: "Received \u20AC", key: "received", money: true, width: 13 },
      { header: "Handed over \u20AC", key: "handed", money: true, width: 14 },
      { header: "Holding \u20AC", key: "holding", money: true }
    ],
    report.balances.map((b) => ({
      holder: b.holder.name,
      kind: b.holder.kind,
      received: b.receivedCents,
      handed: b.handedOverCents,
      holding: b.holdingCents
    }))
  );
  return workbookBuffer(wb);
}
async function zreportsXlsx(report) {
  const wb = createWorkbook();
  addTableSheet(
    wb,
    "Z reports",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Sales", key: "sales", width: 8 },
      { header: "Gross \u20AC", key: "gross", money: true },
      { header: "VAT \u20AC", key: "vat", money: true },
      { header: "Net \u20AC", key: "net", money: true }
    ],
    [
      ...report.rows.map((r) => ({
        date: r.date,
        sales: r.salesCount,
        gross: r.grossCents,
        vat: r.vatCents,
        net: r.netCents
      })),
      {
        date: "TOTAL",
        sales: report.totals.salesCount,
        gross: report.totals.grossCents,
        vat: report.totals.vatCents,
        net: report.totals.netCents
      }
    ]
  );
  addTableSheet(
    wb,
    "By method",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Method", key: "method", width: 20 },
      { header: "Amount \u20AC", key: "amount", money: true }
    ],
    report.rows.flatMap((r) => r.byMethod.map((m) => ({ date: r.date, method: m.method, amount: m.amountCents })))
  );
  return workbookBuffer(wb);
}

// src/modules/reports/pdf.ts
init_src();
init_settings();
init_pdf();
async function companyName3() {
  const company = await getSetting("company", {});
  return company.name ?? "E Motion Works Oy";
}
var th4 = (text2) => ({ text: text2, bold: true, fontSize: 8, color: "#fff", fillColor: PDF_COLORS.navy });
var td4 = (text2, opts) => ({
  text: text2,
  fontSize: 8,
  bold: opts?.bold ?? false,
  alignment: opts?.right ? "right" : "left",
  ...opts?.color ? { color: opts.color } : {}
});
var tableLayout3 = { hLineColor: () => "#e5e5e5", vLineColor: () => "#fff" };
function emptyRow2(text2, span) {
  const cells = [{ ...td4(text2), colSpan: span, color: "#888" }];
  for (let i = 1; i < span; i++) cells.push({});
  return cells;
}
var generatedFooter = () => ({
  text: `Generated ${(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 16)} UTC \u2014 E Motion Works business system`,
  fontSize: 7,
  color: "#999",
  margin: [0, 14, 0, 0]
});
async function salesPdf(report) {
  const name = await companyName3();
  const isProduct = report.groupBy === "product";
  const headers = [
    SALES_GROUP_LABELS[report.groupBy],
    isProduct ? "Lines" : "Orders",
    ...isProduct ? ["Qty"] : [],
    "Gross",
    "VAT",
    "Net",
    "Discounts"
  ];
  const span = headers.length;
  const body = [
    headers.map(th4),
    ...report.rows.map((r) => [
      td4(r.label),
      td4(String(r.orders), { right: true }),
      ...isProduct ? [td4(String(r.qty ?? 0), { right: true })] : [],
      td4(pdfMoney(r.grossCents), { right: true }),
      td4(pdfMoney(r.vatCents), { right: true }),
      td4(pdfMoney(r.netCents), { right: true }),
      td4(pdfMoney(r.discountCents), { right: true })
    ]),
    ...report.rows.length === 0 ? [emptyRow2("No sales in this period", span)] : [],
    [
      td4("TOTAL", { bold: true }),
      td4(String(report.totals.orders), { bold: true, right: true }),
      ...isProduct ? [td4(String(report.totals.qty ?? 0), { bold: true, right: true })] : [],
      td4(pdfMoney(report.totals.grossCents), { bold: true, right: true }),
      td4(pdfMoney(report.totals.vatCents), { bold: true, right: true }),
      td4(pdfMoney(report.totals.netCents), { bold: true, right: true }),
      td4(pdfMoney(report.totals.discountCents), { bold: true, right: true })
    ]
  ];
  const doc = {
    content: [
      ...pdfHeader(name, `Sales report \u2014 by ${SALES_GROUP_LABELS[report.groupBy].toLowerCase()}`, `Period ${report.from} \u2014 ${report.to}`),
      {
        table: { headerRows: 1, widths: ["*", ...Array(span - 1).fill("auto")], body },
        layout: tableLayout3
      },
      generatedFooter()
    ]
  };
  return buildPdf(doc);
}
async function pnlPdf(report) {
  const name = await companyName3();
  const profitColor = report.netProfitCents < 0 ? PDF_COLORS.red : PDF_COLORS.green;
  const summaryRow = (label, value, opts) => [
    td4(label, { bold: opts?.bold }),
    td4(value, { bold: opts?.bold, right: true, color: opts?.color })
  ];
  const summaryBody = [
    ["Item", "Amount"].map(th4),
    summaryRow("Revenue (incl. VAT)", pdfMoney(report.revenueGrossCents)),
    summaryRow("Revenue (net of VAT)", pdfMoney(report.revenueNetCents)),
    summaryRow("Cost of goods sold (cash basis)", pdfMoney(report.cogsCents)),
    summaryRow("Expenses", pdfMoney(report.expensesCents)),
    summaryRow("Salaries", pdfMoney(report.salariesCents)),
    summaryRow(
      report.countUnitPurchases ? "Unit purchases (counted in profit)" : "Unit purchases (capital \u2014 not counted)",
      pdfMoney(report.unitPurchasesCents)
    ),
    summaryRow("NET PROFIT", pdfMoney(report.netProfitCents), { bold: true, color: profitColor }),
    summaryRow("Profit margin", report.marginPct === null ? "\u2013" : `${report.marginPct} %`),
    summaryRow(`Tax estimate (${bpToPct(report.taxRateBp)} %)`, pdfMoney(report.taxEstimateCents)),
    summaryRow("Profit after tax", pdfMoney(report.afterTaxCents), { bold: true })
  ];
  const expensesBody = [
    ["Category", "Amount"].map(th4),
    ...report.expensesByCategory.map((e) => [td4(e.category), td4(pdfMoney(e.grossCents), { right: true })]),
    ...report.expensesByCategory.length === 0 ? [emptyRow2("No expenses in this period", 2)] : [],
    [td4("TOTAL", { bold: true }), td4(pdfMoney(report.expensesCents), { bold: true, right: true })]
  ];
  const perModelBody = [
    ["Model", "Revenue (incl. VAT)", "Revenue net", "Costs", "Profit"].map(th4),
    ...report.perModel.map((r) => [
      td4(r.model.nameEn, { bold: r.isAllModels }),
      td4(pdfMoney(r.revenueGrossCents), { right: true, bold: r.isAllModels }),
      td4(pdfMoney(r.revenueNetCents), { right: true, bold: r.isAllModels }),
      td4(pdfMoney(r.costsCents), { right: true, bold: r.isAllModels }),
      td4(pdfMoney(r.profitCents), {
        right: true,
        bold: r.isAllModels,
        color: r.profitCents < 0 ? PDF_COLORS.red : PDF_COLORS.green
      })
    ])
  ];
  const doc = {
    content: [
      ...pdfHeader(
        name,
        report.model ? `Profit & loss \u2014 ${report.model.nameEn}` : "Profit & loss",
        `Period ${report.from} \u2014 ${report.to}`
      ),
      {
        table: { headerRows: 1, widths: ["*", "auto"], body: summaryBody },
        layout: tableLayout3,
        margin: [0, 0, 0, 12]
      },
      { text: "Expenses by category", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        table: { headerRows: 1, widths: ["*", "auto"], body: expensesBody },
        layout: tableLayout3,
        margin: [0, 0, 0, 12]
      },
      { text: "Per business model", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        table: { headerRows: 1, widths: ["*", "auto", "auto", "auto", "auto"], body: perModelBody },
        layout: tableLayout3,
        margin: [0, 0, 0, 10]
      },
      { text: report.note, fontSize: 8.5, italics: true, color: "#555", margin: [0, 4, 0, 0] },
      generatedFooter()
    ]
  };
  return buildPdf(doc);
}
async function discountsPdf(report) {
  const name = await companyName3();
  const body = [
    ["Reason", "Count", "Amount"].map(th4),
    ...report.byReason.map((r) => [
      td4(r.reason),
      td4(String(r.count), { right: true }),
      td4(pdfMoney(r.amountCents), { right: true })
    ]),
    ...report.byReason.length === 0 ? [emptyRow2("No discounts in this period", 3)] : [],
    [
      td4("TOTAL", { bold: true }),
      td4(String(report.count), { bold: true, right: true }),
      td4(pdfMoney(report.totalCents), { bold: true, right: true })
    ]
  ];
  const doc = {
    content: [
      ...pdfHeader(name, "Discounts report", `Period ${report.from} \u2014 ${report.to}`),
      {
        text: `${report.count} discounts given, ${pdfMoney(report.totalCents)} in total.`,
        fontSize: 9,
        margin: [0, 0, 0, 8]
      },
      { text: "By reason", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      { table: { headerRows: 1, widths: ["*", "auto", "auto"], body }, layout: tableLayout3, margin: [0, 0, 0, 10] },
      {
        text: "The full discount row list (dates, models, linked entries/sales/invoices) is in the Excel export of this report.",
        fontSize: 8,
        color: "#888"
      },
      generatedFooter()
    ]
  };
  return buildPdf(doc);
}
async function outstandingPdf(report, asOf) {
  const name = await companyName3();
  const body = [
    ["Customer", "Open items", "Amount", "Oldest date"].map(th4),
    ...report.rows.map((r) => [
      td4(r.customerName),
      td4(String(r.items), { right: true }),
      td4(pdfMoney(r.amountCents), { right: true }),
      td4(r.oldestDate, { right: true })
    ]),
    ...report.rows.length === 0 ? [emptyRow2("Nothing outstanding \u2014 everything is paid", 4)] : [],
    [
      td4("TOTAL", { bold: true }),
      td4(String(report.rows.reduce((a, r) => a + r.items, 0)), { bold: true, right: true }),
      td4(pdfMoney(report.totalCents), { bold: true, right: true }),
      td4("", { right: true })
    ]
  ];
  const doc = {
    content: [
      ...pdfHeader(name, "Outstanding payments", `Unpaid (invoiced + pending) income as of ${asOf}`),
      { table: { headerRows: 1, widths: ["*", "auto", "auto", "auto"], body }, layout: tableLayout3 },
      generatedFooter()
    ]
  };
  return buildPdf(doc);
}
async function inventoryPdf(report, asOf) {
  const name = await companyName3();
  const body = [
    ["SKU", "Product", "Category", "Qty", "Unit cost", "Value"].map(th4),
    ...report.rows.map((r) => [
      td4(r.sku),
      td4(r.name),
      td4(r.category ?? ""),
      td4(String(r.qty), { right: true }),
      td4(pdfMoney(r.costCents), { right: true }),
      td4(pdfMoney(r.valueCents), { right: true })
    ]),
    ...report.rows.length === 0 ? [emptyRow2("No tracked products with stock on hand", 6)] : [],
    [
      td4("TOTAL", { bold: true }),
      td4(`${report.totals.products} products`, { bold: true }),
      td4("", {}),
      td4(String(report.totals.qty), { bold: true, right: true }),
      td4("", {}),
      td4(pdfMoney(report.totals.valueCents), { bold: true, right: true })
    ]
  ];
  const doc = {
    content: [
      ...pdfHeader(name, "Inventory valuation", `Tracked products with stock on hand, at last purchase cost \u2014 as of ${asOf}`),
      { table: { headerRows: 1, widths: ["auto", "*", "auto", "auto", "auto", "auto"], body }, layout: tableLayout3 },
      generatedFooter()
    ]
  };
  return buildPdf(doc);
}
async function cashLedgerPdf(report) {
  const name = await companyName3();
  const handoverBody = [
    ["Date", "From", "To", "Amount", "Note"].map(th4),
    ...report.handovers.map((h) => [
      td4(h.date),
      td4(h.fromHolder.name),
      td4(h.toHolder.name),
      td4(pdfMoney(h.amountCents), { right: true }),
      td4(h.note ?? "")
    ]),
    ...report.handovers.length === 0 ? [emptyRow2("No handovers in this period", 5)] : [],
    [
      td4("TOTAL", { bold: true }),
      td4("", {}),
      td4("", {}),
      td4(pdfMoney(report.handoverTotalCents), { bold: true, right: true }),
      td4("", {})
    ]
  ];
  const balancesBody = [
    ["Holder", "Kind", "Received", "Handed over", "Holding"].map(th4),
    ...report.balances.map((b) => [
      td4(b.holder.name),
      td4(b.holder.kind),
      td4(pdfMoney(b.receivedCents), { right: true }),
      td4(pdfMoney(b.handedOverCents), { right: true }),
      td4(pdfMoney(b.holdingCents), { right: true, bold: true })
    ]),
    ...report.balances.length === 0 ? [emptyRow2("No active money holders", 5)] : []
  ];
  const doc = {
    content: [
      ...pdfHeader(name, "Cash ledger report", `Handovers ${report.from} \u2014 ${report.to} \xB7 balances as of now`),
      { text: "Handovers in the period", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        table: { headerRows: 1, widths: ["auto", "*", "*", "auto", "*"], body: handoverBody },
        layout: tableLayout3,
        margin: [0, 0, 0, 12]
      },
      { text: "Holder balances now (all time)", bold: true, fontSize: 10, margin: [0, 4, 0, 4] },
      {
        table: { headerRows: 1, widths: ["*", "auto", "auto", "auto", "auto"], body: balancesBody },
        layout: tableLayout3
      },
      generatedFooter()
    ]
  };
  return buildPdf(doc);
}
async function zreportsPdf(report) {
  const name = await companyName3();
  const body = [
    ["Date", "Sales", "Gross", "VAT", "Net", "By method"].map(th4),
    ...report.rows.map((r) => [
      td4(r.date),
      td4(String(r.salesCount), { right: true }),
      td4(pdfMoney(r.grossCents), { right: true }),
      td4(pdfMoney(r.vatCents), { right: true }),
      td4(pdfMoney(r.netCents), { right: true }),
      td4(r.byMethod.map((m) => `${m.method} ${pdfMoney(m.amountCents)}`).join(" \xB7 "))
    ]),
    ...report.rows.length === 0 ? [emptyRow2("No completed POS sales in this period", 6)] : [],
    [
      td4("TOTAL", { bold: true }),
      td4(String(report.totals.salesCount), { bold: true, right: true }),
      td4(pdfMoney(report.totals.grossCents), { bold: true, right: true }),
      td4(pdfMoney(report.totals.vatCents), { bold: true, right: true }),
      td4(pdfMoney(report.totals.netCents), { bold: true, right: true }),
      td4("", {})
    ]
  ];
  const doc = {
    content: [
      ...pdfHeader(name, "Z reports \u2014 daily POS summaries", `Period ${report.from} \u2014 ${report.to} (completed sales per business date)`),
      { table: { headerRows: 1, widths: ["auto", "auto", "auto", "auto", "auto", "*"], body }, layout: tableLayout3 },
      generatedFooter()
    ]
  };
  return buildPdf(doc);
}

// src/modules/reports/pack.ts
init_src();
init_db();
var iso2 = (d) => d.toISOString().slice(0, 10);
var yesNo2 = (b) => b ? "Yes" : "No";
async function buildAccountantPack(month) {
  const from = `${month}-01`;
  const to = endOfMonth(from);
  const range = { gte: /* @__PURE__ */ new Date(`${from}T00:00:00Z`), lte: /* @__PURE__ */ new Date(`${to}T00:00:00Z`) };
  const [entries, expenses, payments, handovers, invoices, creditNotes, undated] = await Promise.all([
    prisma.entry.findMany({
      where: { status: "ACTIVE", entryDate: range },
      select: {
        id: true,
        entryDate: true,
        description: true,
        customerName: true,
        grossCents: true,
        discountCents: true,
        vatInvoice: true,
        vatRateBp: true,
        vatCents: true,
        netCents: true,
        paymentStatus: true,
        source: true,
        model: { select: { nameEn: true } },
        unit: { select: { code: true } },
        customer: { select: { name: true } },
        receivedBy: { select: { name: true } },
        paymentMethod: { select: { name: true } }
      },
      orderBy: [{ entryDate: "asc" }, { id: "asc" }]
    }),
    prisma.expense.findMany({
      where: { status: "ACTIVE", expenseDate: range },
      select: {
        id: true,
        expenseDate: true,
        description: true,
        vendor: true,
        qtyText: true,
        grossCents: true,
        vatRateBp: true,
        hasValidReceipt: true,
        businessUsePct: true,
        reclaimableVatCents: true,
        notes: true,
        category: { select: { nameEn: true } },
        paidBy: { select: { name: true } },
        unit: { select: { code: true } }
      },
      orderBy: [{ expenseDate: "asc" }, { id: "asc" }]
    }),
    prisma.payment.findMany({
      where: { status: "ACTIVE", date: range },
      select: {
        id: true,
        date: true,
        amountCents: true,
        changeCents: true,
        reference: true,
        note: true,
        entryId: true,
        invoiceId: true,
        saleId: true,
        method: { select: { name: true } },
        receivedBy: { select: { name: true } }
      },
      orderBy: [{ date: "asc" }, { id: "asc" }]
    }),
    prisma.cashHandover.findMany({
      where: { status: "ACTIVE", date: range },
      select: {
        id: true,
        date: true,
        amountCents: true,
        note: true,
        fromHolder: { select: { name: true } },
        toHolder: { select: { name: true } }
      },
      orderBy: [{ date: "asc" }, { id: "asc" }]
    }),
    prisma.invoice.findMany({
      where: { issueDate: range },
      select: {
        number: true,
        numberFormatted: true,
        issueDate: true,
        dueDate: true,
        status: true,
        totalNetCents: true,
        totalVatCents: true,
        totalGrossCents: true,
        paidCents: true,
        referenceNumber: true,
        customer: { select: { name: true } }
      },
      orderBy: [{ number: "asc" }]
    }),
    prisma.creditNote.findMany({
      where: { issueDate: range },
      select: {
        number: true,
        numberFormatted: true,
        issueDate: true,
        reason: true,
        totalNetCents: true,
        totalVatCents: true,
        totalGrossCents: true,
        restocked: true,
        invoice: { select: { numberFormatted: true } },
        sale: { select: { number: true } }
      },
      orderBy: [{ number: "asc" }]
    }),
    prisma.expense.aggregate({
      where: { status: "ACTIVE", expenseDate: null },
      _count: { _all: true },
      _sum: { grossCents: true, reclaimableVatCents: true }
    })
  ]);
  const wb = createWorkbook();
  addTableSheet(
    wb,
    "Entries",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Model", key: "model", width: 18 },
      { header: "Unit", key: "unit", width: 14 },
      { header: "Customer", key: "customer", width: 24 },
      { header: "Description", key: "description", width: 32 },
      { header: "VAT invoice", key: "vatInvoice", width: 11 },
      { header: "VAT %", key: "vatPct", width: 8 },
      { header: "Gross \u20AC", key: "gross", money: true },
      { header: "Discount \u20AC", key: "discount", money: true, width: 11 },
      { header: "VAT \u20AC", key: "vat", money: true },
      { header: "Net \u20AC", key: "net", money: true },
      { header: "Non-VAT \u20AC", key: "nonVat", money: true, width: 11 },
      { header: "Payment status", key: "paymentStatus", width: 14 },
      { header: "Method", key: "method", width: 14 },
      { header: "Received by", key: "receivedBy", width: 14 },
      { header: "Source", key: "source", width: 10 }
    ],
    entries.map((e) => ({
      date: iso2(e.entryDate),
      model: e.model.nameEn,
      unit: e.unit?.code ?? "",
      customer: e.customer?.name ?? e.customerName ?? "",
      description: e.description ?? "",
      vatInvoice: yesNo2(e.vatInvoice),
      vatPct: e.vatInvoice ? bpToPct(e.vatRateBp) : "",
      gross: e.grossCents,
      discount: e.discountCents,
      vat: e.vatCents,
      net: e.netCents,
      nonVat: e.vatInvoice ? 0 : e.grossCents,
      paymentStatus: e.paymentStatus,
      method: e.paymentMethod?.name ?? "",
      receivedBy: e.receivedBy?.name ?? "",
      source: e.source
    }))
  );
  addTableSheet(
    wb,
    "Expenses",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Category", key: "category", width: 20 },
      { header: "Description", key: "description", width: 32 },
      { header: "Vendor", key: "vendor", width: 20 },
      { header: "Qty", key: "qty", width: 10 },
      { header: "Gross \u20AC", key: "gross", money: true },
      { header: "VAT %", key: "vatPct", width: 8 },
      { header: "Valid receipt", key: "receipt", width: 12 },
      { header: "Business use %", key: "businessUse", width: 13 },
      { header: "Reclaimable VAT \u20AC", key: "reclaimable", money: true, width: 16 },
      { header: "Paid by", key: "paidBy", width: 14 },
      { header: "Unit", key: "unit", width: 14 },
      { header: "Notes", key: "notes", width: 24 }
    ],
    expenses.map((x) => ({
      date: x.expenseDate ? iso2(x.expenseDate) : "",
      category: x.category.nameEn,
      description: x.description,
      vendor: x.vendor ?? "",
      qty: x.qtyText ?? "",
      gross: x.grossCents ?? "",
      vatPct: bpToPct(x.vatRateBp),
      receipt: yesNo2(x.hasValidReceipt),
      businessUse: x.businessUsePct,
      reclaimable: x.reclaimableVatCents,
      paidBy: x.paidBy?.name ?? "",
      unit: x.unit?.code ?? "",
      notes: x.notes ?? ""
    }))
  );
  addTableSheet(
    wb,
    "Payments",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Amount \u20AC", key: "amount", money: true },
      { header: "Change \u20AC", key: "change", money: true, width: 10 },
      { header: "Method", key: "method", width: 14 },
      { header: "Received by", key: "receivedBy", width: 14 },
      { header: "Entry #", key: "entryId", width: 9 },
      { header: "Invoice #", key: "invoiceId", width: 10 },
      { header: "Sale #", key: "saleId", width: 9 },
      { header: "Reference", key: "reference", width: 18 },
      { header: "Note", key: "note", width: 24 }
    ],
    payments.map((p) => ({
      date: iso2(p.date),
      amount: p.amountCents,
      change: p.changeCents ?? "",
      method: p.method?.name ?? "",
      receivedBy: p.receivedBy.name,
      entryId: p.entryId ?? "",
      invoiceId: p.invoiceId ?? "",
      saleId: p.saleId ?? "",
      reference: p.reference ?? "",
      note: p.note ?? ""
    }))
  );
  addTableSheet(
    wb,
    "Handovers",
    [
      { header: "Date", key: "date", width: 12, date: true },
      { header: "From", key: "from", width: 20 },
      { header: "To", key: "to", width: 20 },
      { header: "Amount \u20AC", key: "amount", money: true },
      { header: "Note", key: "note", width: 32 }
    ],
    handovers.map((h) => ({
      date: iso2(h.date),
      from: h.fromHolder.name,
      to: h.toHolder.name,
      amount: h.amountCents,
      note: h.note ?? ""
    }))
  );
  addTableSheet(
    wb,
    "Invoices",
    [
      { header: "Number", key: "number", width: 12 },
      { header: "Issue date", key: "issueDate", width: 12, date: true },
      { header: "Due date", key: "dueDate", width: 12, date: true },
      { header: "Customer", key: "customer", width: 26 },
      { header: "Status", key: "status", width: 15 },
      { header: "Net \u20AC", key: "net", money: true },
      { header: "VAT \u20AC", key: "vat", money: true },
      { header: "Gross \u20AC", key: "gross", money: true },
      { header: "Paid \u20AC", key: "paid", money: true },
      { header: "Reference", key: "reference", width: 16 }
    ],
    invoices.map((i) => ({
      number: i.numberFormatted,
      issueDate: iso2(i.issueDate),
      dueDate: iso2(i.dueDate),
      customer: i.customer.name,
      status: i.status,
      net: i.totalNetCents,
      vat: i.totalVatCents,
      gross: i.totalGrossCents,
      paid: i.paidCents,
      reference: i.referenceNumber
    }))
  );
  addTableSheet(
    wb,
    "CreditNotes",
    [
      { header: "Number", key: "number", width: 14 },
      { header: "Date", key: "date", width: 12, date: true },
      { header: "Invoice", key: "invoice", width: 12 },
      { header: "Receipt", key: "receipt", width: 12 },
      { header: "Reason", key: "reason", width: 30 },
      { header: "Net \u20AC", key: "net", money: true },
      { header: "VAT \u20AC", key: "vat", money: true },
      { header: "Gross \u20AC", key: "gross", money: true },
      { header: "Restocked", key: "restocked", width: 10 }
    ],
    creditNotes.map((c) => ({
      number: c.numberFormatted,
      date: iso2(c.issueDate),
      invoice: c.invoice?.numberFormatted ?? "",
      receipt: c.sale?.number ?? "",
      reason: c.reason,
      net: c.totalNetCents,
      vat: c.totalVatCents,
      gross: c.totalGrossCents,
      restocked: yesNo2(c.restocked)
    }))
  );
  let collectedCents = 0;
  let nonVatIncomeCents = 0;
  let withVatCount = 0;
  const perRate = /* @__PURE__ */ new Map();
  for (const e of entries) {
    if (e.vatInvoice) {
      collectedCents += e.vatCents;
      withVatCount += 1;
      const bucket = perRate.get(e.vatRateBp) ?? { grossCents: 0, vatCents: 0, count: 0 };
      bucket.grossCents += e.grossCents;
      bucket.vatCents += e.vatCents;
      bucket.count += 1;
      perRate.set(e.vatRateBp, bucket);
    } else {
      nonVatIncomeCents += e.grossCents;
    }
  }
  let reclaimableCents = 0;
  for (const x of expenses) reclaimableCents += x.reclaimableVatCents;
  const payableCents = vatPayable(collectedCents, reclaimableCents);
  const undatedCount = undated._count._all;
  addTableSheet(
    wb,
    "VAT summary",
    [
      { header: "Item", key: "item", width: 46 },
      { header: "Amount \u20AC", key: "amount", money: true, width: 14 },
      { header: "Info", key: "info", width: 40 }
    ],
    [
      { item: "Period", amount: "", info: `${from} \u2014 ${to}` },
      { item: "VAT collected (output VAT)", amount: collectedCents, info: `${withVatCount} entries with VAT invoice` },
      ...[...perRate.entries()].sort((a, b) => b[0] - a[0]).map(([rateBp, r]) => ({
        item: `\u2014 collected at ${bpToPct(rateBp)} %`,
        amount: r.vatCents,
        info: `${r.count} entries, gross ${formatEUR(r.grossCents, "fi")}`
      })),
      { item: "VAT reclaimable (input VAT)", amount: reclaimableCents, info: `${expenses.length} expense lines` },
      { item: "VAT payable (negative = refund due)", amount: payableCents, info: "collected \u2212 reclaimable" },
      {
        item: "Non-VAT income (no VAT invoice issued)",
        amount: nonVatIncomeCents,
        info: `${entries.length - withVatCount} entries`
      },
      ...undatedCount > 0 ? [
        {
          item: "Undated expenses (excluded from this month)",
          amount: undated._sum.grossCents ?? 0,
          info: `${undatedCount} rows, reclaimable VAT ${formatEUR(undated._sum.reclaimableVatCents ?? 0, "fi")}`
        }
      ] : []
    ]
  );
  return {
    buffer: await workbookBuffer(wb),
    from,
    to,
    counts: {
      entries: entries.length,
      expenses: expenses.length,
      payments: payments.length,
      handovers: handovers.length,
      invoices: invoices.length,
      creditNotes: creditNotes.length
    }
  };
}

// src/modules/reports/router.ts
var reportsRouter = Router21();
var anyRole = requireAuth();
var noStaff = requireAuth("ADMIN", "ACCOUNTANT");
var isoDate14 = z20.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine((v) => parseFlexibleDate(v) === v, "Not a real calendar date");
var formatParam = z20.enum(["pdf", "xlsx"]).optional();
var rangeCheck2 = {
  check: (q) => compareISO(q.from, q.to) <= 0,
  opts: { message: '"from" must not be after "to"', path: ["from"] }
};
var RangeQuery = z20.object({ from: isoDate14, to: isoDate14, format: formatParam }).refine(rangeCheck2.check, rangeCheck2.opts);
var SalesQuery = z20.object({
  groupBy: z20.enum(["model", "unit", "customer", "product", "receivedBy"]).default("model"),
  from: isoDate14,
  to: isoDate14,
  format: formatParam
}).refine(rangeCheck2.check, rangeCheck2.opts);
var PnlQuery = z20.object({ from: isoDate14, to: isoDate14, modelId: z20.coerce.number().int().positive().optional(), format: formatParam }).refine(rangeCheck2.check, rangeCheck2.opts);
var FormatOnlyQuery = z20.object({ format: formatParam });
var MonthQuery = z20.object({
  month: z20.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM")
});
function sendPdf(res, fileName) {
  return (buf) => {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.send(buf);
  };
}
async function exportFile(res, report, format, baseName, params, build) {
  await audit("EXPORT", "reports", report, void 0, { ...params, format });
  const buf = await build();
  if (format === "xlsx") sendXlsx(res, `${baseName}.xlsx`)(buf);
  else sendPdf(res, `${baseName}.pdf`)(buf);
}
reportsRouter.get("/sales", anyRole, validate({ query: SalesQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const report = await salesReport(q.groupBy, q.from, q.to);
    if (!q.format) {
      res.json(report);
      return;
    }
    await exportFile(
      res,
      "sales",
      q.format,
      `sales-by-${q.groupBy}-${q.from}-${q.to}`,
      { groupBy: q.groupBy, from: q.from, to: q.to, rows: report.rows.length },
      () => q.format === "xlsx" ? salesXlsx(report) : salesPdf(report)
    );
  } catch (err2) {
    next(err2);
  }
});
reportsRouter.get("/pnl", anyRole, validate({ query: PnlQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const report = await pnlReport(q.from, q.to, q.modelId);
    if (!q.format) {
      res.json(report);
      return;
    }
    await exportFile(
      res,
      "pnl",
      q.format,
      `pnl-${q.from}-${q.to}`,
      { from: q.from, to: q.to, modelId: q.modelId ?? null, netProfitCents: report.netProfitCents },
      () => q.format === "xlsx" ? pnlXlsx(report) : pnlPdf(report)
    );
  } catch (err2) {
    next(err2);
  }
});
reportsRouter.get("/discounts", anyRole, validate({ query: RangeQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const report = await discountsReport(q.from, q.to);
    if (!q.format) {
      res.json(report);
      return;
    }
    await exportFile(
      res,
      "discounts",
      q.format,
      `discounts-${q.from}-${q.to}`,
      { from: q.from, to: q.to, count: report.count, totalCents: report.totalCents },
      () => q.format === "xlsx" ? discountsXlsx(report) : discountsPdf(report)
    );
  } catch (err2) {
    next(err2);
  }
});
reportsRouter.get("/outstanding", anyRole, validate({ query: FormatOnlyQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const report = await outstandingReport();
    if (!q.format) {
      res.json(report);
      return;
    }
    const asOf = todayInHelsinki();
    await exportFile(
      res,
      "outstanding",
      q.format,
      `outstanding-${asOf}`,
      { asOf, customers: report.rows.length, totalCents: report.totalCents },
      () => q.format === "xlsx" ? outstandingXlsx(report) : outstandingPdf(report, asOf)
    );
  } catch (err2) {
    next(err2);
  }
});
reportsRouter.get("/inventory", anyRole, validate({ query: FormatOnlyQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const report = await inventoryReport();
    if (!q.format) {
      res.json(report);
      return;
    }
    const asOf = todayInHelsinki();
    await exportFile(
      res,
      "inventory",
      q.format,
      `inventory-${asOf}`,
      { asOf, products: report.totals.products, valueCents: report.totals.valueCents },
      () => q.format === "xlsx" ? inventoryXlsx(report) : inventoryPdf(report, asOf)
    );
  } catch (err2) {
    next(err2);
  }
});
reportsRouter.get("/cash-ledger", noStaff, validate({ query: RangeQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const report = await cashLedgerReport(q.from, q.to);
    if (!q.format) {
      res.json(report);
      return;
    }
    await exportFile(
      res,
      "cash-ledger",
      q.format,
      `cash-ledger-${q.from}-${q.to}`,
      { from: q.from, to: q.to, handovers: report.handovers.length },
      () => q.format === "xlsx" ? cashLedgerXlsx(report) : cashLedgerPdf(report)
    );
  } catch (err2) {
    next(err2);
  }
});
reportsRouter.get("/zreports", anyRole, validate({ query: RangeQuery }), async (req, res, next) => {
  try {
    const q = req.query;
    const report = await zReportsReport(q.from, q.to);
    if (!q.format) {
      res.json(report);
      return;
    }
    await exportFile(
      res,
      "zreports",
      q.format,
      `zreports-${q.from}-${q.to}`,
      { from: q.from, to: q.to, days: report.rows.length, salesCount: report.totals.salesCount },
      () => q.format === "xlsx" ? zreportsXlsx(report) : zreportsPdf(report)
    );
  } catch (err2) {
    next(err2);
  }
});
reportsRouter.get("/accountant-pack", noStaff, validate({ query: MonthQuery }), async (req, res, next) => {
  try {
    const { month } = req.query;
    const pack = await buildAccountantPack(month);
    await audit("EXPORT", "reports", "accountant-pack", void 0, {
      month,
      from: pack.from,
      to: pack.to,
      format: "xlsx",
      ...pack.counts
    });
    sendXlsx(res, `accountant-${month}.xlsx`)(pack.buffer);
  } catch (err2) {
    next(err2);
  }
});

// src/modules/whatsapp/router.ts
init_db();
init_env();
init_errors();
init_logger();
import crypto4 from "node:crypto";
import { Router as Router22 } from "express";
init_audit();

// src/modules/whatsapp/schemas.ts
import { z as z21 } from "zod";
var idParam8 = z21.object({ id: z21.coerce.number().int().positive() });
var isoDate15 = z21.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
var InboxQuery = z21.object({
  status: z21.enum(["RECEIVED", "SAVED", "REJECTED", "ERROR", "UNDONE"]).optional(),
  from: isoDate15.optional(),
  to: isoDate15.optional(),
  page: z21.coerce.number().int().min(1).default(1),
  pageSize: z21.coerce.number().int().min(1).max(200).default(50)
});
var RejectSchema = z21.object({ reason: z21.string().min(1).max(500) });
var SimulateSchema = z21.object({
  from: z21.string().trim().regex(/^\+?[0-9]{5,15}$/, "Use an E.164 phone number like +358401234567"),
  text: z21.string().min(1).max(4096)
});

// src/modules/whatsapp/router.ts
init_service4();
var whatsappRouter = Router22();
whatsappRouter.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  if (mode === "subscribe" && typeof token === "string" && token === env.WHATSAPP_VERIFY_TOKEN) {
    res.status(200).send(typeof challenge === "string" ? challenge : "");
    return;
  }
  res.sendStatus(403);
});
function verifySignature(req) {
  if (!env.WHATSAPP_APP_SECRET) {
    return env.NODE_ENV !== "production";
  }
  const header = req.headers["x-hub-signature-256"];
  if (typeof header !== "string" || header === "") return false;
  const rawBody = req.rawBody ?? Buffer.alloc(0);
  const expected = "sha256=" + crypto4.createHmac("sha256", env.WHATSAPP_APP_SECRET).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(header);
  return a.length === b.length && crypto4.timingSafeEqual(a, b);
}
whatsappRouter.post("/webhook", async (req, res) => {
  try {
    if (!verifySignature(req)) {
      logger.warn({ ip: req.ip }, "whatsapp webhook: invalid signature");
      res.sendStatus(403);
      return;
    }
    await ingestWebhookPayload(req.body);
    res.sendStatus(200);
  } catch (err2) {
    logger.error({ err: err2 }, "whatsapp webhook failed");
    res.sendStatus(200);
  }
});
whatsappRouter.get(
  "/inbox",
  requireAuth("ADMIN"),
  validate({ query: InboxQuery }),
  async (req, res, next) => {
    try {
      const { status, from, to, page, pageSize } = req.query;
      const where = {};
      if (status) where.status = status;
      if (from || to) {
        where.receivedAt = {
          ...from ? { gte: /* @__PURE__ */ new Date(`${from}T00:00:00Z`) } : {},
          ...to ? { lte: /* @__PURE__ */ new Date(`${to}T23:59:59.999Z`) } : {}
        };
      }
      const [total, rows] = await Promise.all([
        prisma.whatsAppMessage.count({ where }),
        prisma.whatsAppMessage.findMany({
          where,
          orderBy: { receivedAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          include: { entry: { include: inboxEntryInclude } }
        })
      ]);
      const expenseIds = rows.map((r) => r.expenseId).filter((id) => id !== null);
      const expenses = expenseIds.length ? await prisma.expense.findMany({
        where: { id: { in: expenseIds } },
        include: inboxExpenseInclude
      }) : [];
      const expenseById = new Map(expenses.map((e) => [e.id, e]));
      res.json({
        messages: rows.map(
          (r) => serializeMessage(r, r.expenseId !== null ? expenseById.get(r.expenseId) ?? null : null)
        ),
        total,
        page,
        pageSize
      });
    } catch (err2) {
      next(err2);
    }
  }
);
whatsappRouter.post(
  "/:id/reject",
  requireAuth("ADMIN"),
  validate({ params: idParam8, body: RejectSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const before = await prisma.whatsAppMessage.findUnique({ where: { id } });
      if (!before) throw notFound("WhatsApp message");
      if (before.status === "REJECTED") {
        throw conflict("ALREADY_REJECTED", "Message is already rejected");
      }
      const result = await prisma.$transaction(async (tx) => {
        const voided = await voidLinkedRecords(tx, before, reason);
        await tx.entry.updateMany({
          where: { whatsappMessageId: id },
          data: { whatsappMessageId: null }
        });
        const message = await tx.whatsAppMessage.update({
          where: { id },
          data: { status: "REJECTED", errorText: reason, processedAt: before.processedAt ?? /* @__PURE__ */ new Date() }
        });
        return { voided, message };
      });
      if (result.voided.entryId !== null) {
        await audit("VOID", "entries", result.voided.entryId, void 0, { reason });
      }
      if (result.voided.expenseId !== null) {
        await audit("VOID", "expenses", result.voided.expenseId, void 0, { reason });
      }
      for (const invId of result.voided.voidedInvestmentIds) {
        await audit("VOID", "investments", invId, void 0, { reason });
      }
      await audit("UPDATE", "whatsapp_messages", id, before, result.message);
      res.json({ message: serializeMessage(result.message) });
    } catch (err2) {
      next(err2);
    }
  }
);
whatsappRouter.post(
  "/:id/reparse",
  requireAuth("ADMIN"),
  validate({ params: idParam8 }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const before = await prisma.whatsAppMessage.findUnique({ where: { id } });
      if (!before) throw notFound("WhatsApp message");
      if (before.status !== "ERROR" && before.status !== "REJECTED") {
        throw conflict(
          "NOT_REPARSABLE",
          "Only messages in ERROR or REJECTED status can be re-parsed"
        );
      }
      const result = await runPipeline(id, { sendReply: true });
      const message = await prisma.whatsAppMessage.findUnique({
        where: { id },
        include: { entry: { include: inboxEntryInclude } }
      });
      const expense = message && message.expenseId !== null ? await prisma.expense.findUnique({
        where: { id: message.expenseId },
        include: inboxExpenseInclude
      }) : null;
      res.json({
        message: message ? serializeMessage(message, expense) : null,
        reply: result.reply,
        status: result.status
      });
    } catch (err2) {
      next(err2);
    }
  }
);
whatsappRouter.post(
  "/simulate",
  requireAuth("ADMIN"),
  validate({ body: SimulateSchema }),
  async (req, res, next) => {
    try {
      const { from, text: text2 } = req.body;
      const row = await prisma.whatsAppMessage.create({
        data: {
          waMessageId: `sim-${crypto4.randomUUID()}`,
          senderPhone: from,
          senderName: `Simulated by ${req.user.name}`,
          rawText: text2
        }
      });
      await audit("CREATE", "whatsapp_messages", row.id, void 0, row);
      const result = await runPipeline(row.id, { sendReply: false });
      res.json({
        reply: result.reply,
        status: result.status,
        ...result.entryId !== void 0 ? { entryId: result.entryId } : {},
        ...result.expenseId !== void 0 ? { expenseId: result.expenseId } : {}
      });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/sheets/router.ts
init_db();
init_errors();
import { Router as Router23 } from "express";
init_audit();
init_service3();
var sheetsRouter = Router23();
sheetsRouter.use(requireAuth("ADMIN"));
sheetsRouter.post("/sync", async (_req, res, next) => {
  try {
    const problem = await sheetsConfigProblem();
    if (problem) {
      throw badRequest("NOT_CONFIGURED", `Google Sheets sync is not configured: ${problem}`);
    }
    const log = await runSheetsSync();
    await audit("EXPORT", "sync_log", log.id, void 0, {
      target: SHEETS_TARGET,
      status: log.status,
      rowsSynced: log.rowsSynced
    });
    res.json({ log: serializeSyncLog(log) });
  } catch (err2) {
    if (err2 instanceof AppError) {
      next(err2);
    } else {
      next(
        new AppError(
          502,
          "SYNC_FAILED",
          err2 instanceof Error ? err2.message : "Google Sheets sync failed"
        )
      );
    }
  }
});
sheetsRouter.get("/status", async (_req, res, next) => {
  try {
    const [problem, lastOkLog, lastErrorLog, logs] = await Promise.all([
      sheetsConfigProblem(),
      prisma.syncLog.findFirst({
        where: { target: SHEETS_TARGET, status: "OK" },
        orderBy: { startedAt: "desc" }
      }),
      prisma.syncLog.findFirst({
        where: { target: SHEETS_TARGET, status: "ERROR" },
        orderBy: { startedAt: "desc" }
      }),
      prisma.syncLog.findMany({
        where: { target: SHEETS_TARGET },
        orderBy: { startedAt: "desc" },
        take: 10
      })
    ]);
    res.json({
      configured: problem === null,
      configProblem: problem,
      lastOk: lastOkLog ? (lastOkLog.finishedAt ?? lastOkLog.startedAt).toISOString() : null,
      lastError: lastErrorLog?.error ?? null,
      lastErrorAt: lastErrorLog ? (lastErrorLog.finishedAt ?? lastErrorLog.startedAt).toISOString() : null,
      logs: logs.map(serializeSyncLog)
    });
  } catch (err2) {
    next(err2);
  }
});

// src/modules/claims/router.ts
init_src();
init_db();
init_errors();
import { Router as Router24 } from "express";
import { z as z22 } from "zod";
init_audit();
init_context();
var claimsRouter = Router24();
claimsRouter.use(requireAuth("ADMIN", "STAFF", "ACCOUNTANT"));
var CLAIM_STATUSES = ["OPEN", "SUBMITTED", "APPROVED", "REJECTED", "PAID"];
var DECIDED_STATUSES = /* @__PURE__ */ new Set(["APPROVED", "REJECTED", "PAID"]);
var isoDate16 = z22.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
var idParam9 = z22.object({ id: z22.coerce.number().int().positive() });
var claimInclude = {
  customer: {
    select: { id: true, type: true, name: true, businessId: true, email: true, language: true }
  },
  unit: {
    select: { id: true, code: true, brand: true, modelName: true, category: true, status: true }
  },
  product: { select: { id: true, sku: true, nameEn: true, nameFi: true, brand: true } },
  attachments: {
    select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true }
  }
};
var dateOut = (d) => d ? d.toISOString().slice(0, 10) : null;
function serializeClaim(claim) {
  return {
    ...claim,
    submittedAt: dateOut(claim.submittedAt),
    decidedAt: dateOut(claim.decidedAt)
  };
}
async function assertClaimRefs(refs) {
  if (refs.customerId != null) {
    const customer = await prisma.customer.findUnique({ where: { id: refs.customerId } });
    if (!customer) throw badRequest("BAD_CUSTOMER", "Customer not found");
  }
  if (refs.unitId != null) {
    const unit = await prisma.unit.findUnique({ where: { id: refs.unitId } });
    if (!unit) throw badRequest("BAD_UNIT", "Unit not found");
  }
  if (refs.productId != null) {
    const product = await prisma.product.findUnique({ where: { id: refs.productId } });
    if (!product) throw badRequest("BAD_PRODUCT", "Product not found");
  }
}
var ListQuery2 = z22.object({
  status: z22.enum(CLAIM_STATUSES).optional(),
  q: z22.string().trim().min(1).max(200).optional(),
  page: z22.coerce.number().int().min(1).default(1),
  pageSize: z22.coerce.number().int().min(1).max(200).default(50)
});
claimsRouter.get("/", validate({ query: ListQuery2 }), async (req, res, next) => {
  try {
    const { status, q, page, pageSize } = req.query;
    const where = {};
    if (status) where.status = status;
    if (q) {
      where.OR = [
        { caseNumber: { contains: q } },
        { company: { contains: q } },
        { description: { contains: q } }
      ];
    }
    const [claims, total] = await Promise.all([
      prisma.warrantyClaim.findMany({
        where,
        include: claimInclude,
        orderBy: { id: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.warrantyClaim.count({ where })
    ]);
    res.json({ claims: claims.map(serializeClaim), total, page, pageSize });
  } catch (err2) {
    next(err2);
  }
});
claimsRouter.get("/:id", validate({ params: idParam9 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const claim = await prisma.warrantyClaim.findUnique({ where: { id }, include: claimInclude });
    if (!claim) throw notFound("Claim");
    res.json({ claim: serializeClaim(claim) });
  } catch (err2) {
    next(err2);
  }
});
var ClaimCreateSchema = z22.object({
  company: z22.string().trim().min(1).max(200),
  description: z22.string().trim().min(1).max(4e3),
  customerId: z22.number().int().positive().nullish(),
  unitId: z22.number().int().positive().nullish(),
  productId: z22.number().int().positive().nullish(),
  claimedCents: z22.number().int().min(0).nullish(),
  submittedAt: isoDate16.nullish(),
  notes: z22.string().max(4e3).nullish(),
  status: z22.enum(CLAIM_STATUSES).default("OPEN")
});
claimsRouter.post(
  "/",
  requireAuth("ADMIN", "STAFF"),
  validate({ body: ClaimCreateSchema }),
  async (req, res, next) => {
    try {
      const body = req.body;
      await assertClaimRefs(body);
      const year = todayInHelsinki().slice(0, 4);
      const claim = await prisma.$transaction(async (tx) => {
        const n = await nextNumber(tx, "CLAIM");
        return tx.warrantyClaim.create({
          data: {
            caseNumber: `WC-${year}-${String(n).padStart(4, "0")}`,
            company: body.company,
            description: body.description,
            customerId: body.customerId ?? null,
            unitId: body.unitId ?? null,
            productId: body.productId ?? null,
            claimedCents: body.claimedCents ?? null,
            submittedAt: body.submittedAt ? /* @__PURE__ */ new Date(`${body.submittedAt}T00:00:00Z`) : null,
            notes: body.notes ?? null,
            status: body.status,
            createdById: currentUserId() ?? null
          },
          include: claimInclude
        });
      });
      await audit("CREATE", "warranty_claims", claim.id, void 0, claim);
      res.status(201).json({ claim: serializeClaim(claim) });
    } catch (err2) {
      next(err2);
    }
  }
);
var ClaimUpdateSchema = z22.object({
  company: z22.string().trim().min(1).max(200).optional(),
  description: z22.string().trim().min(1).max(4e3).optional(),
  customerId: z22.number().int().positive().nullish(),
  unitId: z22.number().int().positive().nullish(),
  productId: z22.number().int().positive().nullish(),
  claimedCents: z22.number().int().min(0).nullish(),
  approvedCents: z22.number().int().min(0).nullish(),
  submittedAt: isoDate16.nullish(),
  decidedAt: isoDate16.nullish(),
  notes: z22.string().max(4e3).nullish()
});
claimsRouter.put(
  "/:id",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: idParam9, body: ClaimUpdateSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await prisma.warrantyClaim.findUnique({ where: { id } });
      if (!before) throw notFound("Claim");
      await assertClaimRefs(body);
      const data = {};
      if (body.company !== void 0) data.company = body.company;
      if (body.description !== void 0) data.description = body.description;
      if (body.customerId !== void 0) data.customerId = body.customerId;
      if (body.unitId !== void 0) data.unitId = body.unitId;
      if (body.productId !== void 0) data.productId = body.productId;
      if (body.claimedCents !== void 0) data.claimedCents = body.claimedCents;
      if (body.approvedCents !== void 0) data.approvedCents = body.approvedCents;
      if (body.submittedAt !== void 0) {
        data.submittedAt = body.submittedAt ? /* @__PURE__ */ new Date(`${body.submittedAt}T00:00:00Z`) : null;
      }
      if (body.decidedAt !== void 0) {
        data.decidedAt = body.decidedAt ? /* @__PURE__ */ new Date(`${body.decidedAt}T00:00:00Z`) : null;
      }
      if (body.notes !== void 0) data.notes = body.notes;
      const claim = await prisma.warrantyClaim.update({ where: { id }, data, include: claimInclude });
      await audit("UPDATE", "warranty_claims", id, before, claim);
      res.json({ claim: serializeClaim(claim) });
    } catch (err2) {
      next(err2);
    }
  }
);
var StatusSchema = z22.object({
  status: z22.enum(CLAIM_STATUSES),
  approvedCents: z22.number().int().min(0).nullish(),
  decidedAt: isoDate16.optional()
});
claimsRouter.post(
  "/:id/status",
  requireAuth("ADMIN", "STAFF"),
  validate({ params: idParam9, body: StatusSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await prisma.warrantyClaim.findUnique({ where: { id } });
      if (!before) throw notFound("Claim");
      const data = { status: body.status };
      if (body.approvedCents !== void 0) data.approvedCents = body.approvedCents;
      if (body.decidedAt) {
        data.decidedAt = /* @__PURE__ */ new Date(`${body.decidedAt}T00:00:00Z`);
      } else if (DECIDED_STATUSES.has(body.status) && !before.decidedAt) {
        data.decidedAt = /* @__PURE__ */ new Date(`${todayInHelsinki()}T00:00:00Z`);
      }
      const claim = await prisma.warrantyClaim.update({ where: { id }, data, include: claimInclude });
      await audit("UPDATE", "warranty_claims", id, before, claim);
      res.json({ claim: serializeClaim(claim) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/contracts/router.ts
init_db();
init_errors();
import { Router as Router25 } from "express";
import { z as z23 } from "zod";
import { Prisma as Prisma6 } from "@prisma/client";
init_audit();
init_context();

// src/modules/contracts/service.ts
init_src();
init_db();
init_errors();
init_audit();
init_entries();
init_settings();
init_context();
var isoOut = (d) => d.toISOString().slice(0, 10);
function buildJobLine(job, vatRateBp, sortOrder) {
  const hours = job.hours === null ? null : Number(job.hours);
  let qty = 1;
  let unitPriceCents = job.amountCents;
  if (hours !== null && hours > 0) {
    const perHour = roundHalfAwayFromZero(job.amountCents / hours);
    if (roundHalfAwayFromZero(perHour * hours) === job.amountCents) {
      qty = hours;
      unitPriceCents = perHour;
    }
  }
  const split = splitGross(job.amountCents, vatRateBp);
  return {
    description: `${isoOut(job.date)} ${job.vehicleRef} \u2014 ${job.description}`,
    qty,
    unitPriceCents,
    discountCents: 0,
    vatRateBp,
    lineGrossCents: split.grossCents,
    lineVatCents: split.vatCents,
    lineNetCents: split.netCents,
    isLabour: hours !== null,
    sortOrder
  };
}
var invoiceInclude = {
  lines: { orderBy: { sortOrder: "asc" } },
  customer: {
    select: { id: true, type: true, name: true, businessId: true, email: true, language: true }
  },
  model: { select: { id: true, code: true, nameEn: true, nameFi: true } }
};
function serializeInvoice2(invoice) {
  return {
    ...invoice,
    issueDate: isoOut(invoice.issueDate),
    deliveryDate: invoice.deliveryDate ? isoOut(invoice.deliveryDate) : null,
    dueDate: isoOut(invoice.dueDate),
    lines: invoice.lines.map((line) => ({ ...line, qty: Number(line.qty) }))
  };
}
async function invoiceMonthForContract(contractId, month) {
  const contract = await prisma.contract.findUnique({
    where: { id: contractId },
    include: { customer: true }
  });
  if (!contract) throw notFound("Contract");
  const monthStart = `${month}-01`;
  const nextMonthStart = addMonths(monthStart, 1);
  const jobs = await prisma.contractJob.findMany({
    where: {
      contractId,
      invoiceId: null,
      date: {
        gte: /* @__PURE__ */ new Date(`${monthStart}T00:00:00Z`),
        lt: /* @__PURE__ */ new Date(`${nextMonthStart}T00:00:00Z`)
      }
    },
    orderBy: [{ date: "asc" }, { id: "asc" }]
  });
  if (jobs.length === 0) {
    throw conflict("NO_JOBS", `No uninvoiced contract jobs found for ${month}`);
  }
  const model = await prisma.businessModel.findUnique({ where: { code: "CONTRACT" } });
  if (!model) {
    throw new AppError(500, "CONTRACT_MODEL_MISSING", "Business model CONTRACT is not seeded");
  }
  const today = todayInHelsinki();
  const vatRateBp = await vatRateOn(today);
  const termsDays = (await getSetting("invoice", {})).termsDaysDefault ?? 14;
  const dueDate = addDays(today, termsDays);
  const lines = jobs.map((job, index) => buildJobLine(job, vatRateBp, index));
  const totalGrossCents = lines.reduce((sum, line) => sum + line.lineGrossCents, 0);
  const totalVatCents = lines.reduce((sum, line) => sum + line.lineVatCents, 0);
  const totalNetCents = totalGrossCents - totalVatCents;
  const jobIds = jobs.map((job) => job.id);
  const { invoice, modelActivated } = await prisma.$transaction(async (tx) => {
    let activated = false;
    if (!model.active) {
      await tx.businessModel.update({ where: { id: model.id }, data: { active: true } });
      activated = true;
    }
    const number = await nextNumber(tx, "INVOICE");
    const created = await tx.invoice.create({
      data: {
        number,
        numberFormatted: `${today.slice(0, 4)}-${String(number).padStart(4, "0")}`,
        customerId: contract.customerId,
        modelId: model.id,
        language: contract.customer.language,
        issueDate: /* @__PURE__ */ new Date(`${today}T00:00:00Z`),
        dueDate: /* @__PURE__ */ new Date(`${dueDate}T00:00:00Z`),
        termsDays,
        periodText: month,
        referenceNumber: makeFinnishReference(number),
        status: "DRAFT",
        // contract job amounts are recorded VAT-inclusive, so their lines stay VAT-inclusive
        pricesExclVat: false,
        totalGrossCents,
        totalVatCents,
        totalNetCents,
        notes: `Contract: ${contract.name}`,
        createdById: currentUserId() ?? null,
        lines: { create: lines }
      },
      include: invoiceInclude
    });
    await tx.contractJob.updateMany({
      where: { id: { in: jobIds } },
      data: { invoiceId: created.id, invoicedAt: /* @__PURE__ */ new Date() }
    });
    return { invoice: created, modelActivated: activated };
  });
  await audit("CREATE", "invoices", invoice.id, void 0, {
    ...invoice,
    createdFrom: { contractId, month, jobIds }
  });
  await audit("UPDATE", "contract_jobs", null, { jobIds, invoiceId: null }, {
    jobIds,
    invoiceId: invoice.id,
    month
  });
  if (modelActivated) {
    await audit("UPDATE", "models", model.id, { active: false }, { active: true });
  }
  return invoice;
}

// src/modules/contracts/router.ts
var contractsRouter = Router25();
contractsRouter.use(requireAuth("ADMIN", "ACCOUNTANT"));
var isoDate17 = z23.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
var idParam10 = z23.object({ id: z23.coerce.number().int().positive() });
var jobParams = z23.object({
  id: z23.coerce.number().int().positive(),
  jobId: z23.coerce.number().int().positive()
});
var customerSelect = {
  select: { id: true, type: true, name: true, businessId: true, email: true, language: true }
};
function serializeContract(contract) {
  const { _count, ...rest } = contract;
  return {
    ...rest,
    startDate: isoOut(contract.startDate),
    endDate: contract.endDate ? isoOut(contract.endDate) : null,
    jobCount: _count.jobs
  };
}
function serializeJob(job) {
  return {
    ...job,
    date: isoOut(job.date),
    hours: job.hours === null ? null : Number(job.hours),
    invoicedAt: job.invoicedAt ? job.invoicedAt.toISOString() : null
  };
}
async function assertBusinessCustomer(customerId) {
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) throw badRequest("BAD_CUSTOMER", "Customer not found");
  if (customer.type !== "BUSINESS") {
    throw badRequest("NOT_BUSINESS", "Contracts can only be made with business customers");
  }
}
function assertPeriod(startDate, endDate) {
  if (endDate && endDate < startDate) {
    throw badRequest("BAD_PERIOD", "Contract end date is before its start date");
  }
}
var ListQuery3 = z23.object({
  q: z23.string().trim().min(1).max(200).optional(),
  customerId: z23.coerce.number().int().positive().optional(),
  active: z23.enum(["true", "false"]).transform((v) => v === "true").optional(),
  page: z23.coerce.number().int().min(1).default(1),
  pageSize: z23.coerce.number().int().min(1).max(200).default(50)
});
contractsRouter.get("/", validate({ query: ListQuery3 }), async (req, res, next) => {
  try {
    const { q, customerId, active, page, pageSize } = req.query;
    const where = {};
    if (customerId) where.customerId = customerId;
    if (active !== void 0) where.active = active;
    if (q) {
      where.OR = [
        { name: { contains: q } },
        { customer: { name: { contains: q } } }
      ];
    }
    const [contracts, total] = await Promise.all([
      prisma.contract.findMany({
        where,
        include: { customer: customerSelect, _count: { select: { jobs: true } } },
        orderBy: { id: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.contract.count({ where })
    ]);
    res.json({ contracts: contracts.map(serializeContract), total, page, pageSize });
  } catch (err2) {
    next(err2);
  }
});
contractsRouter.get("/:id", validate({ params: idParam10 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const contract = await prisma.contract.findUnique({
      where: { id },
      include: { customer: customerSelect, _count: { select: { jobs: true } } }
    });
    if (!contract) throw notFound("Contract");
    const [recentJobs, uninvoiced] = await Promise.all([
      prisma.contractJob.findMany({
        where: { contractId: id },
        orderBy: [{ date: "desc" }, { id: "desc" }],
        take: 20
      }),
      prisma.contractJob.aggregate({
        where: { contractId: id, invoiceId: null },
        _sum: { amountCents: true },
        _count: true
      })
    ]);
    res.json({
      contract: {
        ...serializeContract(contract),
        jobs: recentJobs.map(serializeJob),
        uninvoicedCents: uninvoiced._sum.amountCents ?? 0,
        uninvoicedJobCount: uninvoiced._count
      }
    });
  } catch (err2) {
    next(err2);
  }
});
var ContractCreateSchema = z23.object({
  customerId: z23.number().int().positive(),
  name: z23.string().trim().min(1).max(200),
  terms: z23.string().max(1e4).nullish(),
  ratesJson: z23.record(z23.number().int().min(0)).nullish(),
  startDate: isoDate17,
  endDate: isoDate17.nullish(),
  active: z23.boolean().default(true)
});
contractsRouter.post(
  "/",
  requireAuth("ADMIN"),
  validate({ body: ContractCreateSchema }),
  async (req, res, next) => {
    try {
      const body = req.body;
      await assertBusinessCustomer(body.customerId);
      assertPeriod(body.startDate, body.endDate);
      const contract = await prisma.contract.create({
        data: {
          customerId: body.customerId,
          name: body.name,
          terms: body.terms ?? null,
          ratesJson: body.ratesJson == null ? Prisma6.DbNull : body.ratesJson,
          startDate: /* @__PURE__ */ new Date(`${body.startDate}T00:00:00Z`),
          endDate: body.endDate ? /* @__PURE__ */ new Date(`${body.endDate}T00:00:00Z`) : null,
          active: body.active
        },
        include: { customer: customerSelect, _count: { select: { jobs: true } } }
      });
      await audit("CREATE", "contracts", contract.id, void 0, contract);
      res.status(201).json({ contract: serializeContract(contract) });
    } catch (err2) {
      next(err2);
    }
  }
);
var ContractUpdateSchema = ContractCreateSchema.partial();
contractsRouter.put(
  "/:id",
  requireAuth("ADMIN"),
  validate({ params: idParam10, body: ContractUpdateSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const before = await prisma.contract.findUnique({ where: { id } });
      if (!before) throw notFound("Contract");
      if (body.customerId !== void 0) await assertBusinessCustomer(body.customerId);
      const startDate = body.startDate ?? isoOut(before.startDate);
      const endDate = body.endDate !== void 0 ? body.endDate : before.endDate ? isoOut(before.endDate) : null;
      assertPeriod(startDate, endDate);
      const data = {};
      if (body.customerId !== void 0) data.customerId = body.customerId;
      if (body.name !== void 0) data.name = body.name;
      if (body.terms !== void 0) data.terms = body.terms;
      if (body.ratesJson !== void 0) {
        data.ratesJson = body.ratesJson == null ? Prisma6.DbNull : body.ratesJson;
      }
      if (body.startDate !== void 0) data.startDate = /* @__PURE__ */ new Date(`${body.startDate}T00:00:00Z`);
      if (body.endDate !== void 0) {
        data.endDate = body.endDate ? /* @__PURE__ */ new Date(`${body.endDate}T00:00:00Z`) : null;
      }
      if (body.active !== void 0) data.active = body.active;
      const contract = await prisma.contract.update({
        where: { id },
        data,
        include: { customer: customerSelect, _count: { select: { jobs: true } } }
      });
      await audit("UPDATE", "contracts", id, before, contract);
      res.json({ contract: serializeContract(contract) });
    } catch (err2) {
      next(err2);
    }
  }
);
var JobListQuery = z23.object({
  from: isoDate17.optional(),
  to: isoDate17.optional(),
  invoiced: z23.enum(["true", "false"]).transform((v) => v === "true").optional(),
  page: z23.coerce.number().int().min(1).default(1),
  pageSize: z23.coerce.number().int().min(1).max(200).default(50)
});
contractsRouter.get(
  "/:id/jobs",
  validate({ params: idParam10, query: JobListQuery }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { from, to, invoiced, page, pageSize } = req.query;
      const contract = await prisma.contract.findUnique({ where: { id } });
      if (!contract) throw notFound("Contract");
      const where = { contractId: id };
      if (from || to) {
        where.date = {
          ...from ? { gte: /* @__PURE__ */ new Date(`${from}T00:00:00Z`) } : {},
          ...to ? { lte: /* @__PURE__ */ new Date(`${to}T00:00:00Z`) } : {}
        };
      }
      if (invoiced !== void 0) where.invoiceId = invoiced ? { not: null } : null;
      const [jobs, total] = await Promise.all([
        prisma.contractJob.findMany({
          where,
          orderBy: [{ date: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize
        }),
        prisma.contractJob.count({ where })
      ]);
      res.json({ jobs: jobs.map(serializeJob), total, page, pageSize });
    } catch (err2) {
      next(err2);
    }
  }
);
var JobCreateSchema = z23.object({
  date: isoDate17,
  vehicleRef: z23.string().trim().min(1).max(120),
  description: z23.string().trim().min(1).max(1e3),
  hours: z23.number().positive().max(9999.99).nullish(),
  amountCents: z23.number().int().min(0)
});
contractsRouter.post(
  "/:id/jobs",
  requireAuth("ADMIN"),
  validate({ params: idParam10, body: JobCreateSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const body = req.body;
      const contract = await prisma.contract.findUnique({ where: { id } });
      if (!contract) throw notFound("Contract");
      const job = await prisma.contractJob.create({
        data: {
          contractId: id,
          date: /* @__PURE__ */ new Date(`${body.date}T00:00:00Z`),
          vehicleRef: body.vehicleRef,
          description: body.description,
          hours: body.hours ?? null,
          amountCents: body.amountCents,
          createdById: currentUserId() ?? null
        }
      });
      await audit("CREATE", "contract_jobs", job.id, void 0, job);
      res.status(201).json({ job: serializeJob(job) });
    } catch (err2) {
      next(err2);
    }
  }
);
var JobUpdateSchema = JobCreateSchema.partial();
contractsRouter.put(
  "/:id/jobs/:jobId",
  requireAuth("ADMIN"),
  validate({ params: jobParams, body: JobUpdateSchema }),
  async (req, res, next) => {
    try {
      const { id, jobId } = req.params;
      const body = req.body;
      const before = await prisma.contractJob.findFirst({ where: { id: jobId, contractId: id } });
      if (!before) throw notFound("Contract job");
      if (before.invoiceId !== null) {
        throw conflict("ALREADY_INVOICED", "This job is already on an invoice and can no longer be changed");
      }
      const data = {};
      if (body.date !== void 0) data.date = /* @__PURE__ */ new Date(`${body.date}T00:00:00Z`);
      if (body.vehicleRef !== void 0) data.vehicleRef = body.vehicleRef;
      if (body.description !== void 0) data.description = body.description;
      if (body.hours !== void 0) data.hours = body.hours;
      if (body.amountCents !== void 0) data.amountCents = body.amountCents;
      const job = await prisma.contractJob.update({ where: { id: jobId }, data });
      await audit("UPDATE", "contract_jobs", jobId, before, job);
      res.json({ job: serializeJob(job) });
    } catch (err2) {
      next(err2);
    }
  }
);
var VoidSchema5 = z23.object({ reason: z23.string().trim().min(1).max(500).optional() });
contractsRouter.post(
  "/:id/jobs/:jobId/void",
  requireAuth("ADMIN"),
  validate({ params: jobParams, body: VoidSchema5 }),
  async (req, res, next) => {
    try {
      const { id, jobId } = req.params;
      const { reason } = req.body;
      const before = await prisma.contractJob.findFirst({ where: { id: jobId, contractId: id } });
      if (!before) throw notFound("Contract job");
      if (before.invoiceId !== null) {
        throw conflict("ALREADY_INVOICED", "This job is already billed \u2014 credit the invoice instead");
      }
      await prisma.contractJob.delete({ where: { id: jobId } });
      await audit("DELETE", "contract_jobs", jobId, before, { reason: reason ?? null });
      res.json({ ok: true });
    } catch (err2) {
      next(err2);
    }
  }
);
var InvoiceMonthSchema = z23.object({
  month: z23.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM")
});
contractsRouter.post(
  "/:id/invoice-month",
  requireAuth("ADMIN"),
  validate({ params: idParam10, body: InvoiceMonthSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { month } = req.body;
      const invoice = await invoiceMonthForContract(id, month);
      res.status(201).json({ invoice: serializeInvoice2(invoice) });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/attachments/router.ts
init_db();
init_env();
init_errors();
import crypto5 from "node:crypto";
import fs3 from "node:fs";
import path3 from "node:path";
import { Router as Router26 } from "express";
import multer from "multer";
import { z as z24 } from "zod";
init_audit();
init_context();
var attachmentsRouter = Router26();
var uploadDir = path3.resolve(env.UPLOAD_DIR);
fs3.mkdirSync(uploadDir, { recursive: true });
var ALLOWED_MIME = /* @__PURE__ */ new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf"
]);
var storage = multer.diskStorage({
  destination: uploadDir,
  filename: (_req, file, cb) => {
    const ext = path3.extname(file.originalname).toLowerCase().slice(0, 10) || ".bin";
    cb(null, `${crypto5.randomUUID()}${ext}`);
  }
});
var upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype)) cb(null, true);
    else cb(new AppError(400, "BAD_FILE_TYPE", "Only images (JPEG/PNG/WebP/HEIC) and PDFs are allowed"));
  }
});
var LinkSchema = z24.object({
  unitId: z24.coerce.number().int().optional(),
  expenseId: z24.coerce.number().int().optional(),
  rentalId: z24.coerce.number().int().optional(),
  invoiceId: z24.coerce.number().int().optional(),
  claimId: z24.coerce.number().int().optional(),
  productId: z24.coerce.number().int().optional(),
  customerId: z24.coerce.number().int().optional()
});
attachmentsRouter.post("/", requireAuth("ADMIN", "STAFF"), upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, "NO_FILE", 'Attach a file in the "file" field');
    const links = LinkSchema.parse(req.body ?? {});
    const sha = await sha256File(req.file.path);
    const attachment = await prisma.attachment.create({
      data: {
        fileName: req.file.originalname.slice(0, 200),
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        path: path3.basename(req.file.path),
        sha256: sha,
        uploadedById: currentUserId() ?? null,
        ...links
      }
    });
    await audit("CREATE", "attachments", attachment.id, void 0, {
      fileName: attachment.fileName,
      sizeBytes: attachment.sizeBytes,
      links
    });
    res.status(201).json({ attachment });
  } catch (err2) {
    next(err2);
  }
});
attachmentsRouter.get(
  "/:id",
  requireAuth(),
  validate({ params: z24.object({ id: z24.coerce.number().int() }) }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const attachment = await prisma.attachment.findUnique({ where: { id } });
      if (!attachment) throw notFound("Attachment");
      const filePath = path3.join(uploadDir, attachment.path);
      if (!fs3.existsSync(filePath)) throw notFound("File");
      res.setHeader("Content-Type", attachment.mimeType);
      res.setHeader(
        "Content-Disposition",
        `inline; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`
      );
      fs3.createReadStream(filePath).pipe(res);
    } catch (err2) {
      next(err2);
    }
  }
);
attachmentsRouter.delete(
  "/:id",
  requireAuth("ADMIN"),
  validate({ params: z24.object({ id: z24.coerce.number().int() }) }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const attachment = await prisma.attachment.findUnique({ where: { id } });
      if (!attachment) throw notFound("Attachment");
      await prisma.attachment.delete({ where: { id } });
      const filePath = path3.join(uploadDir, attachment.path);
      if (fs3.existsSync(filePath)) fs3.unlinkSync(filePath);
      await audit("DELETE", "attachments", id, attachment);
      res.json({ ok: true });
    } catch (err2) {
      next(err2);
    }
  }
);
function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto5.createHash("sha256");
    fs3.createReadStream(filePath).on("data", (chunk) => hash.update(chunk)).on("end", () => resolve(hash.digest("hex"))).on("error", reject);
  });
}

// src/modules/audit/router.ts
init_src();
init_db();
import { Router as Router27 } from "express";
import { z as z25 } from "zod";
var auditRouter = Router27();
auditRouter.use(requireAuth("ADMIN"));
var ISO_DATE_RE5 = /^\d{4}-\d{2}-\d{2}$/;
var ListQuery4 = z25.object({
  page: z25.coerce.number().int().min(1).default(1),
  pageSize: z25.coerce.number().int().min(1).max(200).default(50),
  entity: z25.string().trim().min(1).max(80).optional(),
  entityId: z25.string().trim().min(1).max(80).optional(),
  userId: z25.coerce.number().int().positive().optional(),
  action: z25.string().trim().min(1).max(40).transform((s) => s.toUpperCase()).optional(),
  from: z25.string().regex(ISO_DATE_RE5, "Expected YYYY-MM-DD").optional(),
  to: z25.string().regex(ISO_DATE_RE5, "Expected YYYY-MM-DD").optional()
});
auditRouter.get("/", validate({ query: ListQuery4 }), async (req, res, next) => {
  try {
    const query = req.query;
    const where = {};
    if (query.entity) where.entity = query.entity;
    if (query.entityId) where.entityId = query.entityId;
    if (query.userId !== void 0) where.userId = query.userId;
    if (query.action) where.action = query.action;
    if (query.from || query.to) {
      where.at = {
        ...query.from ? { gte: /* @__PURE__ */ new Date(`${query.from}T00:00:00Z`) } : {},
        ...query.to ? { lt: /* @__PURE__ */ new Date(`${addDays(query.to, 1)}T00:00:00Z`) } : {}
      };
    }
    const [total, rows] = await prisma.$transaction([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: [{ at: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { user: { select: { id: true, name: true } } }
      })
    ]);
    res.json({
      logs: rows.map((row) => ({ ...row, at: row.at.toISOString() })),
      total,
      page: query.page,
      pageSize: query.pageSize
    });
  } catch (err2) {
    next(err2);
  }
});

// src/modules/importer/router.ts
init_db();
init_errors();
import fs5 from "node:fs";
import os from "node:os";
import path5 from "node:path";
import { Router as Router28 } from "express";
import multer2 from "multer";
import { z as z26 } from "zod";
init_audit();
init_context();

// src/excel/import-excel.ts
init_src();
import crypto6 from "node:crypto";
import fs4 from "node:fs";
import path4 from "node:path";
import ExcelJS2 from "exceljs";
var YELLOW = /* @__PURE__ */ new Set(["FFFFF2A8", "FFFFFF00", "FFFFEB9C"]);
function cellText(cell) {
  const v = cell.value;
  if (v === null || v === void 0) return "";
  if (typeof v === "object") {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    const obj = v;
    if (obj.richText) return obj.richText.map((t2) => t2.text).join("").trim();
    if (obj.result !== void 0 && obj.result !== null) return String(obj.result).trim();
    if (obj.text) return String(obj.text).trim();
    return "";
  }
  return String(v).trim();
}
function cellNumber(cell) {
  const v = cell.value;
  if (typeof v === "number") return v;
  if (v && typeof v === "object" && "result" in v && typeof v.result === "number") {
    return v.result;
  }
  const text2 = cellText(cell);
  if (text2 === "") return null;
  const cents2 = parseAmountToCents(text2);
  return cents2 === null ? null : cents2 / 100;
}
function cellCents(cell) {
  const n = cellNumber(cell);
  if (n === null) return null;
  return Math.round(n * 100);
}
function isYellow(cell) {
  try {
    const fill = cell.fill;
    if (fill && fill.type === "pattern" && fill.pattern === "solid" && fill.fgColor?.argb) {
      return YELLOW.has(fill.fgColor.argb);
    }
  } catch {
  }
  return false;
}
function cellDate(cell) {
  const v = cell.value;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (v && typeof v === "object" && "result" in v) {
    const r = v.result;
    if (r instanceof Date) return r.toISOString().slice(0, 10);
  }
  return parseFlexibleDate(cellText(cell));
}
var MONTH_NAMES = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12"
};
function parseMonthish(text2, fallbackYear) {
  const direct = parseFlexibleDate(text2);
  if (direct) return direct;
  const m = MONTH_NAMES[text2.trim().toLowerCase()];
  if (m) return `${fallbackYear}-${m}-01`;
  return null;
}
function mapUnitStatus(raw) {
  const s = raw.toLowerCase();
  if (s.includes("rent")) return "ON_RENT";
  if (s.includes("sold")) return "SOLD";
  if (s.includes("dispos")) return "DISPOSED";
  if (s.includes("wait") || s.includes("part")) return "WAITING_PARTS";
  if (s.includes("repair")) return "IN_REPAIR";
  return "AVAILABLE";
}
function mapCategory(raw) {
  const s = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (s === "escooter" || s === "scooter") return "E_SCOOTER";
  if (s === "ebike" || s === "bike") return "E_BIKE";
  if (s === "moped") return "MOPED";
  return null;
}
function prefixFor(name, prefixes) {
  const n = name.toUpperCase();
  const sorted = [...prefixes].sort((a, b) => b.brandName.length - a.brandName.length);
  for (const p of sorted) {
    if (n.includes(p.brandName.toUpperCase())) return p.prefix;
  }
  if (n.includes("EGO EVO 2")) return "EE2";
  if (n.includes("EGO EVO")) return "EE";
  if (n.includes("ENGWE")) return "EW";
  if (n.includes("FAAFRE") || n.includes("FAFREE")) return "FF";
  const word = n.replace(/[^A-Z0-9 ]/g, "").split(" ")[0] ?? "UNIT";
  return (word.slice(0, 4) || "UNIT").toUpperCase();
}
async function runExcelImport(prisma2, filePath, options) {
  const fileHash = crypto6.createHash("sha256").update(fs4.readFileSync(filePath)).digest("hex");
  if (!options?.allowDuplicate) {
    const previous = await prisma2.importBatch.findMany({ select: { id: true, summary: true } });
    const dup = previous.find((b) => b.summary?.fileHash === fileHash);
    if (dup) {
      throw new ImportRefusedError(
        `This exact workbook was already imported (batch #${dup.id}). Importing it again would double all amounts.`
      );
    }
  }
  return prisma2.$transaction((tx) => importInto(tx, filePath, fileHash, options), {
    maxWait: 3e4,
    timeout: 10 * 6e4
    // a remote database makes ~400 sequential writes slow, not risky
  });
}
var ImportRefusedError = class extends Error {
};
async function importInto(prisma2, filePath, fileHash, options) {
  const wb = new ExcelJS2.Workbook();
  await wb.xlsx.readFile(filePath);
  const issues = [];
  const need = (sheet, row, message) => issues.push({ severity: "review", sheet, row, message });
  const warn = (sheet, row, message) => issues.push({ severity: "warning", sheet, row, message });
  const info = (sheet, row, message) => issues.push({ severity: "info", sheet, row, message });
  const sheetUnits = wb.getWorksheet("Unit Data");
  const sheetRentals = wb.getWorksheet("Rental Data");
  const sheetSales = wb.getWorksheet("Sales Data");
  const sheetCosts = wb.getWorksheet("Cost Data");
  if (!sheetUnits || !sheetRentals || !sheetSales || !sheetCosts) {
    throw new Error(
      "Workbook is missing the clean tabs (Unit Data, Rental Data, Sales Data, Cost Data). Is this the right file?"
    );
  }
  const [holders, models, categories, prefixes] = await Promise.all([
    prisma2.moneyHolder.findMany(),
    prisma2.businessModel.findMany(),
    prisma2.expenseCategory.findMany(),
    prisma2.unitPrefix.findMany({ where: { active: true } })
  ]);
  const holderByName = new Map(holders.map((h) => [h.name, h.id]));
  const modelByCode = new Map(models.map((m) => [m.code, m.id]));
  const categoryByName = new Map(categories.map((c) => [c.nameEn.toLowerCase(), c.id]));
  const requiredModels = ["RENTAL", "REPAIR", "SPARE_PARTS", "UNIT_SALES"];
  for (const code of requiredModels) {
    if (!modelByCode.has(code)) throw new Error(`Seed missing: business model ${code}. Run pnpm db:seed first.`);
  }
  const batch = await prisma2.importBatch.create({
    data: {
      fileName: path4.basename(filePath),
      createdById: options?.createdById ?? null,
      summary: {},
      issues: []
    }
  });
  const counters = { units: 0, rentals: 0, salesEntries: 0, expenses: 0, customers: 0, investments: 0 };
  const totals = {
    rentalBilledCents: 0,
    rentalReceivedCents: 0,
    salesRevenueCents: 0,
    toolsCents: 0,
    sparePartsCents: 0,
    otherExpensesCents: 0,
    unitPurchasesCents: 0
  };
  const unitByLegacyName = /* @__PURE__ */ new Map();
  const draftCounters = /* @__PURE__ */ new Map();
  for (let r = 6; r <= sheetUnits.rowCount; r++) {
    const row = sheetUnits.getRow(r);
    const name = cellText(row.getCell(1));
    if (!name) continue;
    const categoryRaw = cellText(row.getCell(2));
    const category = mapCategory(categoryRaw);
    const purchaseDate = cellDate(row.getCell(4));
    const amountCents = cellCents(row.getCell(6));
    const amountYellow = isYellow(row.getCell(6));
    const paidByName = normalizeHolderName(cellText(row.getCell(7)));
    const statusRaw = cellText(row.getCell(8));
    const notes = cellText(row.getCell(9));
    const reasons = [];
    if (!purchaseDate) reasons.push("Purchase date missing \u2014 unit ID is provisional");
    if (amountCents === null) reasons.push("Purchase amount missing");
    else if (amountYellow) reasons.push("Purchase amount was estimated (yellow cell in source)");
    if (!category) reasons.push(`Unknown category "${categoryRaw}"`);
    if (notes.toLowerCase().includes("need")) reasons.push(`Source note: ${notes}`);
    const prefix = prefixFor(name, prefixes);
    let code;
    if (purchaseDate) {
      const yymmdd2 = purchaseDate.slice(2, 4) + purchaseDate.slice(5, 7) + purchaseDate.slice(8, 10);
      code = `${prefix}-${yymmdd2}`;
      let suffix = 2;
      while (await prisma2.unit.findUnique({ where: { code } })) code = `${prefix}-${yymmdd2}-${suffix++}`;
    } else {
      let n = (draftCounters.get(prefix) ?? 0) + 1;
      code = `${prefix}-DRAFT${n}`;
      while (await prisma2.unit.findUnique({ where: { code } })) code = `${prefix}-DRAFT${++n}`;
      draftCounters.set(prefix, n);
    }
    const paidById = paidByName ? holderByName.get(paidByName) ?? null : null;
    const unit = await prisma2.unit.create({
      data: {
        code,
        brand: name,
        category: category ?? "E_SCOOTER",
        inclusions: cellText(row.getCell(3)) || null,
        purchaseDate: purchaseDate ? /* @__PURE__ */ new Date(`${purchaseDate}T00:00:00Z`) : null,
        sellerName: cellText(row.getCell(5)) || null,
        purchaseCents: amountCents,
        ownerId: paidById,
        // assumption: the partner who paid owns the unit (source has no owner column)
        paidById,
        status: mapUnitStatus(statusRaw),
        notes: notes || null,
        legacyName: name,
        needsReview: reasons.length > 0,
        reviewReason: reasons.length ? reasons.join("; ") : null,
        importBatchId: batch.id
      }
    });
    counters.units++;
    totals.unitPurchasesCents += amountCents ?? 0;
    if (reasons.length) need("Unit Data", r, `${name}: ${reasons.join("; ")}`);
    if (unitByLegacyName.has(name.toUpperCase())) {
      warn("Unit Data", r, `Duplicate unit name "${name}" \u2014 rentals are linked to the first one; give them distinct names.`);
    } else {
      unitByLegacyName.set(name.toUpperCase(), unit.id);
    }
    if (paidById && amountCents) {
      const holder = holders.find((h) => h.id === paidById);
      if (holder?.kind === "PARTNER") {
        await prisma2.investment.create({
          data: {
            date: purchaseDate ? /* @__PURE__ */ new Date(`${purchaseDate}T00:00:00Z`) : /* @__PURE__ */ new Date("2026-08-01T00:00:00Z"),
            holderId: paidById,
            category: "UNITS",
            amountCents,
            unitId: unit.id,
            auto: true,
            source: "IMPORT",
            note: `Imported unit purchase ${name}`
          }
        });
        counters.investments++;
      }
    }
  }
  const customerIdByName = /* @__PURE__ */ new Map();
  async function ensureCustomer(name, businessId) {
    const key = name.toLowerCase();
    const existing = customerIdByName.get(key);
    if (existing) return existing;
    const customer = await prisma2.customer.create({
      data: {
        name,
        type: businessId ? "BUSINESS" : "INDIVIDUAL",
        businessId: businessId || null,
        notes: "Imported from Excel"
      }
    });
    customerIdByName.set(key, customer.id);
    counters.customers++;
    return customer.id;
  }
  for (let r = 6; r <= sheetRentals.rowCount; r++) {
    const row = sheetRentals.getRow(r);
    const unitName = cellText(row.getCell(2));
    const amountCents = cellCents(row.getCell(9));
    if (!unitName && amountCents === null) continue;
    const monthDate = cellDate(row.getCell(1));
    const customerName = cellText(row.getCell(4));
    const businessId = cellText(row.getCell(5)) || null;
    const handOver = cellDate(row.getCell(7));
    const periodText = cellText(row.getCell(8));
    const statusRaw = cellText(row.getCell(10)).toLowerCase();
    const receivedByName = normalizeHolderName(cellText(row.getCell(11)));
    const agreement = cellText(row.getCell(12)).toLowerCase() === "yes";
    const notes = cellText(row.getCell(13));
    const categoryTyped = cellText(row.getCell(3));
    const reasons = [];
    let unitId = unitByLegacyName.get(unitName.toUpperCase());
    if (!unitId) {
      const cat = mapCategory(categoryTyped) ?? "E_SCOOTER";
      const prefix = prefixFor(unitName, prefixes);
      let n = (draftCounters.get(prefix) ?? 0) + 1;
      let code = `${prefix}-DRAFT${n}`;
      while (await prisma2.unit.findUnique({ where: { code } })) code = `${prefix}-DRAFT${++n}`;
      draftCounters.set(prefix, n);
      const stub = await prisma2.unit.create({
        data: {
          code,
          brand: unitName,
          category: cat,
          legacyName: unitName,
          status: "ON_RENT",
          needsReview: true,
          reviewReason: "Unit appears in rentals but not on the Unit Data tab \u2014 add its purchase details",
          importBatchId: batch.id
        }
      });
      counters.units++;
      unitId = stub.id;
      unitByLegacyName.set(unitName.toUpperCase(), stub.id);
      need("Rental Data", r, `Unit "${unitName}" was not on Unit Data \u2014 created as ${code} for review`);
    }
    const startDate = monthDate ?? handOver ?? "2026-08-01";
    if (!monthDate) reasons.push("Month missing \u2014 used hand-over date");
    if (amountCents === null) reasons.push("Amount missing \u2014 imported as 0");
    const paymentStatus = statusRaw === "paid" ? "PAID" : statusRaw === "invoiced" ? "INVOICED" : statusRaw === "pending" ? "PENDING" : "PENDING";
    if (!statusRaw) reasons.push("Payment status missing \u2014 set to Pending");
    if (paymentStatus === "PAID" && !receivedByName) reasons.push('"Amount received by" missing for a paid rental');
    if (statusRaw === "invoiced") reasons.push("Invoice sent per source \u2014 accountant must confirm VAT treatment");
    if (periodText && /01\.09 TO 31\.08/i.test(periodText)) reasons.push("Rental period ends before it starts (typo in source)");
    const customerId = customerName ? await ensureCustomer(customerName, businessId) : null;
    const receivedById = receivedByName ? holderByName.get(receivedByName) ?? null : null;
    const rental = await prisma2.rental.create({
      data: {
        unitId,
        customerId,
        customerName: customerId ? null : customerName || null,
        handOverDate: handOver ? /* @__PURE__ */ new Date(`${handOver}T00:00:00Z`) : null,
        startDate: /* @__PURE__ */ new Date(`${startDate}T00:00:00Z`),
        periodText: periodText || null,
        amountCents: amountCents ?? 0,
        agreementSigned: agreement,
        notes: notes || null,
        needsReview: reasons.length > 0,
        reviewReason: reasons.length ? reasons.join("; ") : null,
        source: "IMPORT",
        importBatchId: batch.id
      }
    });
    const entry = await prisma2.entry.create({
      data: {
        entryDate: /* @__PURE__ */ new Date(`${startDate}T00:00:00Z`),
        modelId: modelByCode.get("RENTAL"),
        unitId,
        customerId,
        customerName: customerId ? null : customerName || null,
        description: periodText ? `Rental ${periodText}` : "Rental",
        grossCents: amountCents ?? 0,
        vatInvoice: false,
        vatRateBp: 2550,
        vatCents: 0,
        netCents: amountCents ?? 0,
        paymentStatus,
        receivedById,
        segment: businessId ? "BUSINESS" : "INDIVIDUAL",
        source: "IMPORT",
        rentalId: rental.id,
        importBatchId: batch.id,
        needsReview: reasons.length > 0,
        reviewReason: reasons.length ? reasons.join("; ") : null
      }
    });
    if (paymentStatus === "PAID" && receivedById && (amountCents ?? 0) > 0) {
      await prisma2.payment.create({
        data: {
          date: entry.entryDate,
          amountCents: amountCents ?? 0,
          receivedById,
          entryId: entry.id,
          note: "Imported from Excel"
        }
      });
    }
    counters.rentals++;
    totals.rentalBilledCents += amountCents ?? 0;
    if (paymentStatus === "PAID") totals.rentalReceivedCents += amountCents ?? 0;
    if (reasons.length) need("Rental Data", r, `${unitName || "rental"}: ${reasons.join("; ")}`);
  }
  const earliestYear = 2026;
  for (let r = 6; r <= sheetSales.rowCount; r++) {
    const row = sheetSales.getRow(r);
    const customerName = cellText(row.getCell(3));
    const amountCents = cellCents(row.getCell(8));
    if (!customerName && amountCents === null) continue;
    const orderNo = cellText(row.getCell(1));
    const monthText = cellText(row.getCell(2));
    const monthDate = cellDate(row.getCell(2)) ?? parseMonthish(monthText, earliestYear);
    const segmentRaw = cellText(row.getCell(4)).toLowerCase();
    const categoryRaw = cellText(row.getCell(5)).toLowerCase();
    const items = cellText(row.getCell(6));
    const qtyText2 = cellText(row.getCell(7));
    const profitCents = cellCents(row.getCell(9));
    const settlement = cellText(row.getCell(10));
    const notes = cellText(row.getCell(11));
    const amountYellow = isYellow(row.getCell(8));
    const isUnitSale = items.toLowerCase().includes("unit sold");
    const modelCode = isUnitSale ? "UNIT_SALES" : categoryRaw.includes("repair") ? "REPAIR" : "SPARE_PARTS";
    const reasons = [];
    if (!monthDate) reasons.push("Sale date missing \u2014 counted in totals, chart placement approximate (set to 2026-08-01)");
    if (amountCents === null) reasons.push("Sale amount missing \u2014 imported as 0");
    else if (amountYellow) reasons.push("Sale amount was estimated (yellow cell in source)");
    if (settlement.toLowerCase().includes("vat")) reasons.push(`Source says "${settlement}" \u2014 accountant must confirm VAT treatment`);
    if (settlement.toLowerCase().includes("adjusted")) reasons.push(`Settlement: ${settlement}`);
    if (isUnitSale && profitCents !== null && profitCents !== amountCents) {
      reasons.push(
        `Unit sale: tabs disagree (amount ${(amountCents ?? 0) / 100} \u20AC vs ${profitCents / 100} \u20AC in the profit column) \u2014 confirm the real sale price`
      );
    }
    let unitId = null;
    if (isUnitSale) {
      const matched = [...unitByLegacyName.entries()].find(
        ([n]) => n.replace(/\s+/g, "").includes(customerName.toUpperCase().replace(/\s+/g, ""))
      );
      if (matched) {
        unitId = matched[1];
        await prisma2.unit.update({
          where: { id: unitId },
          data: {
            status: "SOLD",
            soldCents: amountCents ?? void 0,
            needsReview: reasons.length > 0 ? true : void 0,
            reviewReason: reasons.length ? reasons.join("; ") : void 0
          }
        });
      } else {
        reasons.push(`Could not match sold unit "${customerName}" to a unit \u2014 link it manually`);
      }
    }
    const description = [
      items,
      qtyText2 && `qty ${qtyText2}`,
      profitCents !== null && !isUnitSale ? `recorded profit ${(profitCents / 100).toFixed(2)} \u20AC` : "",
      notes
    ].filter(Boolean).join(" \xB7 ");
    await prisma2.entry.create({
      data: {
        entryDate: /* @__PURE__ */ new Date(`${monthDate ?? "2026-08-01"}T00:00:00Z`),
        modelId: modelByCode.get(modelCode),
        unitId,
        customerName: isUnitSale ? null : customerName || null,
        description: `${orderNo ? `${orderNo} \xB7 ` : ""}${description || "Sale"}${isUnitSale ? ` \xB7 Unit sold: ${customerName}` : ""}`,
        grossCents: amountCents ?? 0,
        vatInvoice: false,
        vatRateBp: 2550,
        vatCents: 0,
        netCents: amountCents ?? 0,
        paymentStatus: "PAID",
        // sales are assumed received at the time of sale (Excel Notes)
        segment: segmentRaw.startsWith("b") ? "BUSINESS" : "INDIVIDUAL",
        source: "IMPORT",
        importBatchId: batch.id,
        needsReview: reasons.length > 0,
        reviewReason: reasons.length ? reasons.join("; ") : null
      }
    });
    counters.salesEntries++;
    totals.salesRevenueCents += amountCents ?? 0;
    if (reasons.length) need("Sales Data", r, `${customerName || items || "sale"}: ${reasons.join("; ")}`);
  }
  const costCategoryMap = {
    tools: "Tools",
    "spare parts": "Spare parts (stock)",
    other: "Other"
  };
  const seenCosts = [];
  for (let r = 6; r <= sheetCosts.rowCount; r++) {
    const row = sheetCosts.getRow(r);
    const typeRaw = cellText(row.getCell(1));
    const itemsText = cellText(row.getCell(2));
    if (!typeRaw && !itemsText) continue;
    const qty = cellText(row.getCell(3));
    const vendor = cellText(row.getCell(4));
    const date = cellDate(row.getCell(5));
    const purchasedFor = cellText(row.getCell(6));
    const amountCents = cellCents(row.getCell(7));
    const paidByName = normalizeHolderName(cellText(row.getCell(8)));
    const notes = cellText(row.getCell(9));
    const categoryName = costCategoryMap[typeRaw.toLowerCase()] ?? "Other";
    const categoryId = categoryByName.get(categoryName.toLowerCase()) ?? categoryByName.get("other");
    const reasons = [];
    if (amountCents === null) reasons.push("Amount missing");
    if (!date) reasons.push("Purchase date missing \u2014 excluded from monthly charts");
    if (notes.toUpperCase().includes("REVIEW")) reasons.push(notes);
    if (notes.toUpperCase().includes("RETURNED")) reasons.push("Source says the item was returned \u2014 check for a refund");
    const dup = seenCosts.find(
      (c) => c.amountCents !== null && c.amountCents === amountCents && c.vendor.toLowerCase() === vendor.toLowerCase()
    );
    if (dup && amountCents !== null) {
      warn("Cost Data", r, `Possible duplicate: ${vendor || "unknown vendor"} ${(amountCents / 100).toFixed(2)} \u20AC also on row ${dup.row}`);
    }
    seenCosts.push({ vendor, amountCents, row: r });
    const paidById = paidByName ? holderByName.get(paidByName) ?? null : null;
    const expense = await prisma2.expense.create({
      data: {
        expenseDate: date ? /* @__PURE__ */ new Date(`${date}T00:00:00Z`) : null,
        categoryId,
        description: itemsText || "(item not recorded)",
        vendor: vendor || null,
        qtyText: qty || null,
        grossCents: amountCents,
        vatRateBp: 2550,
        hasValidReceipt: false,
        // the source has no receipt data — accountant reviews before reclaiming VAT
        reclaimableVatCents: 0,
        paidById,
        purchasedFor: purchasedFor || null,
        notes: notes || null,
        needsReview: reasons.length > 0,
        reviewReason: reasons.length ? reasons.join("; ") : null,
        source: "IMPORT",
        importBatchId: batch.id
      }
    });
    counters.expenses++;
    if (typeRaw.toLowerCase() === "tools") totals.toolsCents += amountCents ?? 0;
    else if (typeRaw.toLowerCase() === "spare parts") totals.sparePartsCents += amountCents ?? 0;
    else totals.otherExpensesCents += amountCents ?? 0;
    if (reasons.length) need("Cost Data", r, `${itemsText || vendor}: ${reasons.join("; ")}`);
    const holder = holders.find((h) => h.id === paidById);
    if (holder?.kind === "PARTNER" && amountCents) {
      await prisma2.investment.create({
        data: {
          date: date ? /* @__PURE__ */ new Date(`${date}T00:00:00Z`) : /* @__PURE__ */ new Date("2026-08-01T00:00:00Z"),
          holderId: holder.id,
          category: categoryName === "Tools" ? "TOOLS" : categoryName === "Spare parts (stock)" ? "SPARE_PARTS" : "EXPENSES",
          amountCents,
          expenseId: expense.id,
          auto: true,
          source: "IMPORT"
        }
      });
      counters.investments++;
    }
  }
  info("Import", null, "Customer phone numbers were NOT imported (GDPR) \u2014 the clean tabs contain none, and the original RENTAL tab numbers stay in the Excel only.");
  info("Import", null, 'All imported income is recorded WITHOUT a VAT invoice (the source has no VAT data). Rows marked "invoice sent" / "vat inclusive" are flagged \u2014 the accountant must confirm their VAT treatment.');
  info("Import", null, "Unit sale rows on the Sales Data tab are imported under the Unit sales model (the Excel grouped them under Spare Parts). Totals still reconcile; only the per-model split is more truthful.");
  const needsReview = issues.filter((i) => i.severity === "review").length;
  const summary = {
    ...counters,
    needsReview,
    fileHash,
    totals: { ...totals, totalRevenueCents: totals.rentalBilledCents + totals.salesRevenueCents }
  };
  await prisma2.importBatch.update({
    where: { id: batch.id },
    data: { summary, issues }
  });
  return { batchId: batch.id, summary, issues };
}

// src/modules/importer/router.ts
var importRouter = Router28();
importRouter.use(requireAuth("ADMIN"));
var upload2 = multer2({
  storage: multer2.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, cb) => cb(null, `emf-import-${Date.now()}${path5.extname(file.originalname) || ".xlsx"}`)
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" || file.originalname.toLowerCase().endsWith(".xlsx");
    if (ok) cb(null, true);
    else cb(new AppError(400, "BAD_FILE_TYPE", "Upload the Excel workbook (.xlsx)"));
  }
});
importRouter.post("/excel", upload2.single("file"), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, "NO_FILE", 'Attach the workbook in the "file" field');
    const result = await runExcelImport(prisma, req.file.path, { createdById: currentUserId() ?? null });
    await audit("IMPORT", "import_batches", result.batchId, void 0, result.summary);
    fs5.unlink(req.file.path, () => {
    });
    res.status(201).json({ batch: { id: result.batchId, summary: result.summary, issues: result.issues } });
  } catch (err2) {
    if (req.file) fs5.unlink(req.file.path, () => {
    });
    if (err2 instanceof ImportRefusedError) {
      next(new AppError(409, "ALREADY_IMPORTED", err2.message));
      return;
    }
    next(err2);
  }
});
importRouter.get("/batches", async (_req, res, next) => {
  try {
    const batches = await prisma.importBatch.findMany({ orderBy: { id: "desc" }, take: 50 });
    res.json({
      batches: batches.map((b) => ({
        id: b.id,
        fileName: b.fileName,
        importedAt: b.importedAt,
        summary: b.summary,
        issueCount: Array.isArray(b.issues) ? b.issues.length : 0
      }))
    });
  } catch (err2) {
    next(err2);
  }
});
importRouter.get(
  "/batches/:id",
  validate({ params: z26.object({ id: z26.coerce.number().int() }) }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const batch = await prisma.importBatch.findUnique({ where: { id } });
      if (!batch) throw notFound("Import batch");
      const [units, entries, expenses] = await Promise.all([
        prisma.unit.findMany({
          where: { importBatchId: id, needsReview: true },
          select: { id: true, code: true, brand: true, reviewReason: true }
        }),
        prisma.entry.findMany({
          where: { importBatchId: id, needsReview: true },
          select: { id: true, entryDate: true, description: true, grossCents: true, reviewReason: true }
        }),
        prisma.expense.findMany({
          where: { importBatchId: id, needsReview: true },
          select: { id: true, description: true, vendor: true, grossCents: true, reviewReason: true }
        })
      ]);
      res.json({
        batch: {
          id: batch.id,
          fileName: batch.fileName,
          importedAt: batch.importedAt,
          summary: batch.summary,
          issues: batch.issues
        },
        needsReview: {
          units,
          entries: entries.map((e) => ({ ...e, entryDate: e.entryDate.toISOString().slice(0, 10) })),
          expenses
        }
      });
    } catch (err2) {
      next(err2);
    }
  }
);
importRouter.post(
  "/batches/:id/confirm-phones",
  validate({ params: z26.object({ id: z26.coerce.number().int() }), body: z26.object({ confirm: z26.boolean() }) }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { confirm } = req.body;
      const batch = await prisma.importBatch.findUnique({ where: { id } });
      if (!batch) throw notFound("Import batch");
      await audit("IMPORT", "import_batches", id, void 0, {
        phoneNumbersDecision: confirm ? "admin confirmed phones may be added manually" : "admin declined phone import"
      });
      res.json({ ok: true });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/gdpr/router.ts
init_errors();
import { Router as Router29 } from "express";
import { z as z27 } from "zod";
init_audit();

// src/modules/gdpr/notice.ts
init_settings();
var str = (v) => typeof v === "string" ? v.trim() : "";
function buildTextEn(name, businessId, address, contact) {
  return `PRIVACY NOTICE \u2014 ${name}${businessId ? ` (Business ID ${businessId})` : ""}

${name} (${address}) rents out, repairs and sells electric scooters, e-bikes and spare parts.
To do that we keep a small customer register. This notice explains in plain language what we
store about you, why, for how long, and what you can ask us to do with it (EU General Data
Protection Regulation, Articles 13\u201314).

1. WHAT WE STORE
- Contact details you give us: name, phone number, email address, postal address, and for
  business customers the company name and Business ID (Y-tunnus).
- Your rental history: which vehicle you rented, the rental period, deposits and the agreed price.
- Your payment and invoicing history: amounts, dates, payment methods, invoices and receipts.
- Receipts and documents uploaded to your file, such as signed rental agreements.
- Repair and service notes about work you ordered from us.

2. WHY WE STORE IT
- To set up and manage your rental, repair or purchase (performance of a contract).
- To invoice you and to keep our accounts as the law requires (legal obligation).
- To contact you about your rental \u2014 returns, faults, deposits or overdue payments.
We do not sell your data, we do not use it for automated decision-making or profiling, and we
share it only with our accountant and with authorities when the law requires it.

3. HOW LONG WE KEEP IT
Bookkeeping material \u2014 invoices, receipts, payment records and other accounting records \u2014 must
be kept for six (6) years from the end of the financial year under the Finnish Bookkeeping Act
(kirjanpitolaki 1336/1997). We cannot erase those records earlier, even at your request.
Contact details that are no longer needed for any open rental, warranty case or unpaid invoice
are erased or anonymised on request.

4. YOUR RIGHTS
You have the right to:
- ask for a copy of all the data we hold about you (right of access and data portability);
- ask us to correct wrong or outdated information (rectification);
- ask us to erase your personal data (erasure, the "right to be forgotten") \u2014 we anonymise your
  customer record; financial records stay, without your contact details, for the legal retention
  period above;
- complain to the supervisory authority, the Office of the Data Protection Ombudsman
  (tietosuoja.fi), if you believe we handle your data unlawfully.

5. CONTACT
For any request about your data, contact ${contact}. We reply within one month.`;
}
function buildTextFi(name, businessId, address, contact) {
  return `TIETOSUOJASELOSTE \u2014 ${name}${businessId ? ` (Y-tunnus ${businessId})` : ""}

${name} (${address}) vuokraa, korjaa ja myy s\xE4hk\xF6potkulautoja, s\xE4hk\xF6py\xF6ri\xE4 ja varaosia. Sit\xE4
varten pid\xE4mme pient\xE4 asiakasrekisteri\xE4. T\xE4ss\xE4 selosteessa kerromme selke\xE4ll\xE4 kielell\xE4, mit\xE4
tietoja sinusta tallennamme, miksi, kuinka kauan ja mit\xE4 voit pyyt\xE4\xE4 meit\xE4 tekem\xE4\xE4n niille
(EU:n yleinen tietosuoja-asetus, 13\u201314 artikla).

1. MIT\xC4 TALLENNAMME
- Antamasi yhteystiedot: nimi, puhelinnumero, s\xE4hk\xF6postiosoite ja postiosoite sek\xE4
  yritysasiakkailta yrityksen nimi ja Y-tunnus.
- Vuokraushistoriasi: mik\xE4 ajoneuvo, vuokra-aika, vakuudet ja sovittu hinta.
- Maksu- ja laskutushistoriasi: summat, p\xE4iv\xE4m\xE4\xE4r\xE4t, maksutavat, laskut ja kuitit.
- Asiakastietoihisi tallennetut kuitit ja asiakirjat, kuten allekirjoitetut vuokrasopimukset.
- Meilt\xE4 tilaamiisi t\xF6ihin liittyv\xE4t korjaus- ja huoltomerkinn\xE4t.

2. MIKSI TALLENNAMME
- Vuokrauksen, korjauksen tai kaupan tekemiseksi ja hoitamiseksi (sopimuksen t\xE4ytt\xE4minen).
- Laskutusta ja lakis\xE4\xE4teist\xE4 kirjanpitoa varten (lakis\xE4\xE4teinen velvoite).
- Jotta voimme olla sinuun yhteydess\xE4 vuokraukseesi liittyen \u2014 palautukset, viat, vakuudet ja
  er\xE4\xE4ntyneet maksut.
Emme myy tietojasi emmek\xE4 k\xE4yt\xE4 niit\xE4 automaattiseen p\xE4\xE4t\xF6ksentekoon tai profilointiin.
Luovutamme tietoja vain kirjanpit\xE4j\xE4llemme ja viranomaisille, kun laki sit\xE4 vaatii.

3. S\xC4ILYTYSAIKA
Kirjanpitoaineisto \u2014 laskut, kuitit, maksutapahtumat ja muu kirjanpitoaineisto \u2014 on
kirjanpitolain (1336/1997) mukaan s\xE4ilytett\xE4v\xE4 kuusi (6) vuotta tilikauden p\xE4\xE4ttymisest\xE4.
Emme voi poistaa n\xE4it\xE4 tietoja aikaisemmin edes pyynn\xF6st\xE4si. Yhteystiedot, joita ei en\xE4\xE4
tarvita avoimeen vuokraukseen, takuuasiaan tai maksamattomaan laskuun, poistetaan tai
anonymisoidaan pyynn\xF6st\xE4.

4. OIKEUTESI
Sinulla on oikeus:
- pyyt\xE4\xE4 kopio kaikista sinua koskevista tiedoistamme (tarkastusoikeus ja siirto-oikeus);
- pyyt\xE4\xE4 virheellisen tai vanhentuneen tiedon korjaamista (oikaisu);
- pyyt\xE4\xE4 henkil\xF6tietojesi poistamista ("oikeus tulla unohdetuksi") \u2014 anonymisoimme
  asiakastietosi; taloustiedot s\xE4ilyv\xE4t ilman yhteystietojasi yll\xE4 mainitun lakis\xE4\xE4teisen
  s\xE4ilytysajan;
- tehd\xE4 valitus valvontaviranomaiselle eli tietosuojavaltuutetun toimistolle (tietosuoja.fi),
  jos katsot, ett\xE4 k\xE4sittelemme tietojasi lainvastaisesti.

5. YHTEYDENOTOT
Tietojasi koskevat pyynn\xF6t: ${contact}. Vastaamme kuukauden kuluessa.`;
}
async function defaultPrivacyNotice() {
  const company = await getSetting("company", {});
  const name = str(company.name) || "E Motion Works Oy";
  const businessId = str(company.businessId);
  const postal = [str(company.postalCode), str(company.city)].filter(Boolean).join(" ");
  const address = [str(company.address), postal].filter(Boolean).join(", ") || "Turku, Finland";
  const contact = [name, address, str(company.email), str(company.phone)].filter(Boolean).join(", ");
  return {
    textEn: buildTextEn(name, businessId, address, contact),
    textFi: buildTextFi(name, businessId, address, contact)
  };
}
async function resolvePrivacyNotice() {
  const defaults = await defaultPrivacyNotice();
  const stored = await getSetting("gdpr.privacyNotice", null);
  const value = stored !== null && typeof stored === "object" ? stored : {};
  const textEn = str(value.textEn) || defaults.textEn;
  const textFi = str(value.textFi) || defaults.textFi;
  return { textEn, textFi };
}

// src/modules/gdpr/service.ts
init_db();
init_errors();
var isoDate18 = (d) => d.toISOString().slice(0, 10);
var isoDateOrNull2 = (d) => d ? isoDate18(d) : null;
var isoTime = (d) => d.toISOString();
var isoTimeOrNull = (d) => d ? isoTime(d) : null;
async function buildCustomerExport(customerId) {
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) throw notFound("Customer");
  const [rentals, invoices, entries, payments] = await prisma.$transaction([
    prisma.rental.findMany({
      where: { customerId },
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      include: { unit: { select: { id: true, code: true, brand: true, modelName: true } } }
    }),
    prisma.invoice.findMany({
      where: { customerId },
      orderBy: [{ issueDate: "desc" }, { id: "desc" }],
      include: { lines: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } }
    }),
    prisma.entry.findMany({
      where: { customerId },
      orderBy: [{ entryDate: "desc" }, { id: "desc" }],
      include: {
        model: { select: { id: true, code: true, nameEn: true, nameFi: true } },
        unit: { select: { id: true, code: true, brand: true } },
        paymentMethod: { select: { id: true, name: true } }
      }
    }),
    // Payment has no customerId — money reaches a customer through their entry,
    // invoice or POS sale, so collect payments over all three link paths.
    prisma.payment.findMany({
      where: {
        OR: [
          { entry: { is: { customerId } } },
          { invoice: { is: { customerId } } },
          { sale: { is: { customerId } } }
        ]
      },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      include: {
        method: { select: { id: true, name: true } },
        receivedBy: { select: { id: true, name: true } }
      }
    })
  ]);
  return {
    exportedAt: isoTime(/* @__PURE__ */ new Date()),
    customer: {
      ...customer,
      createdAt: isoTime(customer.createdAt),
      updatedAt: isoTime(customer.updatedAt)
    },
    rentals: rentals.map((r) => ({
      ...r,
      handOverDate: isoDateOrNull2(r.handOverDate),
      startDate: isoDate18(r.startDate),
      endDate: isoDateOrNull2(r.endDate),
      createdAt: isoTime(r.createdAt),
      updatedAt: isoTime(r.updatedAt)
    })),
    invoices: invoices.map((inv) => ({
      ...inv,
      issueDate: isoDate18(inv.issueDate),
      deliveryDate: isoDateOrNull2(inv.deliveryDate),
      dueDate: isoDate18(inv.dueDate),
      sentAt: isoTimeOrNull(inv.sentAt),
      createdAt: isoTime(inv.createdAt),
      updatedAt: isoTime(inv.updatedAt),
      lines: inv.lines.map((line) => ({ ...line, qty: Number(line.qty) }))
    })),
    entries: entries.map((e) => ({
      ...e,
      entryDate: isoDate18(e.entryDate),
      createdAt: isoTime(e.createdAt),
      updatedAt: isoTime(e.updatedAt)
    })),
    payments: payments.map((p) => ({
      ...p,
      date: isoDate18(p.date),
      createdAt: isoTime(p.createdAt)
    }))
  };
}
var PERSONAL_FIELDS = [
  "name",
  "businessId",
  "email",
  "phone",
  "address",
  "postalCode",
  "city",
  "notes"
];
async function eraseCustomer(customerId) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.customer.findUnique({ where: { id: customerId } });
    if (!before) throw notFound("Customer");
    const [openEntries, unpaidInvoices] = await Promise.all([
      tx.entry.aggregate({
        where: {
          customerId,
          status: "ACTIVE",
          paymentStatus: { in: ["INVOICED", "PENDING"] }
        },
        _count: { _all: true },
        _sum: { grossCents: true }
      }),
      tx.invoice.count({
        where: { customerId, status: { in: ["DRAFT", "SENT", "PARTIALLY_PAID"] } }
      })
    ]);
    if (openEntries._count._all > 0 || unpaidInvoices > 0) {
      throw new AppError(
        409,
        "HAS_OUTSTANDING",
        "Customer still has an outstanding balance or open invoices \u2014 settle, void or cancel them before erasure",
        {
          openEntries: openEntries._count._all,
          outstandingCents: openEntries._sum.grossCents ?? 0,
          unpaidInvoices
        }
      );
    }
    const erasedFields = PERSONAL_FIELDS.filter((field) => {
      const value = before[field];
      return typeof value === "string" && value.trim() !== "";
    });
    const customer = await tx.customer.update({
      where: { id: customerId },
      data: {
        name: `Erased customer #${customerId}`,
        businessId: null,
        email: null,
        phone: null,
        address: null,
        postalCode: null,
        city: null,
        notes: null,
        archived: true
      }
    });
    await tx.entry.updateMany({ where: { customerId, customerName: { not: null } }, data: { customerName: null } });
    await tx.rental.updateMany({ where: { customerId, customerName: { not: null } }, data: { customerName: null } });
    await tx.auditLog.updateMany({
      where: { entity: "customers", entityId: String(customerId) },
      data: { before: { redacted: "GDPR erasure" }, after: { redacted: "GDPR erasure" } }
    });
    return { customer, erasedFields: [...erasedFields] };
  });
}

// src/modules/gdpr/router.ts
var gdprRouter = Router29();
gdprRouter.use(requireAuth("ADMIN"));
var idParam11 = z27.object({ id: z27.coerce.number().int().positive() });
gdprRouter.get("/privacy-notice", async (_req, res, next) => {
  try {
    const { textEn, textFi } = await resolvePrivacyNotice();
    res.json({ textEn, textFi });
  } catch (err2) {
    next(err2);
  }
});
gdprRouter.get("/customers/:id/export", validate({ params: idParam11 }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const doc = await buildCustomerExport(id);
    await audit("EXPORT", "customers", id, void 0, {
      kind: "GDPR_EXPORT",
      rentals: doc.rentals.length,
      invoices: doc.invoices.length,
      entries: doc.entries.length,
      payments: doc.payments.length
    });
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="customer-${id}-data.json"`);
    res.send(JSON.stringify(doc, null, 2));
  } catch (err2) {
    next(err2);
  }
});
var EraseSchema = z27.object({ confirm: z27.boolean().optional() });
gdprRouter.post(
  "/customers/:id/erase",
  validate({ params: idParam11, body: EraseSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { confirm } = req.body;
      if (confirm !== true) {
        throw new AppError(
          400,
          "CONFIRM_REQUIRED",
          'Erasure is irreversible \u2014 send { "confirm": true } to proceed'
        );
      }
      const { customer, erasedFields } = await eraseCustomer(id);
      await audit("DELETE", "customers", id, { erasedFields }, customer);
      res.json({ customer });
    } catch (err2) {
      next(err2);
    }
  }
);

// src/modules/gdpr/public-page.ts
var WHATSAPP_EN = `WHATSAPP MESSAGES
The company's WhatsApp number is used by the owners and staff to record sales and expenses
through the official WhatsApp Business Platform (Meta). For each message we store the sender's
phone number, the message text, the time and our reply, so that every entry can be checked later.
Messages are processed by Meta as part of the WhatsApp service. We do not use WhatsApp for
marketing and we only answer numbers on our allow-list.`;
var WHATSAPP_FI = `WHATSAPP-VIESTIT
Yrityksen WhatsApp-numeroa k\xE4ytt\xE4v\xE4t omistajat ja henkil\xF6kunta myyntien ja kulujen
kirjaamiseen virallisen WhatsApp Business -alustan (Meta) kautta. Jokaisesta viestist\xE4
tallennamme l\xE4hett\xE4j\xE4n puhelinnumeron, viestin tekstin, ajan ja vastauksemme, jotta jokainen
kirjaus voidaan tarkistaa j\xE4lkik\xE4teen. Meta k\xE4sittelee viestit osana WhatsApp-palvelua.
Emme k\xE4yt\xE4 WhatsAppia markkinointiin ja vastaamme vain sallittujen numeroiden viesteihin.`;
var escapeHtml3 = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
async function publicPrivacyPage(_req, res, next) {
  try {
    const { textEn, textFi } = await resolvePrivacyNotice();
    const section = (lang, body) => `<section lang="${lang}"><pre>${escapeHtml3(body)}</pre></section>`;
    res.type("html").send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy policy \u2014 E Motion Works Oy</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 760px; margin: 0 auto; padding: 24px 16px; color: #111; background: #fff; line-height: 1.5; }
  pre { white-space: pre-wrap; font-family: inherit; margin: 0 0 16px; }
  hr { border: 0; border-top: 1px solid #ddd; margin: 32px 0; }
</style>
</head>
<body>
${section("en", `${textEn}

${WHATSAPP_EN}`)}
<hr>
${section("fi", `${textFi}

${WHATSAPP_FI}`)}
</body>
</html>`);
  } catch (err2) {
    next(err2);
  }
}

// src/app.ts
function serveWebApp(app2, dir) {
  app2.use(
    express.static(dir, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path6.sep}assets${path6.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=604800, immutable");
        }
      }
    })
  );
  app2.get(/^(?!\/api(\/|$)).*/, (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path6.join(dir, "index.html"));
  });
}
function createApp() {
  const app2 = express();
  app2.disable("x-powered-by");
  app2.set("trust proxy", 1);
  app2.use(helmet());
  app2.use(
    cors({
      origin: corsOrigins,
      credentials: true,
      allowedHeaders: ["Content-Type", "X-CSRF-Token"]
    })
  );
  if (!isTest) {
    app2.use(
      pinoHttp({
        logger,
        autoLogging: { ignore: (req) => req.url === "/api/health" }
      })
    );
  }
  app2.use(
    express.json({
      limit: "5mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app2.use(cookieParser());
  const api = express.Router();
  api.get("/health", (_req, res) => res.json({ ok: true, time: (/* @__PURE__ */ new Date()).toISOString() }));
  api.get("/privacy", publicPrivacyPage);
  api.use(attachUser);
  api.use(csrfProtect);
  api.use(blockAccountantWrites);
  api.use("/auth", authRouter);
  api.use("/users", usersRouter);
  api.use("/settings", settingsRouter);
  api.use("/lookups", lookupsRouter);
  api.use("/vocab", vocabRouter);
  api.use("/units", unitsRouter);
  api.use("/customers", customersRouter);
  api.use("/rentals", rentalsRouter);
  api.use("/entries", entriesRouter);
  api.use("/expenses", expensesRouter);
  api.use("/investments", investmentsRouter);
  api.use("/cash", cashRouter);
  api.use("/products", productsRouter);
  api.use("/stock", stockRouter);
  api.use("/pos", posRouter);
  api.use("/invoices", invoicesRouter);
  api.use("/dashboard", dashboardRouter);
  api.use("/vat", vatRouter);
  api.use("/partners", partnersRouter);
  api.use("/reports", reportsRouter);
  api.use("/whatsapp", whatsappRouter);
  api.use("/sheets", sheetsRouter);
  api.use("/claims", claimsRouter);
  api.use("/contracts", contractsRouter);
  api.use("/attachments", attachmentsRouter);
  api.use("/audit", auditRouter);
  api.use("/import", importRouter);
  api.use("/gdpr", gdprRouter);
  app2.use("/api", api);
  if (env.WEB_DIST) serveWebApp(app2, path6.resolve(env.WEB_DIST));
  app2.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "No such endpoint" } }));
  app2.use(errorHandler);
  return app2;
}

// src/index.ts
init_env();
init_logger();
init_db();
init_runner();
var app = createApp();
var server = app.listen(env.PORT, () => {
  logger.info(`E Motion Works API listening on http://localhost:${env.PORT}`);
});
startJobs().catch((err2) => logger.error({ err: err2 }, "job system failed to start"));
async function shutdown(signal) {
  logger.info({ signal }, "shutting down");
  server.close();
  await stopJobs();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
//# sourceMappingURL=index.js.map
