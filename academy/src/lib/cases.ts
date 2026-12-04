import { mulberry32, randInt, shuffle, round } from './rng';

// ===================== Types =====================

export interface RootCause {
  id: string;
  text: string;
  planted: boolean;
}

export interface IssuesCase {
  id: string;
  kind: 'issues';
  title: string;
  disclaimer: string;
  prompt: string;
  slaTarget: number;
  budget: number;
  categories: string[];
  categoryNames: Record<string, string>;
  sites: { id: string; name: string; note: string; counts: Record<string, number> }[];
  metByCategory: Record<string, number>;
  costPerTicket: Record<string, number>;
  vendors: { name: string; sla: string }[];
  led: { costPerSite: number; reduction: number; sites: string[] };
  rootCauses: RootCause[];
}

export interface RenewalSite {
  id: string;
  name: string;
  stalls: number;
  sessions: number;
  rating: number;
  sentiment: 'happy' | 'mixed' | 'frustrated' | 'unresponsive';
  expiresIn: number;
  notes: string;
}
export interface RenewalsCase {
  id: string;
  kind: 'renewals';
  title: string;
  disclaimer: string;
  prompt: string;
  revenuePerSession: number;
  budget: number;
  visits: number;
  model: { baseChurn: Record<string, number>; ratingPivot: number; ratingFactor: number; minValuePerDollar: number; explain: string };
  sites: RenewalSite[];
  options: { id: string; site: string; name: string; cost: number; deltaChurn: number }[];
  rootCauses: RootCause[];
}

export type CaseData = IssuesCase | RenewalsCase;

// ===================== Issues analysis =====================

export function analyzeIssues(c: IssuesCase) {
  const catTotals = c.categories.map((cat) => ({ cat, name: c.categoryNames[cat] ?? cat, count: c.sites.reduce((s, x) => s + (x.counts[cat] ?? 0), 0), met: c.metByCategory[cat] ?? 0 }));
  const total = catTotals.reduce((s, x) => s + x.count, 0);
  const met = catTotals.reduce((s, x) => s + x.met, 0);
  const sla = total ? met / total : 0;
  const pareto = [...catTotals].sort((a, b) => b.count - a.count);
  let cum = 0;
  const paretoCum = pareto.map((x) => {
    cum += x.count;
    return { ...x, share: x.count / total, cumShare: cum / total, slaRate: x.count ? x.met / x.count : 1 };
  });
  const top3Share = paretoCum[Math.min(2, paretoCum.length - 1)]?.cumShare ?? 0;
  const siteTotals = c.sites.map((s) => ({ id: s.id, name: s.name, count: Object.values(s.counts).reduce((a, b) => a + b, 0) })).sort((a, b) => b.count - a.count);
  const spendByCat = catTotals.map((x) => ({ cat: x.cat, name: x.name, spend: x.count * (c.costPerTicket[x.cat] ?? 0) }));
  const spend = spendByCat.reduce((s, x) => s + x.spend, 0);
  const variance = spend - c.budget;
  const costPerTicket = total ? spend / total : 0;
  const neededMet = Math.ceil(c.slaTarget * total);

  // LED retrofit payback
  const ledCalls = c.sites.filter((s) => c.led.sites.includes(s.id)).reduce((s, x) => s + (x.counts.lighting ?? 0), 0);
  const avoidedPerQuarter = ledCalls * c.led.reduction;
  const savingsPerQuarter = avoidedPerQuarter * (c.costPerTicket.lighting ?? 0);
  const ledCost = c.led.costPerSite * c.led.sites.length;
  const paybackMonths = savingsPerQuarter > 0 ? ledCost / (savingsPerQuarter / 3) : Infinity;

  // Plan projection (stated assumptions): the LED retrofit removes its share of lighting calls, and fixing the
  // root causes (data corrections, communicated changes, a contracted vendor SLA with credits) lifts every
  // category currently under 80% to 92%.
  const IMPROVED = 0.92;
  const proj = catTotals.map((x) => {
    const count = x.cat === 'lighting' ? x.count - avoidedPerQuarter : x.count;
    const rate = x.count ? x.met / x.count : 1;
    return { cat: x.cat, count, met: count * (rate < 0.8 ? IMPROVED : rate) };
  });
  const projectedSla = proj.reduce((s, x) => s + x.met, 0) / proj.reduce((s, x) => s + x.count, 0);

  return {
    total,
    met,
    sla,
    gapPts: (c.slaTarget - sla) * 100,
    neededMet,
    pareto: paretoCum,
    top3Share,
    siteTotals,
    topSitesShare: siteTotals.slice(0, 4).reduce((s, x) => s + x.count, 0) / total,
    spendByCat,
    spend,
    variance,
    costPerTicket,
    led: { calls: ledCalls, avoidedPerQuarter, savingsPerQuarter, annualSavings: savingsPerQuarter * 4, cost: ledCost, paybackMonths },
    projectedSla,
    projectionNote: `Assumes the LED retrofit removes ${Math.round(c.led.reduction * 100)}% of lighting calls at the retrofit sites, and that fixing each root cause lifts every category under 80% SLA to 92%.`,
  };
}

