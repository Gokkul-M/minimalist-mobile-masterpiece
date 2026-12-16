import { effectiveCap, localDate, money, type Borrow, type Entry, type Goal, type Holding, type Loan, type Asset } from '@/store/ledger';
import { loanMath } from '@/components/debts';

export type SummaryPeriod = 'week' | 'month' | 'year';

type SummaryState = {
  profile: { name?: string; currency?: string } | null;
  entries: Entry[];
  goals: Goal[];
  holdings: Holding[];
  borrows: Borrow[];
  loans: Loan[];
  assets: Asset[];
  budgets: Record<string, number>;
  globalCap: number;
  rollover: boolean;
};

/** Machine-readable summary that other apps, shortcuts and AI assistants can consume. Bump `schema` on breaking changes. */
export type LedgerSummary = {
  schema: 'ledgerly.summary/v1';
  generatedAt: string;
  period: { kind: SummaryPeriod; from: string; to: string; label: string };
  currency: string;
  totals: { income: number; expenses: number; saved: number; invested: number; transfers: number; net: number; savingsRate: number | null };
  previous: { expenses: number; changePct: number | null };
  topCategories: { category: string; amount: number; share: number }[];
  budgets: { category: string; limit: number; spent: number; status: 'ok' | 'near' | 'over' }[];
  overallBudget: { limit: number; spent: number; status: 'ok' | 'near' | 'over' } | null;
  largestExpenses: { title: string; amount: number; date: string; category: string }[];
  goals: { name: string; saved: number; target: number; progress: number; deadline: string | null }[];
  balances: { investments: number; assets: number; borrowedOutstanding: number; loanOutstanding: number };
  highlights: string[];
};

const round = (n: number) => Math.round(n * 100) / 100;
const sum = (xs: Entry[], type: Entry['type']) => round(xs.filter((e) => e.type === type).reduce((a, e) => a + e.amount, 0));
const status = (spent: number, limit: number): 'ok' | 'near' | 'over' => (spent > limit ? 'over' : spent >= limit * 0.8 ? 'near' : 'ok');

