import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);

// prisma/demo-seed.ts
import { PrismaClient } from "@prisma/client";

// ../../packages/shared/src/money.ts
function roundHalfAwayFromZero(value) {
  if (!Number.isFinite(value)) throw new Error(`Cannot round non-finite value: ${value}`);
  const sign = value < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(value));
}
function assertCents(cents) {
  if (!Number.isInteger(cents)) throw new Error(`Amount must be integer cents, got ${cents}`);
  if (!Number.isSafeInteger(cents)) throw new Error(`Amount out of safe range: ${cents}`);
}

// ../../packages/shared/src/vat.ts
function assertRateBp(rateBp) {
  if (!Number.isInteger(rateBp) || rateBp < 0 || rateBp > 1e4) {
    throw new Error(`Invalid VAT rate (basis points): ${rateBp}`);
  }
}
function splitGross(grossCents, rateBp) {
  assertCents(grossCents);
  assertRateBp(rateBp);
  const vatCents = rateBp === 0 ? 0 : roundHalfAwayFromZero(grossCents * rateBp / (1e4 + rateBp));
  return { grossCents, vatCents, netCents: grossCents - vatCents, rateBp };
}

// ../../packages/shared/src/dates.ts
var ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function assertISODate(d2) {
  if (!ISO_DATE_RE.test(d2)) throw new Error(`Invalid ISO date: "${d2}"`);
}
function atNoon(d2) {
  assertISODate(d2);
  return /* @__PURE__ */ new Date(`${d2}T12:00:00Z`);
}
function toISO(dt) {
  return dt.toISOString().slice(0, 10);
}
function todayInHelsinki(now = /* @__PURE__ */ new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" }).format(now);
}
function addDays(d2, days) {
  const dt = atNoon(d2);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toISO(dt);
}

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