// ===================== Renewals analysis =====================

export function churnRisk(c: RenewalsCase, s: RenewalSite): number {
  const base = c.model.baseChurn[s.sentiment] ?? 0.3;
  return Math.max(0.02, Math.min(0.95, base + (c.model.ratingPivot - s.rating) * c.model.ratingFactor));
}

export function analyzeRenewals(c: RenewalsCase) {
  const sites = c.sites.map((s) => {
    const annualRevenue = s.sessions * 12 * c.revenuePerSession;
    const risk = churnRisk(c, s);
    const atRisk = annualRevenue * risk;
    return { ...s, annualRevenue, risk, atRisk, priority: atRisk / Math.max(1, s.expiresIn) };
  });
  const ranked = [...sites].sort((a, b) => b.priority - a.priority);
  const visits = ranked.slice(0, c.visits).map((s) => s.id);
  const totalAtRisk = sites.reduce((s, x) => s + x.atRisk, 0);

  // Greedy allocation by value per dollar (zero-cost first), respecting budget and the minimum ratio
  const opts = c.options.map((o) => {
    const site = sites.find((s) => s.id === o.site)!;
    const value = site.annualRevenue * Math.min(o.deltaChurn, site.risk);
    return { ...o, value, ratio: o.cost === 0 ? Infinity : value / o.cost };
  });
  const sorted = [...opts].sort((a, b) => b.ratio - a.ratio || b.value - a.value);
  const chosen: typeof opts = [];
  let spent = 0;
  for (const o of sorted) {
    if (o.ratio < c.model.minValuePerDollar) continue;
    if (spent + o.cost > c.budget) continue;
    chosen.push(o);
    spent += o.cost;
  }
  const protectedValue = chosen.reduce((s, o) => s + o.value, 0);
  return { sites, ranked, visits, totalAtRisk, options: opts, allocation: chosen.map((o) => o.id), allocationDetail: chosen, spend: spent, reserve: c.budget - spent, protectedValue, atRiskAfter: totalAtRisk - protectedValue };
}

// ===================== Answer specs and grading =====================

export interface AnswerSpec {
  id: string;
  label: string;
  type: 'number' | 'select' | 'multi';
  unit?: string;
  options?: { id: string; label: string }[];
  /** For numbers: tolerance as a fraction of the model value (and absolute floor). */
  tol?: number;
  abs?: number;
}

export interface ModelAnswer {
  values: Record<string, number | string | string[]>;
  specs: AnswerSpec[];
  /** Eight slide titles that state the point. */
  slides: string[];
  headline: string;
}

const fmtMoney = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const fmtPct = (n: number, dp = 0) => `${(n * 100).toFixed(dp)}%`;

