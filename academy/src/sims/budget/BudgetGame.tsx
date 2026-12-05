import { Bar, Button, Card, Choice, Fictional, Page, Pill, Stat, money } from '../../components/ui';
import data from '../../content/sims/budget.json';
import { recordSim } from '../../lib/progress';
import { auditInvoice, budgetGameScore, budgetLanding, correctPayable, poDecision, scoreAudit, type Invoice, type InvoiceError, type Po, type PoDecision, type PoRequest } from '../../lib/budget';

const POS = data.pos as unknown as Po[];
import { useSaved, useStore } from '../../store';

type PoItem = PoRequest & { kind: 'po'; vendor: string; text: string };
type InvItem = Invoice & { kind: 'invoice'; vendor: string };
type Item = PoItem | InvItem;
const ITEMS = data.items as unknown as Item[];
interface Result {
  id: string;
  kind: 'po' | 'invoice';
  score: number; // 0..1
  yours: string;
  key: string;
  reason: string;
  leakage?: number;
}

export default function BudgetGame() {
  const { update } = useStore();
  const [i, setI] = useSaved('sim:budget:i', -1);
  const [approvals, setApprovals] = useSaved<{ category: string; amount: number; exception: boolean }[]>('sim:budget:approvals', []);
  const [results, setResults] = useSaved<Result[]>('sim:budget:results', []);
  const [flags, setFlags] = useSaved<InvoiceError[]>('sim:budget:flags', []);
  const [feedback, setFeedback] = useSaved<Result | null>('sim:budget:feedback', null);

  const spent = (cat: string) => (data.categories.find((c) => c.id === cat)?.committed ?? 0) + approvals.filter((a) => a.category === cat).reduce((s, a) => s + a.amount, 0);
  const remaining = (cat: string) => (data.categories.find((c) => c.id === cat)?.budget ?? 0) - spent(cat);
  const item: Item | undefined = ITEMS[i];
  const done = i >= data.items.length;

  const budgetPanel = (
    <Card className="mb-3 !p-3">
      <div className="mb-2 text-xs font-semibold uppercase text-slate-500">{data.quarter} · spend vs budget</div>
      <div className="space-y-2">
        {data.categories.map((c) => {
          const s = spent(c.id);
          return (
            <div key={c.id}>
              <div className="flex justify-between text-sm">
                <span>{c.name}</span>
                <span className={`tabular-nums ${s > c.budget ? 'font-semibold text-rose-600' : 'text-slate-600'}`}>
                  {money(s)} / {money(c.budget)}
                </span>
              </div>
              <Bar value={(s / c.budget) * 100} color={s > c.budget ? 'bg-rose-500' : s / c.budget > 0.9 ? 'bg-amber-500' : 'bg-brand-600'} />
            </div>
          );
        })}
      </div>
    </Card>
  );

  const next = () => {
    setFeedback(null);
    setFlags([]);
    setI(i + 1);
  };

  const decidePo = (d: PoDecision) => {
    const r = item as PoItem;
    const key = poDecision(r, remaining(r.category), data.quoteThreshold);
    if (d !== 'reject') setApprovals([...approvals, { category: r.category, amount: r.amount, exception: d === 'exception' }]);
    const res: Result = { id: r.id, kind: 'po', score: d === key.decision ? 1 : 0, yours: d, key: key.decision, reason: key.reason };
    setResults([...results, res]);
    setFeedback(res);
  };

  const submitAudit = () => {
    const inv = item as unknown as Invoice;
    const actual = auditInvoice(inv, POS, data.paidInvoiceNumbers);
    const s = scoreAudit(actual, flags);
    const billed = inv.statedTotal;
    const payable = correctPayable(inv, POS, data.paidInvoiceNumbers);
    const leakage = flags.length === 0 ? Math.max(0, billed - payable) : 0;
    const label = (e: InvoiceError[]) => (e.length ? e.map((x) => data.errorTypes.find((t) => t.id === x)!.label).join(', ') : 'Clean: approve');
    const res: Result = { id: inv.id, kind: 'invoice', score: s, yours: label(flags), key: label(actual), reason: actual.length ? `Pay ${money(payable)} of ${money(billed)} billed after corrections (or send it back for a corrected invoice).` : 'All three documents match: approve for payment.', leakage };
    setResults([...results, res]);
    setFeedback(res);
  };

  if (i === -1)
    return (
      <Page title="Budget & Invoice Audit" back="/practice">
        <Fictional text={data.disclaimer} />
        <Card className="mb-3">
          <p className="text-[15px]">You own the non-charging maintenance budget for the quarter. Requests and invoices come in one at a time.</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-slate-600">
            <li><strong>PO requests:</strong> approve, reject, or approve with a budget exception. Practice rule: quotes are required above {money(data.quoteThreshold)}, and vendors must be onboarded.</li>
            <li><strong>Invoices:</strong> do a three-way match (PO rate card, work received, invoice) and flag every error, or approve a clean one.</li>
            <li>Score: 40% PO decisions, 45% audits, 15% landing on budget.</li>
          </ul>
        </Card>
        {budgetPanel}
        <Button className="w-full" onClick={() => setI(0)}>Start the quarter</Button>
      </Page>
    );

  if (done) {
    const pos = results.filter((r) => r.kind === 'po');
    const invs = results.filter((r) => r.kind === 'invoice');
    const poAcc = (pos.reduce((s, r) => s + r.score, 0) / Math.max(1, pos.length)) * 100;
    const auAcc = (invs.reduce((s, r) => s + r.score, 0) / Math.max(1, invs.length)) * 100;
    const land = budgetLanding(data.categories, approvals);
    const total = budgetGameScore(poAcc, auAcc, land);
    const leak = invs.reduce((s, r) => s + (r.leakage ?? 0), 0);
    return (
      <Page title="Quarter close" back="/practice">
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Stat label="Score" value={total} />
          <Stat label="Overpaid" value={money(leak)} sub="paid on bad invoices" />
          <Stat label="PO decisions" value={Math.round(poAcc)} />
          <Stat label="Invoice audits" value={Math.round(auAcc)} />
        </div>
        {budgetPanel}
        <div className="space-y-2">
          {results.map((r) => (
            <Card key={r.id} className="!p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium">{r.id}</span>
                <Pill tone={r.score >= 0.99 ? 'emerald' : r.score > 0 ? 'amber' : 'rose'}>{Math.round(r.score * 100)}</Pill>
              </div>
              <div className="mt-1 text-sm"><span className="text-slate-500">You:</span> {r.yours}</div>
              <div className="text-sm"><span className="text-slate-500">Key:</span> {r.key}</div>
              <p className="mt-1 text-sm text-slate-600">{r.reason}</p>
            </Card>
          ))}
        </div>
        <Button className="mt-4 w-full" onClick={() => { setI(-1); setApprovals([]); setResults([]); }}>Play again</Button>
      </Page>
    );
  }

  // Record the score once, the moment the last item is answered
  const finishIfLast = () => {
    if (i === data.items.length - 1) {
      const pos = results.filter((r) => r.kind === 'po');
      const invs = results.filter((r) => r.kind === 'invoice');
      const poAcc = (pos.reduce((s, r) => s + r.score, 0) / Math.max(1, pos.length)) * 100;
      const auAcc = (invs.reduce((s, r) => s + r.score, 0) / Math.max(1, invs.length)) * 100;
      update((p, day) => recordSim(p, 'budget', budgetGameScore(poAcc, auAcc, budgetLanding(data.categories, approvals)), day));
    }
    next();
  };

  return (
    <Page title={`Item ${i + 1} of ${data.items.length}`} back="/practice">
      {budgetPanel}
      {item.kind === 'po' ? (
        <Card>
          <div className="flex items-center justify-between">
            <Pill tone="brand">PO request {item.id}</Pill>
            <span className="text-lg font-semibold">{money(item.amount)}</span>
          </div>
          <div className="mt-2 font-medium">{item.vendor}</div>
          <div className="text-xs text-slate-500">
            Category: {data.categories.find((c) => c.id === item.category)?.name} · remaining {money(remaining(item.category))}
          </div>
          <p className="mt-2 text-[15px]">{item.text}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={item.hasQuote ? 'emerald' : 'rose'}>{item.hasQuote ? 'Quote attached' : 'No quote'}</Pill>
            <Pill tone={item.approvedVendor ? 'emerald' : 'rose'}>{item.approvedVendor ? 'Approved vendor' : 'Not onboarded'}</Pill>
            {item.urgent && <Pill tone="amber">Safety / site down</Pill>}
          </div>
          {!feedback && (
            <div className="mt-4 grid gap-2">
              <Button onClick={() => decidePo('approve')}>Approve</Button>
              <Button variant="secondary" onClick={() => decidePo('exception')}>Approve with budget exception</Button>
              <Button variant="secondary" onClick={() => decidePo('reject')}>Reject / defer</Button>
            </div>
          )}
        </Card>
      ) : (
        <Card>
          <div className="flex items-center justify-between">
            <Pill tone="violet">Invoice {item.invoiceNo}</Pill>
            <span className="text-lg font-semibold">{money(item.statedTotal)}</span>
          </div>
          <div className="mt-2 font-medium">{item.vendor}</div>
          <div className="text-xs text-slate-500">PO: {item.poId ?? 'none referenced'} · Paid invoice log: {data.paidInvoiceNumbers.join(', ')}</div>
          <div className="mt-3 space-y-2">
            {item.lines.map((l) => {
              const po = POS.find((p) => p.id === item.poId);
              const poRate = po ? po.rates[l.item] : undefined;
              return (
                <div key={l.item} className="rounded-xl bg-slate-100 p-2.5 text-sm">
                  <div className="font-medium">{l.item}</div>
                  <div className="mt-1 grid grid-cols-2 gap-x-2 text-slate-700">
                    <span>Invoice: {l.qty} × {money(l.rate)}</span>
                    <span>= {money(l.qty * l.rate)}</span>
                    <span>PO rate: {poRate !== undefined ? money(poRate) : '—'}</span>
                    <span>Received: {(item.received as Record<string, number>)[l.item] ?? 0}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {!feedback && (
            <>
              <div className="mb-1.5 mt-4 text-sm font-semibold text-slate-600">Flag every error (or none to approve)</div>
              <div className="space-y-1.5">
                {data.errorTypes.map((e) => (
                  <Choice key={e.id} label={e.label} selected={flags.includes(e.id as InvoiceError)} onClick={() => setFlags(flags.includes(e.id as InvoiceError) ? flags.filter((f) => f !== e.id) : [...flags, e.id as InvoiceError])} />
                ))}
              </div>
              <Button className="mt-3 w-full" onClick={submitAudit}>{flags.length ? `Reject with ${flags.length} flag(s)` : 'Approve for payment'}</Button>
            </>
          )}
        </Card>
      )}
      {feedback && (
        <Card className={`mt-3 ${feedback.score >= 0.99 ? 'border-emerald-400 bg-emerald-50' : 'border-amber-400 bg-amber-50'}`}>
          <div className="font-semibold">{feedback.score >= 0.99 ? 'Correct' : feedback.score > 0 ? 'Partly right' : 'Not quite'}</div>
          <div className="mt-1 text-sm"><span className="text-slate-500">Key:</span> {feedback.key}</div>
          <p className="mt-1 text-sm">{feedback.reason}</p>
          <Button className="mt-3 w-full" onClick={finishIfLast}>{i === data.items.length - 1 ? 'Close the quarter' : 'Next ›'}</Button>
        </Card>
      )}
    </Page>
  );
}