/** First and last day (inclusive) of the period containing `now`, plus the same-length period before it. */
export function periodRange(kind: SummaryPeriod, now = new Date()) {
  let from: Date, to: Date, prevFrom: Date, prevTo: Date, label: string;
  if (kind === 'week') {
    // Weeks run Monday–Sunday.
    const offset = (now.getDay() + 6) % 7;
    from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 12);
    to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6, 12);
    prevFrom = new Date(from.getFullYear(), from.getMonth(), from.getDate() - 7, 12);
    prevTo = new Date(from.getFullYear(), from.getMonth(), from.getDate() - 1, 12);
    label = `Week of ${from.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  } else if (kind === 'year') {
    from = new Date(now.getFullYear(), 0, 1, 12);
    to = new Date(now.getFullYear(), 11, 31, 12);
    prevFrom = new Date(now.getFullYear() - 1, 0, 1, 12);
    prevTo = new Date(now.getFullYear() - 1, 11, 31, 12);
    label = String(now.getFullYear());
  } else {
    from = new Date(now.getFullYear(), now.getMonth(), 1, 12);
    to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 12);
    prevFrom = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);
    prevTo = new Date(now.getFullYear(), now.getMonth(), 0, 12);
    label = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }
  return { from: localDate(from), to: localDate(to), prevFrom: localDate(prevFrom), prevTo: localDate(prevTo), label };
}

export function buildSummary(s: SummaryState, kind: SummaryPeriod = 'month', now = new Date()): LedgerSummary {
  const currency = s.profile?.currency || 'USD';
  const range = periodRange(kind, now);
  const inRange = (from: string, to: string) => s.entries.filter((e) => e.date >= from && e.date <= to);
  const cur = inRange(range.from, range.to);
  const prev = inRange(range.prevFrom, range.prevTo);
  const income = sum(cur, 'income');
  const expenses = sum(cur, 'expense');
  const saved = sum(cur, 'saving');
  const invested = sum(cur, 'investment');
  const previousExpenses = sum(prev, 'expense');
  const byCat = new Map<string, number>();
  for (const e of cur) if (e.type === 'expense') byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
  const topCategories = [...byCat.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, amount]) => ({ category, amount: round(amount), share: expenses ? round((amount / expenses) * 100) : 0 }));
  // Budgets are monthly, so they are only reported for a month summary.
  const budgets = kind === 'month'
    ? Object.entries(s.budgets).filter(([, limit]) => limit > 0).map(([category, limit]) => {
        const spent = round(byCat.get(category) ?? 0);
        return { category, limit, spent, status: status(spent, limit) };
      })
    : [];
  const cap = kind === 'month' ? effectiveCap(s, now) : 0;
  const summary: LedgerSummary = {
    schema: 'ledgerly.summary/v1',
    generatedAt: now.toISOString(),
    period: { kind, from: range.from, to: range.to, label: range.label },
    currency,
    totals: {
      income, expenses, saved, invested,
      transfers: sum(cur, 'transfer'),
      net: round(income - expenses - saved - invested),
      savingsRate: income > 0 ? round(((income - expenses) / income) * 100) : null,
    },
    previous: { expenses: previousExpenses, changePct: previousExpenses > 0 ? round(((expenses - previousExpenses) / previousExpenses) * 100) : null },
    topCategories,
    budgets,
    overallBudget: cap ? { limit: cap, spent: expenses, status: status(expenses, cap) } : null,
    largestExpenses: cur.filter((e) => e.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 3)
      .map((e) => ({ title: e.title, amount: e.amount, date: e.date, category: e.category })),
    goals: s.goals.map((g) => ({ name: g.name, saved: g.saved, target: g.target, progress: g.target ? round(Math.min(100, (g.saved / g.target) * 100)) : 0, deadline: g.deadline || null })),
    balances: {
      investments: round(s.holdings.reduce((a, h) => a + h.currentValue, 0)),
      assets: round(s.assets.reduce((a, x) => a + x.value, 0)),
      borrowedOutstanding: round(s.borrows.reduce((a, b) => a + Math.max(0, b.amount - b.repaid), 0)),
      loanOutstanding: round(s.loans.reduce((a, l) => a + loanMath(l).balance, 0)),
    },
    highlights: [],
  };
  summary.highlights = highlights(summary);
  return summary;
}

function highlights(x: LedgerSummary): string[] {
  const m = (n: number) => money(n, x.currency);
  const out: string[] = [];
  const t = x.totals;
  if (!t.income && !t.expenses) return ['No income or expenses recorded for this period yet.'];
  if (t.savingsRate !== null) out.push(t.savingsRate >= 0 ? `Kept ${Math.round(t.savingsRate)}% of income after expenses.` : `Spent ${m(t.expenses - t.income)} more than came in.`);
  if (x.previous.changePct !== null) out.push(`Spending is ${Math.abs(Math.round(x.previous.changePct))}% ${x.previous.changePct > 0 ? 'higher' : 'lower'} than the previous ${x.period.kind}.`);
  const top = x.topCategories[0];
  if (top) out.push(`Biggest category: ${top.category} at ${m(top.amount)} (${Math.round(top.share)}% of spending).`);
  for (const b of x.budgets.filter((b) => b.status === 'over')) out.push(`${b.category} is over budget by ${m(b.spent - b.limit)}.`);
  if (x.overallBudget?.status === 'over') out.push(`Overall spending is over the ${m(x.overallBudget.limit)} monthly limit.`);
  else if (x.overallBudget) out.push(`${m(Math.max(0, x.overallBudget.limit - x.overallBudget.spent))} left of the ${m(x.overallBudget.limit)} monthly limit.`);
  return out;
}

/** Short plain-text summary for messaging apps, notes and AI assistants. */
export function summaryText(x: LedgerSummary): string {
  const m = (n: number) => money(n, x.currency);
  const t = x.totals;
  const lines = [
    `Ledgerly summary · ${x.period.label}`,
    '',
    `Income: ${m(t.income)}`,
    `Expenses: ${m(t.expenses)}`,
    ...(t.saved ? [`Saved: ${m(t.saved)}`] : []),
    ...(t.invested ? [`Invested: ${m(t.invested)}`] : []),
    `Net: ${t.net >= 0 ? '+' : '−'}${m(Math.abs(t.net))}`,
  ];
  if (x.topCategories.length) {
    lines.push('', 'Top spending:');
    for (const c of x.topCategories) lines.push(`• ${c.category}: ${m(c.amount)} (${Math.round(c.share)}%)`);
  }
  if (x.budgets.length) {
    lines.push('', 'Budgets:');
    for (const b of x.budgets) lines.push(`• ${b.category}: ${m(b.spent)} of ${m(b.limit)}${b.status === 'over' ? ' (over)' : b.status === 'near' ? ' (almost used)' : ''}`);
  }
  const active = x.goals.filter((g) => g.saved < g.target);
  if (active.length) {
    lines.push('', 'Goals:');
    for (const g of active) lines.push(`• ${g.name}: ${m(g.saved)} of ${m(g.target)} (${Math.round(g.progress)}%)`);
  }
  if (x.highlights.length) lines.push('', ...x.highlights);
  return lines.join('\n');
}

/** Markdown version for notes apps, docs and chat tools that render it. */
export function summaryMarkdown(x: LedgerSummary): string {
  const m = (n: number) => money(n, x.currency);
  const t = x.totals;
  const rows = [['Income', t.income], ['Expenses', t.expenses], ['Saved', t.saved], ['Invested', t.invested], ['Net', t.net]] as const;
  const out = [`## Ledgerly summary · ${x.period.label}`, '', '| | Amount |', '|---|---:|', ...rows.map(([k, v]) => `| ${k} | ${m(v)} |`)];
  if (x.topCategories.length) out.push('', '### Top spending', ...x.topCategories.map((c) => `- **${c.category}**: ${m(c.amount)} (${Math.round(c.share)}%)`));
  if (x.budgets.length) out.push('', '### Budgets', ...x.budgets.map((b) => `- ${b.category}: ${m(b.spent)} / ${m(b.limit)}${b.status === 'over' ? ' ⚠️ over' : ''}`));
  if (x.goals.length) out.push('', '### Goals', ...x.goals.map((g) => `- ${g.name}: ${m(g.saved)} / ${m(g.target)} (${Math.round(g.progress)}%)`));
  if (x.highlights.length) out.push('', '### Highlights', ...x.highlights.map((h) => `- ${h}`));
  return out.join('\n');
}