export function modelAnswer(c: CaseData): ModelAnswer {
  if (c.kind === 'issues') {
    const a = analyzeIssues(c);
    const top = a.pareto[0];
    const specs: AnswerSpec[] = [
      { id: 'sla', label: 'Overall SLA rate', type: 'number', unit: '%', tol: 0.02, abs: 0.6 },
      { id: 'topCat', label: 'Top category by ticket count', type: 'select', options: a.pareto.map((x) => ({ id: x.cat, label: x.name })) },
      { id: 'top3', label: 'Share of tickets in the top 3 categories', type: 'number', unit: '%', tol: 0.03, abs: 1 },
      { id: 'cpt', label: 'Average cost per ticket', type: 'number', unit: '$', tol: 0.02, abs: 3 },
      { id: 'variance', label: 'Spend vs budget (over = positive)', type: 'number', unit: '$', tol: 0.05, abs: 10 },
      { id: 'payback', label: 'LED retrofit payback', type: 'number', unit: 'months', tol: 0.1, abs: 0.3 },
    ];
    const values = {
      sla: round(a.sla * 100, 1),
      topCat: top.cat,
      top3: round(a.top3Share * 100, 1),
      cpt: round(a.costPerTicket, 0),
      variance: round(a.variance, 0),
      payback: round(a.led.paybackMonths, 1),
    };
    const slides = [
      `${c.title.replace(/ non-charging issues/i, '')}: SLA is ${fmtPct(a.sla)} against a ${fmtPct(c.slaTarget)} target, and four fixable root causes explain most of the gap`,
      `${a.pareto.slice(0, 3).map((x) => x.name).join(', ')} make up ${fmtPct(a.top3Share)} of the ${a.total} tickets`,
      `Four sites generate ${fmtPct(a.topSitesShare)} of the volume. This is a site problem, not a market problem`,
      `Root causes: stale app hours at a new site, aging lights, an uncommunicated gate change, and a vendor without an SLA`,
      `An LED retrofit at ${c.led.sites.length} sites costs ${fmtMoney(a.led.cost)} and pays back in ${a.led.paybackMonths.toFixed(1)} months`,
      `90-day plan: fix data this week, renegotiate the vendor SLA in 30 days, retrofit lighting in 60 days`,
      `Spend is ${fmtMoney(Math.abs(a.variance))} ${a.variance >= 0 ? 'over' : 'under'} budget today, and the retrofit funds itself within the quarter after`,
      `We'll track SLA weekly by category, repeat tickets by site, and cost per ticket. The plan projects about ${fmtPct(a.projectedSla)} SLA by day 90`,
    ];
    return { values, specs, slides, headline: slides[0] };
  }
  const a = analyzeRenewals(c);
  const specs: AnswerSpec[] = [
    { id: 'topSite', label: 'Top-priority site (revenue at risk ÷ months to expiry)', type: 'select', options: c.sites.map((s) => ({ id: s.id, label: s.name })) },
    { id: 'visits', label: `Your ${c.visits} month-one site visits`, type: 'multi', options: c.sites.map((s) => ({ id: s.id, label: s.name })) },
    { id: 'biggestRevenue', label: 'Annual revenue at the largest site', type: 'number', unit: '$', tol: 0.01, abs: 100 },
    { id: 'totalAtRisk', label: 'Total annual revenue at risk (model)', type: 'number', unit: '$', tol: 0.03, abs: 1000 },
    { id: 'allocation', label: `Upgrades you'd fund (≤ ${fmtMoney(c.budget)})`, type: 'multi', options: c.options.map((o) => ({ id: o.id, label: `${c.sites.find((s) => s.id === o.site)?.name}: ${o.name} (${fmtMoney(o.cost)})` })) },
  ];
  const biggest = [...a.sites].sort((x, y) => y.annualRevenue - x.annualRevenue)[0];
  const values = { topSite: a.ranked[0].id, visits: a.visits, biggestRevenue: round(biggest.annualRevenue), totalAtRisk: round(a.totalAtRisk), allocation: a.allocation };
  const name = (id: string) => c.sites.find((s) => s.id === id)?.name ?? id;
  const slides = [
    `${fmtMoney(a.totalAtRisk)} of annual revenue is at risk across ${c.sites.length} renewals. ${fmtMoney(a.spend)} of upgrades protects about ${fmtMoney(a.protectedValue)} of it`,
    `Priority order: ${a.ranked.slice(0, 3).map((s) => name(s.id)).join(', ')}, ranked by revenue at risk per month left`,
    `Month-one visits go to ${a.visits.map(name).join(', ')}, where risk and urgency are highest`,
    `${name(a.ranked[0].id)}: fix the root complaint before the renewal conversation, not during it`,
    `Budget: ${a.allocationDetail.map((o) => `${o.name} at ${name(o.site)}`).join('; ')}. We keep ${fmtMoney(a.reserve)} in reserve`,
    `Low-risk hosts (${a.ranked.slice(-2).map((s) => name(s.id)).join(', ')}): send expansion asks to deployment and renew early on goodwill`,
    `Renewal calendar: talks start 6 months out, with a monthly check-in for every host and quarterly reviews for the top three`,
    `We'll track renewal rate, host health score, rating and time to fix host-reported issues`,
  ];
  return { values, specs, slides, headline: slides[0] };
}

