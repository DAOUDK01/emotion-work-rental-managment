import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);

// prisma/seed.ts
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

// ../../packages/shared/src/types.ts
var DEFAULT_MODELS = [
  { code: "RENTAL", nameEn: "Rental", nameFi: "Vuokraus", sortOrder: 1 },
  { code: "REPAIR", nameEn: "Repair & maintenance", nameFi: "Korjaus ja huolto", sortOrder: 2 },
  { code: "SPARE_PARTS", nameEn: "Spare parts", nameFi: "Varaosat", sortOrder: 3 },
  { code: "UNIT_SALES", nameEn: "Unit sales", nameFi: "Laitemyynti", sortOrder: 4 },
  { code: "MISC", nameEn: "Miscellaneous", nameFi: "Muut", sortOrder: 5 },
  { code: "CONTRACT", nameEn: "Contract work", nameFi: "Sopimusty\xF6t", sortOrder: 6 }
];
var DEFAULT_RECEIVED_BY = ["Ahmed", "Salman", "Company Account", "Cash"];
var DEFAULT_PAYMENT_METHODS = [
  "Bank transfer",
  "Card",
  "MobilePay",
  "Revolut",
  "Wise",
  "PayPal",
  "Cash"
];
var DEFAULT_EXPENSE_CATEGORIES = [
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
var DEFAULT_UNIT_PREFIXES = [
  { prefix: "EE", brandName: "Ego Evo" },
  { prefix: "EE2", brandName: "Ego Evo 2" },
  { prefix: "EW", brandName: "Engwe" },
  { prefix: "FF", brandName: "Faafres" }
];

// ../../packages/shared/src/whatsapp.ts
var WHATSAPP_HELP_TEXT = [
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

// prisma/seed.ts
var prisma = new PrismaClient();
var DEFAULT_SETTINGS = {
  company: {
    name: "E Motion Works Oy",
    oldName: "E Motion Fix Oy",
    businessId: "",
    // Y-tunnus — the client must fill this in (Settings → Company)
    vatNumber: "",
    // FI + digits
    address: "",
    postalCode: "",
    city: "Turku",
    country: "Finland",
    phone: "",
    email: "",
    iban: "",
    // required on invoices — client must fill in
    bic: "",
    logoDataUrl: null
  },
  invoice: {
    numberingPrefix: "year",
    // "year" -> 2026-0001
    termsDaysDefault: 14,
    lateInterestTextEn: "Late payment interest according to the Finnish Interest Act (korkolaki).",
    lateInterestTextFi: "Viiv\xE4styskorko korkolain mukaan.",
    footerEn: "Thank you for your business!",
    footerFi: "Kiitos!",
    reminderDays: 7
  },
  vatDefaults: {
    byHolder: { "Company Account": true, Ahmed: false, Salman: false, Cash: false },
    warningText: "The accountant must confirm the VAT treatment of income without a VAT invoice."
  },
  cash: { alertAfterDays: 7 },
  units: { subtractRepairPartsFromPayback: false },
  pnl: {
    countUnitPurchasesAsCost: false,
    allocateSharedCostsByRevenue: false,
    partnerPayableForPersonalSpend: true
  },
  "whatsapp.allowedNumbers": [],
  whatsapp: { dailySummary: false, groupFeatureFlag: false },
  googleSheets: { enabled: false, sheetId: "" },
  smtp: {},
  pos: { receiptWidthMm: 80, askCustomer: false }
};
async function main() {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value }
    });
  }
  const vatRates = [
    { rateBp: 2400, validFrom: "2013-01-01", label: "General rate (history)", isDefault: true },
    { rateBp: 2550, validFrom: "2024-09-01", label: "General rate", isDefault: true }
  ];
  for (const r of vatRates) {
    await prisma.vatRate.upsert({
      where: { rateBp_validFrom: { rateBp: r.rateBp, validFrom: /* @__PURE__ */ new Date(`${r.validFrom}T00:00:00Z`) } },
      update: { label: r.label, isDefault: r.isDefault },
      create: { ...r, validFrom: /* @__PURE__ */ new Date(`${r.validFrom}T00:00:00Z`) }
    });
  }
  const zeroExists = await prisma.vatRate.findFirst({ where: { rateBp: 0 } });
  if (!zeroExists) {
    await prisma.vatRate.create({
      data: {
        rateBp: 0,
        validFrom: /* @__PURE__ */ new Date("2013-01-01T00:00:00Z"),
        label: "0 % (exempt / reverse charge)",
        isDefault: false
      }
    });
  }
  for (const t of [
    { rateBp: 2e3, validFrom: "2014-01-01" },
    { rateBp: 1800, validFrom: "2027-01-01" }
  ]) {
    const exists = await prisma.taxRate.findFirst({
      where: { validFrom: /* @__PURE__ */ new Date(`${t.validFrom}T00:00:00Z`) }
    });
    if (!exists) {
      await prisma.taxRate.create({ data: { rateBp: t.rateBp, validFrom: /* @__PURE__ */ new Date(`${t.validFrom}T00:00:00Z`) } });
    }
  }
  for (const m of DEFAULT_MODELS) {
    await prisma.businessModel.upsert({
      where: { code: m.code },
      update: {},
      create: { ...m, isSystem: true, active: m.code !== "CONTRACT" }
      // contract work activates later
    });
  }
  const holderKinds = {
    Ahmed: "PARTNER",
    Salman: "PARTNER",
    "Company Account": "COMPANY",
    Cash: "CASHBOX"
  };
  let order = 1;
  for (const name of DEFAULT_RECEIVED_BY) {
    await prisma.moneyHolder.upsert({
      where: { name },
      update: {},
      create: { name, kind: holderKinds[name] ?? "OTHER", sortOrder: order++, isSystem: true }
    });
  }
  order = 1;
  for (const name of DEFAULT_PAYMENT_METHODS) {
    await prisma.paymentMethod.upsert({
      where: { name },
      update: {},
      create: {
        name,
        sortOrder: order++,
        isSystem: true,
        defaultVatInvoice: name === "Bank transfer" || name === "Card"
      }
    });
  }
  order = 1;
  for (const c of DEFAULT_EXPENSE_CATEGORIES) {
    await prisma.expenseCategory.upsert({
      where: { nameEn: c.nameEn },
      update: {},
      create: { ...c, sortOrder: order++, isSystem: true }
    });
  }
  for (const p of DEFAULT_UNIT_PREFIXES) {
    await prisma.unitPrefix.upsert({ where: { prefix: p.prefix }, update: {}, create: p });
  }
  const password = process.env.SEED_ADMIN_PASSWORD || "ChangeMe!123";
  const passwordHash = await bcrypt.hash(password, 12);
  const users = [
    { email: "ahmed@emotionworks.fi", name: "Ahmed", role: "ADMIN" },
    { email: "salman@emotionworks.fi", name: "Salman", role: "ADMIN" },
    { email: "accountant@emotionworks.fi", name: "Accountant", role: "ACCOUNTANT" }
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash, language: "EN" }
    });
  }
  for (const key of ["INVOICE", "RECEIPT", "CREDIT_NOTE", "CLAIM"]) {
    await prisma.numberSequence.upsert({ where: { key }, update: {}, create: { key, nextValue: 1 } });
  }
  console.log("Seed complete.");
  console.log("Sign in with ahmed@emotionworks.fi / salman@emotionworks.fi");
  console.log(`Password: the SEED_ADMIN_PASSWORD env value${process.env.SEED_ADMIN_PASSWORD ? "" : ' (default "ChangeMe!123")'} \u2014 change it after first login.`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
}).finally(() => prisma.$disconnect());
//# sourceMappingURL=seed.js.map
