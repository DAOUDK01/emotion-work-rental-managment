import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Plus, ScanBarcode, Trash2 } from 'lucide-react';
import { api, ApiError, qs } from '@/lib/api';
import { addVatToNet } from '@emotionfix/shared';
import { centsToInput, fmtEUR } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/misc';
import { Table, TBody, TD, TDMoney, TFoot, TH, THead, TR } from '@/components/ui/table';
import { cn } from '@/components/ui/utils';
import { SearchCombobox } from './SearchCombobox';
import { useWedgeScanner } from './useWedgeScanner';
import {
  blankLine,
  editorLineMath,
  fmtVatRate,
  nextLineKey,
  parseQty,
  vatBreakdown,
  type EditorLine,
  type EditorLineMath,
  type InvoiceLanguage,
  type ProductHit,
} from './types';

interface LinesEditorProps {
  lines: EditorLine[];
  setLines: React.Dispatch<React.SetStateAction<EditorLine[]>>;
  language: InvoiceLanguage;
  vatOptions: number[];
  defaultVatBp: number;
  /** Line-level problems shown after a submit attempt (key → message). */
  lineErrors: Record<string, string>;
  error?: string | null;
  scanEnabled: boolean;
  /** true = unit prices / discounts are typed WITHOUT VAT (VAT added on top). */
  exclVat: boolean;
}

function productName(p: Pick<ProductHit, 'nameEn' | 'nameFi'>, language: InvoiceLanguage): string {
  return language === 'FI' ? (p.nameFi ?? p.nameEn) : p.nameEn;
}

const wrapTH = 'h-auto whitespace-normal py-2 leading-tight';

