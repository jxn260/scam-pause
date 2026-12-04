export interface PoRequest {
  id: string;
  category: string;
  amount: number;
  hasQuote: boolean;
  approvedVendor: boolean;
  inScope: boolean;
  urgent: boolean;
}
export type PoDecision = 'approve' | 'reject' | 'exception';

/**
 * Practice approval rule (fictional, but mirrors common controls):
 * 1. Out of scope → reject.
 * 2. Over the quote threshold without a quote, or not an approved vendor → reject (get quotes / onboard first).
 * 3. Fits the remaining category budget → approve.
 * 4. Doesn't fit: urgent safety or site-down work → approve with a budget exception; otherwise → reject (defer).
 */
export function poDecision(r: PoRequest, remaining: number, quoteThreshold: number): { decision: PoDecision; reason: string } {
  if (!r.inScope) return { decision: 'reject', reason: "Out of scope. This isn't a charging-site asset. Point the host to their own vendors." };
  if (!r.approvedVendor || (r.amount > quoteThreshold && !r.hasQuote))
    return { decision: 'reject', reason: 'Controls first: there is no quote breakdown, or the vendor is not onboarded (COI, W-9, agreement). Get competing quotes or use an approved vendor.' };
  if (r.amount <= remaining) return { decision: 'approve', reason: 'In scope, quoted, approved vendor, and it fits the remaining budget.' };
  if (r.urgent) return { decision: 'exception', reason: 'Over the category budget, but this is safety or site-down work. Approve, and document a budget exception with the impact and an offset plan.' };
  return { decision: 'reject', reason: "Not urgent and over budget. Defer it to next quarter's plan, or fund it by cutting something else." };
}

export interface InvoiceLine {
  item: string;
  qty: number;
  rate: number;
}
export interface Invoice {
  id: string;
  invoiceNo: string;
  poId: string | null;
  lines: InvoiceLine[];
  statedTotal: number;
  received: Record<string, number>;
}
export interface Po {
  id: string;
  rates: Record<string, number>;
}
export type InvoiceError = 'duplicate' | 'wrong_rate' | 'work_not_done' | 'missing_po' | 'math_error';

/** Three-way match: invoice vs PO (rates) vs receipt (work actually completed), plus duplicate and math checks. */
export function auditInvoice(inv: Invoice, pos: Po[], paidNumbers: string[]): InvoiceError[] {
  const errors: InvoiceError[] = [];
  if (paidNumbers.includes(inv.invoiceNo)) errors.push('duplicate');
  const po = inv.poId ? pos.find((p) => p.id === inv.poId) : undefined;
  if (!po) errors.push('missing_po');
  else if (inv.lines.some((l) => po.rates[l.item] !== undefined && po.rates[l.item] !== l.rate)) errors.push('wrong_rate');
  if (inv.lines.some((l) => (inv.received[l.item] ?? 0) < l.qty)) errors.push('work_not_done');
  const sum = inv.lines.reduce((s, l) => s + l.qty * l.rate, 0);
  if (Math.abs(sum - inv.statedTotal) > 0.005) errors.push('math_error');
  return errors;
}

/** What should actually be paid: received quantities at PO rates (0 if duplicate or no PO). */
export function correctPayable(inv: Invoice, pos: Po[], paidNumbers: string[]): number {
  if (paidNumbers.includes(inv.invoiceNo)) return 0;
  const po = inv.poId ? pos.find((p) => p.id === inv.poId) : undefined;
  if (!po) return 0;
  return inv.lines.reduce((s, l) => s + Math.min(l.qty, inv.received[l.item] ?? 0) * (po.rates[l.item] ?? l.rate), 0);
}

/** Audit score 0..1: clean invoice approved = 1; otherwise Jaccard overlap of flagged vs actual errors. */
export function scoreAudit(actual: InvoiceError[], flagged: InvoiceError[]): number {
  if (!actual.length) return flagged.length ? 0 : 1;
  const inter = flagged.filter((f) => actual.includes(f)).length;
  const union = new Set([...actual, ...flagged]).size;
  return inter / union;
}

export interface CategoryBudget {
  id: string;
  budget: number;
  committed: number;
}

/** Budget landing: −25 per category whose non-exception spend exceeds its budget. */
export function budgetLanding(cats: CategoryBudget[], approvals: { category: string; amount: number; exception: boolean }[]): number {
  let over = 0;
  for (const c of cats) {
    const spend = c.committed + approvals.filter((a) => a.category === c.id && !a.exception).reduce((s, a) => s + a.amount, 0);
    if (spend > c.budget) over++;
  }
  return Math.max(0, 100 - over * 25);
}

/** Total: 40% PO decisions, 45% invoice audits, 15% budget landing. */
export function budgetGameScore(poAccuracy: number, auditAccuracy: number, landing: number): number {
  return Math.round(0.4 * poAccuracy + 0.45 * auditAccuracy + 0.15 * landing);
}