/** 0..1 credit for one answer. Numbers within tolerance = 1, within 2x tolerance = 0.5. Multi = Jaccard overlap. */
export function gradeAnswer(spec: AnswerSpec, model: number | string | string[], yours: string | string[] | undefined): number {
  if (yours === undefined || yours === '' || (Array.isArray(yours) && !yours.length)) return 0;
  if (spec.type === 'number') {
    const y = parseFloat(String(yours).replace(/[$,%\s]/g, ''));
    if (Number.isNaN(y)) return 0;
    const m = model as number;
    const tol = Math.max(Math.abs(m) * (spec.tol ?? 0.02), spec.abs ?? 0);
    const d = Math.abs(y - m);
    return d <= tol ? 1 : d <= 2 * tol ? 0.5 : 0;
  }
  if (spec.type === 'select') return yours === model ? 1 : 0;
  const ys = new Set(yours as string[]);
  const ms = new Set(model as string[]);
  const inter = [...ys].filter((x) => ms.has(x)).length;
  const union = new Set([...ys, ...ms]).size;
  return union ? inter / union : 0;
}

export function mathScore(m: ModelAnswer, answers: Record<string, string | string[]>): number {
  if (!m.specs.length) return 0;
  return Math.round((m.specs.reduce((s, spec) => s + gradeAnswer(spec, m.values[spec.id], answers[spec.id]), 0) / m.specs.length) * 100);
}

/** 0..4 rubric points: correct root causes picked minus decoys, scaled to the planted count. */
export function rootCauseScore(rcs: RootCause[], picked: string[]): number {
  const planted = rcs.filter((r) => r.planted).length;
  const right = picked.filter((id) => rcs.find((r) => r.id === id)?.planted).length;
  const wrong = picked.length - right;
  return Math.max(0, Math.round(((right - wrong) / Math.max(1, planted)) * 4));
}

/** Slide titles should state a point: long enough, and not a generic label. */
export function slideTitleIssues(title: string): string | null {
  const t = title.trim();
  if (!t) return 'Empty';
  if (/^(agenda|background|overview|introduction|summary|data|analysis|next steps|recommendations?|appendix|questions)$/i.test(t)) return 'This is a topic label. State the point instead';
  if (t.split(/\s+/).length < 5) return 'Too short to state a point';
  return null;
}

export const RUBRIC = [
  { id: 'focus', label: 'Focus: a clear answer up front, prioritized', max: 4 },
  { id: 'math', label: 'Math: correct and used to decide', max: 4 },
  { id: 'root', label: 'Root causes / key risks identified', max: 4 },
  { id: 'plan', label: 'Plan: owners, dates, budget-aware', max: 4 },
  { id: 'metrics', label: 'Metrics to track success', max: 2 },
  { id: 'delivery', label: 'Delivery: on time, crisp, confident', max: 2 },
] as const;