function CardField({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={htmlFor} className="block text-2xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

/** DRAFT invoice lines: product search / barcode scan / free text, live totals. */
export function LinesEditor({
  lines,
  setLines,
  language,
  vatOptions,
  defaultVatBp,
  lineErrors,
  error,
  scanEnabled,
  exclVat,
}: LinesEditorProps) {
  const { t } = useTranslation('invoices');

  const addProduct = useCallback(
    (product: ProductHit) => {
      setLines((prev) => {
        const existing = prev.find((l) => l.productId === product.id);
        if (existing) {
          const qty = parseQty(existing.qty) ?? 0;
          return prev.map((l) => (l.key === existing.key ? { ...l, qty: String(Math.round((qty + 1) * 100) / 100) } : l));
        }
        const fresh: EditorLine = {
          key: nextLineKey(),
          productId: product.id,
          productSku: product.sku,
          description: productName(product, language),
          qty: '1',
          // product cards are priced without VAT; older VAT-inclusive invoices take the gross
          unitPrice: centsToInput(
            exclVat ? product.priceCents : addVatToNet(product.priceCents, product.vatRateBp).grossCents,
          ),
          discount: '',
          vatRateBp: product.vatRateBp,
          isLabour: !product.trackStock,
        };
        // replace a single untouched blank line instead of appending after it
        if (prev.length === 1 && !prev[0].productId && !prev[0].description.trim() && !prev[0].unitPrice.trim()) {
          return [fresh];
        }
        return [...prev, fresh];
      });
    },
    [setLines, language, exclVat],
  );

  const lookupBarcode = useCallback(
    async (code: string) => {
      try {
        const { product } = await api.get<{ product: ProductHit }>(`/products/barcode/${encodeURIComponent(code)}`);
        addProduct(product);
        toast.success(t('lines.added', { name: productName(product, language) }));
      } catch (err) {
        if (err instanceof ApiError && (err.status === 404 || err.code === 'UNKNOWN_BARCODE')) {
          toast.error(t('lines.unknownBarcode', { code }));
        } else {
          toast.error(err instanceof Error ? err.message : t('common:common.errorTitle'));
        }
      }
    },
    [addProduct, language, t],
  );

  useWedgeScanner((code) => void lookupBarcode(code), scanEnabled);

  const update = (key: string, patch: Partial<EditorLine>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const maths = useMemo(() => lines.map((l) => editorLineMath(l, exclVat)), [lines, exclVat]);
  const valid = maths.filter((m): m is EditorLineMath => m !== null);
  const breakdown = vatBreakdown(valid);
  const totalGross = valid.reduce((s, m) => s + m.grossCents, 0);
  const totalNet = valid.reduce((s, m) => s + m.netCents, 0);

  const unitPriceLabel = t(exclVat ? 'lines.unitPriceExclVat' : 'lines.unitPrice');
  const discountLabel = t(exclVat ? 'lines.discountExclVat' : 'lines.discount');

  // the same inputs render in the wide table and in the narrow-screen cards
  const descriptionInput = (line: EditorLine, n: number, lineError: string | undefined) => (
    <Input
      aria-label={t('lines.descriptionN', { n })}
      aria-invalid={Boolean(lineError) || undefined}
      value={line.description}
      maxLength={300}
      placeholder={t('lines.descriptionPlaceholder')}
      onChange={(e) => update(line.key, { description: e.target.value })}
    />
  );
  const lineBadges = (line: EditorLine, lineError: string | undefined) =>
    line.productSku || lineError ? (
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        {line.productSku ? <Badge variant="outline">{line.productSku}</Badge> : null}
        {lineError ? <span className="text-2xs font-medium text-destructive">{lineError}</span> : null}
      </div>
    ) : null;
  const qtyInput = (line: EditorLine, n: number) => (
    <Input
      id={`${line.key}-qty`}
      aria-label={t('lines.qtyN', { n })}
      inputMode="decimal"
      className="px-2 text-right tabular-nums"
      value={line.qty}
      onChange={(e) => update(line.key, { qty: e.target.value })}
    />
  );
  const priceInput = (line: EditorLine, n: number) => (
    <Input
      id={`${line.key}-price`}
      aria-label={t('lines.unitPriceN', { n })}
      inputMode="decimal"
      placeholder="0.00"
      className="px-2 text-right tabular-nums"
      value={line.unitPrice}
      onChange={(e) => update(line.key, { unitPrice: e.target.value })}
    />
  );
  const discountInput = (line: EditorLine, n: number) => (
    <Input
      id={`${line.key}-discount`}
      aria-label={t('lines.discountN', { n })}
      inputMode="decimal"
      placeholder="0.00"
      className="px-2 text-right tabular-nums"
      value={line.discount}
      onChange={(e) => update(line.key, { discount: e.target.value })}
    />
  );
  const vatSelect = (line: EditorLine, n: number) => (
    <Select
      id={`${line.key}-vat`}
      aria-label={t('lines.vatN', { n })}
      className="px-2"
      value={line.vatRateBp}
      onChange={(e) => update(line.key, { vatRateBp: Number(e.target.value) })}
    >
      {vatOptions.map((bp) => (
        <option key={bp} value={bp}>
          {fmtVatRate(bp)}
        </option>
      ))}
    </Select>
  );
  const labourBox = (line: EditorLine, n: number, className = 'mt-2.5') => (
    <input
      type="checkbox"
      aria-label={t('lines.labourN', { n })}
      className={cn('h-4 w-4 rounded border-input accent-[hsl(var(--primary))]', className)}
      checked={line.isLabour}
      onChange={(e) => update(line.key, { isLabour: e.target.checked })}
    />
  );
  const lineTotal = (math: EditorLineMath | null) => (
    <>
      {math ? fmtEUR(math.grossCents) : '–'}
      {math ? (
        <div className="text-2xs font-normal text-muted-foreground">
          {t('lines.vatPart', { amount: fmtEUR(math.vatCents) })}
        </div>
      ) : null}
    </>
  );
  const removeButton = (line: EditorLine, n: number) => (
    <Button variant="ghost" size="icon" aria-label={t('lines.removeN', { n })} onClick={() => remove(line.key)}>
      <Trash2 className="h-4 w-4" />
    </Button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchCombobox<ProductHit>
          className="flex-1"
          ariaLabel={t('lines.productSearch')}
          placeholder={t('lines.productSearchPlaceholder')}
          queryKey={(term) => ['products', 'list', 'invoice-search', term]}
          fetcher={async (term) =>
            (
              await api.get<{ products: ProductHit[] }>(
                '/products' + qs({ q: term || undefined, active: 'true', pageSize: 8 }),
              )
            ).products
          }
          itemKey={(p) => p.id}
          renderItem={(p) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate font-medium">{productName(p, language)}</div>
                <div className="text-2xs text-muted-foreground">
                  {p.sku}
                  {p.stockQty !== null ? ` · ${t('lines.inStock', { qty: p.stockQty })}` : ''}
                </div>
              </div>
              <span className="shrink-0 tabular-nums">
                {fmtEUR(exclVat ? p.priceCents : addVatToNet(p.priceCents, p.vatRateBp).grossCents)}
              </span>
            </div>
          )}
          onPick={addProduct}
          onEnterNoMatch={(code) => void lookupBarcode(code)}
          emptyText={t('lines.noProducts')}
        />
        <Button variant="outline" onClick={() => setLines((prev) => [...prev, blankLine(defaultVatBp)])}>
          <Plus className="h-4 w-4" /> {t('lines.addFreeText')}
        </Button>
      </div>
      <p className="flex items-center gap-1.5 text-2xs text-muted-foreground">
        <ScanBarcode className="h-3.5 w-3.5" aria-hidden /> {t('lines.scanHint')}
      </p>

      {lines.length === 0 ? (
        <div
          className={cn(
            'rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground',
            error && 'border-destructive text-destructive',
          )}
        >
          {t('lines.empty')}
        </div>
      ) : (
        <>
          {/* wide screens: one table row per line (fixed columns so long headers wrap instead of squeezing inputs) */}
          <Table className="hidden table-fixed xl:table">
            <colgroup>
              <col />
              <col className="w-[4.75rem]" />
              <col className="w-[7.5rem]" />
              <col className="w-[7.5rem]" />
              <col className="w-[6.5rem]" />
              <col className="w-[4.5rem]" />
              <col className="w-[7.5rem]" />
              <col className="w-12" />
            </colgroup>
            <THead>
              <TR>
                <TH className={wrapTH}>{t('lines.description')}</TH>
                <TH className={wrapTH}>{t('lines.qty')}</TH>
                <TH className={wrapTH}>{unitPriceLabel}</TH>
                <TH className={wrapTH}>{discountLabel}</TH>
                <TH className={wrapTH}>{t('lines.vat')}</TH>
                <TH className={cn(wrapTH, 'text-center')}>{t('lines.labour')}</TH>
                <TH className={cn(wrapTH, 'text-right')}>{t('lines.lineTotal')}</TH>
                <TH className={wrapTH}>
                  <span className="sr-only">{t('common:common.actions')}</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {lines.map((line, index) => {
                const math = maths[index];
                const lineError = lineErrors[line.key];
                const n = index + 1;
                return (
                  <TR key={line.key} className="align-top hover:bg-transparent">
                    <TD>
                      {descriptionInput(line, n, lineError)}
                      {lineBadges(line, lineError)}
                    </TD>
                    <TD>{qtyInput(line, n)}</TD>
                    <TD>{priceInput(line, n)}</TD>
                    <TD>{discountInput(line, n)}</TD>
                    <TD>{vatSelect(line, n)}</TD>
                    <TD className="text-center">{labourBox(line, n)}</TD>
                    <TDMoney className="pt-4 font-medium">{lineTotal(math)}</TDMoney>
                    <TD>{removeButton(line, n)}</TD>
                  </TR>
                );
              })}
            </TBody>
            <TFoot>
              <TR>
                <TD colSpan={6} className="text-right font-normal text-muted-foreground">
                  {t('totals.net')}
                </TD>
                <TDMoney>{fmtEUR(totalNet)}</TDMoney>
                <TD />
              </TR>
              {breakdown.map((row) => (
                <TR key={row.rateBp}>
                  <TD colSpan={6} className="text-right font-normal text-muted-foreground">
                    {t('totals.vatAt', { rate: fmtVatRate(row.rateBp), base: fmtEUR(row.netCents) })}
                  </TD>
                  <TDMoney className="font-normal">{fmtEUR(row.vatCents)}</TDMoney>
                  <TD />
                </TR>
              ))}
              <TR>
                <TD colSpan={6} className="text-right">
                  {t('totals.gross')}
                </TD>
                <TDMoney className="text-base">{fmtEUR(totalGross)}</TDMoney>
                <TD />
              </TR>
            </TFoot>
          </Table>

          {/* narrower screens: one card per line with labelled fields */}
          <div className="space-y-3 xl:hidden">
            {lines.map((line, index) => {
              const math = maths[index];
              const lineError = lineErrors[line.key];
              const n = index + 1;
              return (
                <div key={line.key} className="rounded-xl border border-border/80 bg-card p-3 shadow-xs">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      {descriptionInput(line, n, lineError)}
                      {lineBadges(line, lineError)}
                    </div>
                    {removeButton(line, n)}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <CardField label={t('lines.qty')} htmlFor={`${line.key}-qty`}>
                      {qtyInput(line, n)}
                    </CardField>
                    <CardField label={unitPriceLabel} htmlFor={`${line.key}-price`}>
                      {priceInput(line, n)}
                    </CardField>
                    <CardField label={discountLabel} htmlFor={`${line.key}-discount`}>
                      {discountInput(line, n)}
                    </CardField>
                    <CardField label={t('lines.vat')} htmlFor={`${line.key}-vat`}>
                      {vatSelect(line, n)}
                    </CardField>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3 border-t border-border/70 pt-3">
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      {labourBox(line, n, 'mt-0')}
                      {t('lines.labour')}
                    </label>
                    <div className="text-right font-medium tabular-nums">{lineTotal(math)}</div>
                  </div>
                </div>
              );
            })}
            <dl className="space-y-2 rounded-xl border border-border/80 bg-surface/60 p-3 text-sm">
              <div className="flex justify-between gap-3 text-muted-foreground">
                <dt>{t('totals.net')}</dt>
                <dd className="tabular-nums font-semibold text-foreground">{fmtEUR(totalNet)}</dd>
              </div>
              {breakdown.map((row) => (
                <div key={row.rateBp} className="flex justify-between gap-3 text-muted-foreground">
                  <dt>{t('totals.vatAt', { rate: fmtVatRate(row.rateBp), base: fmtEUR(row.netCents) })}</dt>
                  <dd className="tabular-nums text-foreground">{fmtEUR(row.vatCents)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-border/70 pt-2 font-semibold">
                <dt>{t('totals.gross')}</dt>
                <dd className="text-base tabular-nums">{fmtEUR(totalGross)}</dd>
              </div>
            </dl>
          </div>
        </>
      )}
      {error ? <p className="text-2xs font-medium text-destructive">{error}</p> : null}
    </div>
  );
}