// prisma/demo-seed.ts
if (process.env.DATABASE_URL) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace("@localhost:", "@127.0.0.1:");
}
process.env.TOKIO_WORKER_THREADS ||= "2";
var prisma = new PrismaClient();
var RATE = 2550;
function d(offsetDays) {
  return /* @__PURE__ */ new Date(`${addDays(todayInHelsinki(), offsetDays)}T00:00:00Z`);
}
async function main() {
  const marker = "[DEMO]";
  const oldCustomers = await prisma.customer.findMany({ where: { notes: marker } });
  const oldUnits = await prisma.unit.findMany({ where: { notes: marker } });
  const customerIds = oldCustomers.map((c) => c.id);
  const unitIds = oldUnits.map((u) => u.id);
  const demoEntry = {
    OR: [{ customerId: { in: customerIds } }, { unitId: { in: unitIds } }, { description: { startsWith: marker } }]
  };
  await prisma.payment.deleteMany({ where: { entry: demoEntry } });
  await prisma.discountRecord.deleteMany({ where: { entry: demoEntry } });
  await prisma.entry.deleteMany({ where: demoEntry });
  await prisma.rental.deleteMany({ where: { OR: [{ customerId: { in: customerIds } }, { unitId: { in: unitIds } }] } });
  await prisma.investment.deleteMany({ where: { OR: [{ unitId: { in: unitIds } }, { note: marker }, { expense: { notes: marker } }] } });
  await prisma.stockMovement.deleteMany({ where: { OR: [{ notes: marker }, { product: { category: marker } }] } });
  await prisma.expense.deleteMany({ where: { notes: marker } });
  await prisma.productBarcode.deleteMany({ where: { product: { category: marker } } });
  await prisma.product.deleteMany({ where: { category: marker } });
  await prisma.cashHandover.deleteMany({ where: { note: marker } });
  await prisma.warrantyClaim.deleteMany({ where: { notes: marker } });
  await prisma.unit.deleteMany({ where: { id: { in: unitIds } } });
  await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
  if (process.argv.includes("--remove")) {
    console.log("Demo data removed (everything marked [DEMO]).");
    return;
  }
  const [models, holders, methods, categories] = await Promise.all([
    prisma.businessModel.findMany(),
    prisma.moneyHolder.findMany(),
    prisma.paymentMethod.findMany(),
    prisma.expenseCategory.findMany()
  ]);
  const need = (row, what) => {
    if (!row) throw new Error(`Demo seed needs ${what} \u2014 run the base seed first`);
    return row.id;
  };
  const model = (code) => need(models.find((m) => m.code === code), `business model ${code}`);
  const holder = (name) => need(holders.find((h) => h.name === name), `money holder "${name}"`);
  const method = (name) => need(methods.find((m) => m.name === name), `payment method "${name}"`);
  const category = (nameEn) => need(categories.find((c) => c.nameEn === nameEn), `expense category "${nameEn}"`);
  ["RENTAL", "REPAIR", "SPARE_PARTS", "UNIT_SALES"].forEach(model);
  ["Ahmed", "Salman", "Company Account", "Cash"].forEach(holder);
  ["Cash", "Bank transfer", "MobilePay", "Card"].forEach(method);
  ["Rent", "Tools", "Spare parts (stock)", "Accounting", "Marketing", "Utilities"].forEach(category);
  const mkCustomer = (data) => prisma.customer.create({ data: { ...data, type: data.type ?? "INDIVIDUAL", notes: marker } });
  const lucky = await mkCustomer({ name: "Aino Demo", email: "aino@example.com" });
  const subhan = await mkCustomer({ name: "Mikko Demo" });
  const bikeOy = await mkCustomer({ name: "TurkuBikes Demo Oy", type: "BUSINESS", businessId: "0244683-1", email: "billing@example.com", language: "FI" });
  const roberto = await mkCustomer({ name: "Roberto Demo" });
  const mkUnit = (data) => prisma.unit.create({
    data: {
      code: data.code,
      brand: data.brand,
      category: data.category,
      purchaseDate: d(data.purchaseDate),
      purchaseCents: data.purchaseCents,
      ownerId: holder(data.owner),
      paidById: holder(data.owner),
      status: data.status ?? "AVAILABLE",
      inclusions: "2 batteries + charger",
      notes: marker
    }
  });
  const u1 = await mkUnit({ code: "EE2-DEMO01", brand: "Ego Evo 2", category: "E_SCOOTER", purchaseDate: -120, purchaseCents: 65e3, owner: "Ahmed", status: "ON_RENT" });
  const u2 = await mkUnit({ code: "EW-DEMO02", brand: "Engwe EP-2 Pro", category: "E_BIKE", purchaseDate: -110, purchaseCents: 7e4, owner: "Salman", status: "ON_RENT" });
  const u3 = await mkUnit({ code: "FF-DEMO03", brand: "Faafres F20", category: "E_BIKE", purchaseDate: -95, purchaseCents: 48e3, owner: "Ahmed", status: "AVAILABLE" });
  const u4 = await mkUnit({ code: "EE-DEMO04", brand: "Ego Evo", category: "E_SCOOTER", purchaseDate: -90, purchaseCents: 59e3, owner: "Salman", status: "IN_REPAIR" });
  for (const [u, owner] of [[u1, "Ahmed"], [u2, "Salman"], [u3, "Ahmed"], [u4, "Salman"]]) {
    await prisma.investment.create({
      data: { date: u.purchaseDate, holderId: holder(owner), category: "UNITS", amountCents: u.purchaseCents, unitId: u.id, auto: true, note: marker }
    });
  }
  async function income(args) {
    const grossAfter = args.gross - (args.discount ?? 0);
    const vat = args.vatInvoice ? splitGross(grossAfter, RATE) : { vatCents: 0, netCents: grossAfter };
    const customer = args.customerId ? await prisma.customer.findUnique({ where: { id: args.customerId } }) : null;
    const entry = await prisma.entry.create({
      data: {
        entryDate: d(args.day),
        modelId: model(args.modelCode),
        unitId: args.unitId ?? null,
        customerId: args.customerId ?? null,
        description: `${marker} ${args.description}`,
        grossCents: grossAfter,
        discountCents: args.discount ?? 0,
        discountReason: args.discountReason ?? null,
        vatInvoice: args.vatInvoice ?? false,
        vatRateBp: RATE,
        vatCents: vat.vatCents,
        netCents: vat.netCents,
        labourCents: args.labour ?? null,
        partsCents: args.parts ?? null,
        paymentStatus: args.status ?? "PAID",
        paymentMethodId: args.methodName ? method(args.methodName) : null,
        receivedById: args.receivedBy ? holder(args.receivedBy) : null,
        segment: customer?.type ?? "INDIVIDUAL",
        source: "WEB"
      }
    });
    if ((args.discount ?? 0) > 0) {
      await prisma.discountRecord.create({
        data: { date: entry.entryDate, amountCents: args.discount, reason: args.discountReason, modelId: entry.modelId, entryId: entry.id }
      });
    }
    if (entry.paymentStatus === "PAID" && entry.receivedById) {
      await prisma.payment.create({
        data: { date: entry.entryDate, amountCents: grossAfter, methodId: entry.paymentMethodId, receivedById: entry.receivedById, entryId: entry.id }
      });
    }
    return entry;
  }
  const rentalPlan = [
    // [weeksAgo, u1 rent, u2 rent, repairs that week]
    [9, 9e3, 12e3, 6e3],
    [8, 7e3, 15e3, 8e3],
    [7, 12e3, 9e3, 12550],
    [6, 1e4, 18e3, 4500],
    [5, 8e3, 11e3, 9e3],
    [4, 10500, 14e3, 7e3],
    [3, 12e3, 16e3, 12e3],
    [2, 9500, 13500, 15e3],
    [1, 15e3, 17500, 8e3],
    [0, 4500, 25100, 6e3]
  ];
  for (const [weeksAgo, r1, r2, rep] of rentalPlan) {
    const base = -7 * weeksAgo;
    await income({ day: base - 5, modelCode: "RENTAL", gross: r1, unitId: u1.id, customerId: subhan.id, description: `Rental week, ${u1.code}`, receivedBy: weeksAgo % 2 ? "Salman" : "Company Account", methodName: weeksAgo % 2 ? "Cash" : "Bank transfer", vatInvoice: weeksAgo % 2 === 0 });
    await income({ day: base - 3, modelCode: "RENTAL", gross: r2, unitId: u2.id, customerId: lucky.id, description: `Rental week, ${u2.code}`, receivedBy: weeksAgo % 3 ? "Ahmed" : "Company Account", methodName: weeksAgo % 3 ? "MobilePay" : "Bank transfer", vatInvoice: weeksAgo % 3 === 0 });
    await income({ day: base - 2, modelCode: "REPAIR", gross: rep, customerId: roberto.id, description: "Repair job", labour: Math.round(rep * 0.6), parts: rep - Math.round(rep * 0.6), receivedBy: "Company Account", methodName: "Card", vatInvoice: true });
  }
  await income({ day: -4, modelCode: "SPARE_PARTS", gross: 1500, customerId: roberto.id, description: "Brake pads", discount: 200, discountReason: "Autumn promo", receivedBy: "Cash", methodName: "Cash" });
  await income({ day: -9, modelCode: "SPARE_PARTS", gross: 4300, description: "Tyre + tube", receivedBy: "Ahmed", methodName: "Cash" });
  await income({ day: -15, modelCode: "UNIT_SALES", gross: 52e3, description: "Used e-bike sold", receivedBy: "Company Account", methodName: "Bank transfer", vatInvoice: true });
  await income({ day: -12, modelCode: "RENTAL", gross: 25100, unitId: u2.id, customerId: bikeOy.id, description: "Monthly rental \u2014 invoice sent", status: "INVOICED", vatInvoice: true });
  await income({ day: -6, modelCode: "RENTAL", gross: 12550, unitId: u1.id, customerId: roberto.id, description: "Rental \u2014 payment pending", status: "PENDING" });
  await prisma.rental.create({
    data: {
      unitId: u2.id,
      customerId: bikeOy.id,
      startDate: d(-30),
      endDate: d(0),
      periodText: "monthly",
      amountCents: 25100,
      recurring: true,
      agreementSigned: true,
      notes: marker,
      source: "WEB"
    }
  });
  const expensePlan = [
    [-60, "Rent", "Business space rent", "Landlord Oy", 165e3, "Company Account", true],
    [-45, "Tools", "Tyre machine", "Motonet", 15e3, "Ahmed", true],
    [-30, "Spare parts (stock)", "Controller batch (5 pcs)", "AliExpress", 20500, "Salman", false],
    [-25, "Accounting", "Accounting services", "Inspirit Accounting", 4393, "Company Account", true],
    [-20, "Marketing", "Facebook ads", "Meta", 5e3, "Company Account", true],
    [-10, "Spare parts (stock)", "Brake pads (10 pcs)", "Sahko", 6275, "Ahmed", true],
    [-5, "Utilities", "Electricity", "Turku Energia", 8900, "Company Account", true]
  ];
  for (const [day, cat, desc, vendor, gross, paidBy, receipt] of expensePlan) {
    const reclaim = receipt ? Math.round(gross * RATE / (1e4 + RATE)) : 0;
    const paidByHolder = holders.find((h) => h.id === holder(paidBy));
    const expense = await prisma.expense.create({
      data: {
        expenseDate: d(day),
        categoryId: category(cat),
        description: desc,
        vendor,
        grossCents: gross,
        vatRateBp: RATE,
        hasValidReceipt: receipt,
        reclaimableVatCents: reclaim,
        paidById: paidByHolder.id,
        notes: marker,
        source: "WEB"
      }
    });
    if (paidByHolder.kind === "PARTNER") {
      await prisma.investment.create({
        data: {
          date: d(day),
          holderId: paidByHolder.id,
          category: cat === "Tools" ? "TOOLS" : cat === "Spare parts (stock)" ? "SPARE_PARTS" : "EXPENSES",
          amountCents: gross,
          expenseId: expense.id,
          auto: true,
          note: marker
        }
      });
    }
  }
  await prisma.investment.create({
    data: { date: d(-100), holderId: holder("Ahmed"), category: "CASH_INJECTED", amountCents: 15e4, note: `${marker} starting capital` }
  });
  await prisma.investment.create({
    data: { date: d(-100), holderId: holder("Salman"), category: "CASH_INJECTED", amountCents: 1e5, note: `${marker} starting capital` }
  });
  await prisma.cashHandover.create({
    data: { date: d(-8), fromHolderId: holder("Salman"), toHolderId: holder("Company Account"), amountCents: 2e4, note: marker }
  });
  const productsPlan = [
    ["P-DEMO01", "Brake pad set", "Jarrupalasarja", 700, 1500, 24, true, "6416453061668"],
    ["P-DEMO02", 'Inner tube 10"', 'Sis\xE4rengas 10"', 450, 1200, 15, true, null],
    ["P-DEMO03", "Controller 60V", "Ohjain 60V", 4100, 7900, 6, true, null],
    ["P-DEMO04", "Throttle", "Kaasukahva", 800, 1900, 10, true, null],
    ["P-DEMO05", "Tyre change labour", "Renkaanvaihtoty\xF6", 0, 3500, 0, false, null],
    ["P-DEMO06", "Diagnosis", "Vianm\xE4\xE4ritys", 0, 2e3, 0, false, null]
  ];
  for (const [sku, nameEn, nameFi, cost, price, stock, track, ean] of productsPlan) {
    const product = await prisma.product.create({
      data: {
        sku,
        nameEn: `${nameEn}`,
        nameFi: nameFi ?? void 0,
        category: marker,
        costCents: cost || null,
        // product cards are priced WITHOUT VAT (the plan lists the shelf price incl. VAT)
        priceCents: price - Math.round(price * RATE / (1e4 + RATE)),
        vatRateBp: RATE,
        trackStock: track,
        reorderLevel: track ? 5 : 0,
        location: "A1"
      }
    });
    if (ean && !await prisma.productBarcode.findUnique({ where: { barcode: ean } })) {
      await prisma.productBarcode.create({ data: { productId: product.id, barcode: ean, type: "EAN13" } });
    }
    if (track && stock > 0) {
      await prisma.stockMovement.create({
        data: { productId: product.id, type: "IMPORT", qty: stock, unitCostCents: cost || null, notes: marker }
      });
    }
  }
  await prisma.warrantyClaim.create({
    data: {
      caseNumber: "WC-DEMO-0001",
      company: "Engwe Warranty EU",
      customerId: lucky.id,
      unitId: u2.id,
      description: "Battery cell failure under warranty",
      status: "SUBMITTED",
      claimedCents: 18e3,
      submittedAt: d(-14),
      notes: marker
    }
  });
  console.log("Demo data seeded. Everything is marked [DEMO]; rerunning this script replaces it.");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
}).finally(() => prisma.$disconnect());
//# sourceMappingURL=demo-seed.js.map