// ===================== Generator =====================

const SITE_POOL = ['Airport hotel garage', 'Midtown office garage', 'Lakeside grocery', 'Northpark retail', 'Riverwalk travel center', 'Uptown mall', 'Harbor outlet', 'Eastgate diner', 'Westfield cinema', 'Southpoint grocery', 'Old Town plaza', 'Tech campus garage'];
const CATS = ['lighting', 'access', 'app_info', 'amenities', 'cleanliness', 'signage', 'damage'];
const CAT_NAMES: Record<string, string> = { lighting: 'Lighting', access: 'Access / gate', app_info: 'App info', amenities: 'Host amenities', cleanliness: 'Cleanliness', signage: 'Signage', damage: 'Damage' };
const CITIES = ['Dallas', 'San Antonio', 'Phoenix', 'Denver', 'Atlanta', 'Miami', 'Charlotte', 'Las Vegas'];

export function generateIssuesCase(seed: number): IssuesCase {
  const rnd = mulberry32(seed);
  const city = CITIES[seed % CITIES.length];
  const nSites = randInt(rnd, 6, 9);
  const names = shuffle(rnd, SITE_POOL).slice(0, nSites);
  const sites = names.map((name, i) => ({ id: `S${i + 1}`, name, note: '', counts: Object.fromEntries(CATS.map((c) => [c, randInt(rnd, 0, c === 'damage' || c === 'cleanliness' ? 3 : 2)])) as Record<string, number> }));
  const rateFor: Record<string, number> = Object.fromEntries(CATS.map((c) => [c, 0.86 + rnd() * 0.1]));
  const pool = shuffle(rnd, ['appHours', 'gateChange', 'damageNoSla', 'cleaningScope'] as const).slice(0, 2);
  const rootCauses: RootCause[] = [];
  // Always plant aging lighting at 2 sites (that's what the LED lever addresses)
  const ledSites = [sites[0].id, sites[1].id];
  sites[0].counts.lighting += randInt(rnd, 10, 16);
  sites[1].counts.lighting += randInt(rnd, 8, 14);
  sites[0].note = sites[1].note = 'Original lighting, over 10 years old.';
  rateFor.lighting = 0.6 + rnd() * 0.1;
  rootCauses.push({ id: 'g-led', text: `Aging lighting at ${sites[0].name} and ${sites[1].name} drives repeat calls`, planted: true });
  const decoys: RootCause[] = [
    { id: 'd1', text: 'Charger hardware failures are driving tickets', planted: false },
    { id: 'd2', text: 'The market simply needs more staff, and no specific site stands out', planted: false },
  ];
  for (const p of pool) {
    if (p === 'appHours') {
      const s = sites[2];
      s.name = `${s.name} (new)`;
      s.note = 'Opened recently. Drivers report a locked gate at night while the app says 24/7.';
      s.counts.app_info += randInt(rnd, 9, 14);
      s.counts.access += randInt(rnd, 4, 8);
      rateFor.app_info = 0.4 + rnd() * 0.1;
      rootCauses.push({ id: 'g-app', text: `${s.name}: app hours don't match the real gate schedule`, planted: true });
    } else if (p === 'gateChange') {
      const s = sites[3];
      s.note = 'The garage operator changed the entry ramp. Tickets mention a closed entrance.';
      s.counts.access += randInt(rnd, 8, 12);
      rateFor.access = 0.4 + rnd() * 0.1;
      rootCauses.push({ id: 'g-gate', text: `${s.name}: an entry change was never communicated to drivers`, planted: true });
    } else if (p === 'damageNoSla') {
      for (const s of sites) s.counts.damage += randInt(rnd, 0, 1);
      rateFor.damage = 0.4 + rnd() * 0.1;
      rootCauses.push({ id: 'g-dmg', text: 'The damage vendor has no SLA in its contract', planted: true });
    } else {
      for (const s of sites.slice(0, 4)) s.counts.cleanliness += randInt(rnd, 1, 3);
      rateFor.cleanliness = 0.5 + rnd() * 0.1;
      rootCauses.push({ id: 'g-clean', text: "The cleaning scope is too thin for the busiest sites' traffic", planted: true });
    }
  }
  if (!pool.includes('cleaningScope')) decoys.push({ id: 'd3', text: 'The cleaning vendor is the main SLA problem', planted: false });
  const metByCategory = Object.fromEntries(CATS.map((c) => [c, Math.round(sites.reduce((s, x) => s + x.counts[c], 0) * rateFor[c])]));
  const costPerTicket = { lighting: randInt(rnd, 45, 60) * 10, access: randInt(rnd, 25, 35) * 10, app_info: 0, amenities: randInt(rnd, 10, 20) * 10, cleanliness: randInt(rnd, 15, 22) * 10, signage: randInt(rnd, 30, 45) * 10, damage: randInt(rnd, 40, 60) * 10 };
  const spend = CATS.reduce((s, c) => s + sites.reduce((a, x) => a + x.counts[c], 0) * costPerTicket[c as keyof typeof costPerTicket], 0);
  const budget = Math.round((spend * (0.95 + rnd() * 0.08)) / 1000) * 1000;
  const c: IssuesCase = {
    id: `gen-issues-${seed}`,
    kind: 'issues',
    title: `${city} non-charging issues`,
    disclaimer: 'Generated fictional practice case. Numbers are randomized from a template.',
    prompt: '',
    slaTarget: 0.9,
    budget,
    categories: CATS,
    categoryNames: CAT_NAMES,
    sites,
    metByCategory,
    costPerTicket,
    vendors: [{ name: 'Damage repair vendor', sla: pool.includes('damageNoSla') ? 'None in contract' : 'Respond within 48 h' }],
    led: { costPerSite: randInt(rnd, 5, 8) * 1000, reduction: 0.7 + randInt(rnd, 0, 3) * 0.05, sites: ledSites },
    rootCauses: shuffle(rnd, [...rootCauses, ...decoys]),
  };
  const a = analyzeIssues(c);
  c.prompt = `You've taken over ${city}. Over the last 90 days there were ${a.total} non-charging tickets across ${nSites} sites. The SLA rate is ${fmtPct(a.sla)} against a 90% target, and spend is ${fmtMoney(a.spend)} against a ${fmtMoney(budget)} budget. Present what's going on, why, and your 90-day plan. An LED retrofit costs ${fmtMoney(c.led.costPerSite)} per site and cuts about ${fmtPct(c.led.reduction)} of lighting calls.`;
  return c;
}

