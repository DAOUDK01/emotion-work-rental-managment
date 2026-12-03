import { prisma } from '../src/db.js';

/** Wipe all DATA tables (keeps seeded vocabulary: users, settings, rates, models,
 *  holders, methods, categories, prefixes, number sequences). */
export async function resetDataTables(): Promise<void> {
  const tables = [
    'payments', 'discounts', 'credit_note_lines', 'credit_notes', 'invoice_lines', 'invoices',
    'sale_lines', 'sales', 'stock_movements', 'entries', 'rentals', 'expenses', 'investments',
    'cash_handovers', 'whatsapp_messages', 'warranty_claims', 'contract_jobs', 'contracts',
    'attachments', 'product_barcodes', 'products', 'suppliers', 'units', 'customers',
    'import_batches', 'email_outbox', 'sync_log', 'audit_log', 'salaries',
  ];
  // MySQL truncates one table per statement and refuses tables other rows point at,
  // so switch foreign-key checks off on one connection (a batch transaction) meanwhile.
  await prisma.$transaction([
    prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0'),
    ...tables.map((t) => prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``)),
    prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1'),
  ]);
}