const HOST_POOL: { name: string; notes: string[] }[] = [
  { name: 'Airport hotel', notes: ['Wants guest parking validation', 'No restroom access after 10 pm'] },
  { name: 'Suburban grocery', notes: ['Happy, wants more stalls'] },
  { name: 'Outlet mall', notes: ['Dark lot, slow lighting repairs'] },
  { name: 'Travel center', notes: ['No shade, open to a canopy cost share'] },
  { name: 'Downtown restaurant', notes: ['Happy, wants more stalls'] },
  { name: 'Strip retail', notes: ['Unresponsive host, alternative site nearby'] },
  { name: 'Office campus', notes: ['Security concerns at night'] },
];

export function generateRenewalsCase(seed: number): RenewalsCase {
  const rnd = mulberry32(seed);
  const city = CITIES[(seed + 3) % CITIES.length];
  const picks = shuffle(rnd, HOST_POOL).slice(0, randInt(rnd, 5, 6));
  const sentimentFor = (n: string): RenewalSite['sentiment'] => (/Happy/.test(n) ? 'happy' : /Unresponsive/.test(n) ? 'unresponsive' : /Dark|Security/.test(n) ? 'frustrated' : 'mixed');
  const sites: RenewalSite[] = picks.map((h, i) => {
    const note = h.notes.join('. ');
    const sent = sentimentFor(note);
    return {
      id: `h${i + 1}`,
      name: `${city.split(' ')[0]} ${h.name}`,
      stalls: randInt(rnd, 4, 10) * 2,
      sessions: randInt(rnd, 10, 150) * 100,
      rating: round(sent === 'happy' ? 4.1 + rnd() * 0.5 : sent === 'mixed' ? 3.4 + rnd() * 0.5 : 2.9 + rnd() * 0.4, 1),
      sentiment: sent,
      expiresIn: randInt(rnd, 2, 12),
      notes: note,
    };
  });
  const options: RenewalsCase['options'] = [];
  let k = 1;
  for (const s of sites) {
    if (/validation/.test(s.notes)) options.push({ id: `o${k++}`, site: s.id, name: 'Parking validation (year 1)', cost: 4000, deltaChurn: 0.12 });
    if (/restroom/.test(s.notes)) options.push({ id: `o${k++}`, site: s.id, name: 'Restroom access agreement', cost: 0, deltaChurn: 0.1 });
    if (/Dark/.test(s.notes)) options.push({ id: `o${k++}`, site: s.id, name: 'LED lighting', cost: 8000, deltaChurn: 0.25 });
    if (/shade/.test(s.notes)) options.push({ id: `o${k++}`, site: s.id, name: 'Shade canopy (50/50 cost share)', cost: 15000, deltaChurn: 0.15 });
    if (/Security/.test(s.notes)) options.push({ id: `o${k++}`, site: s.id, name: 'Lighting + camera signage', cost: 9000, deltaChurn: 0.18 });
    options.push({ id: `o${k++}`, site: s.id, name: 'Seating', cost: 6000, deltaChurn: s.sentiment === 'happy' ? 0.01 : 0.04 });
    options.push({ id: `o${k++}`, site: s.id, name: 'Signage', cost: 3000, deltaChurn: s.sentiment === 'unresponsive' ? 0.05 : 0.02 });
  }
  const c: RenewalsCase = {
    id: `gen-renewals-${seed}`,
    kind: 'renewals',
    title: `${city} host renewals`,
    disclaimer: 'Generated fictional practice case. Numbers are randomized from a template.',
    prompt: '',
    revenuePerSession: randInt(rnd, 11, 16),
    budget: randInt(rnd, 4, 7) * 10000,
    visits: randInt(rnd, 3, 4),
    model: { baseChurn: { happy: 0.1, mixed: 0.3, frustrated: 0.5, unresponsive: 0.6 }, ratingPivot: 4, ratingFactor: 0.1, minValuePerDollar: 5, explain: 'The same practice risk model as the Houston case: base risk by sentiment, ±10 points per star from 4.0, priority = revenue at risk ÷ months to expiry, and fund by value per dollar (at least 5×).' },
    sites,
    options,
    rootCauses: [],
  };
  const a = analyzeRenewals(c);
  const top = a.ranked[0];
  c.rootCauses = shuffle(rnd, [
    { id: 'k1', text: `${top.name} is the top priority on revenue at risk per month left`, planted: true },
    { id: 'k2', text: `${[...a.sites].sort((x, y) => y.annualRevenue - x.annualRevenue)[0].name} carries the most revenue, so it needs protecting even if it isn't urgent`, planted: true },
    { id: 'k3', text: 'Happy hosts asking for more stalls are the biggest renewal risk', planted: false },
    { id: 'k4', text: 'Spend the whole budget on the single largest site', planted: false },
  ]);
  c.prompt = `You own ${sites.length} ${city} host sites with agreements expiring in ${Math.min(...sites.map((s) => s.expiresIn))} to ${Math.max(...sites.map((s) => s.expiresIn))} months. You have a ${fmtMoney(c.budget)} amenity budget, room for ${c.visits} site visits in month one, and ${fmtMoney(c.revenuePerSession)} average revenue per session. Present your visit plan, your budget allocation and the renewal plan for each host.`;
  return c;
}

export function generateCase(seed: number, template: 'issues' | 'renewals'): CaseData {
  return template === 'issues' ? generateIssuesCase(seed) : generateRenewalsCase(seed);
}
