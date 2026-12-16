import { beforeEach, describe, expect, it } from 'vitest';
import { useLedger, type Entry } from '@/store/ledger';
import { buildSummary, periodRange, summaryMarkdown, summaryText } from '@/lib/summary';
import { addEntryLink, parseIncoming } from '@/lib/deep-link';

const entry = (over: Partial<Entry>): Entry => ({ id: crypto.randomUUID(), title: 'x', amount: 10, type: 'expense', category: 'Other', date: '2026-11-10', ...over });
const now = new Date(2026, 10, 18, 15); // Wed 18 Nov 2026
const PAGES = ['Home', 'Budgets', 'Insights'];

beforeEach(() => useLedger.getState().reset());

describe('periodRange', () => {
  it('uses Monday–Sunday weeks and calendar months/years', () => {
    expect(periodRange('week', now)).toMatchObject({ from: '2026-11-16', to: '2026-11-22', prevFrom: '2026-11-09', prevTo: '2026-11-15' });
    expect(periodRange('month', now)).toMatchObject({ from: '2026-11-01', to: '2026-11-30', prevFrom: '2026-10-01', prevTo: '2026-10-31', label: 'November 2026' });
    expect(periodRange('year', now)).toMatchObject({ from: '2026-01-01', to: '2026-12-31', prevFrom: '2025-01-01' });
    expect(periodRange('week', new Date(2026, 10, 22, 9)).from).toBe('2026-11-16'); // Sunday stays in the same week
  });
});

describe('buildSummary', () => {
  it('totals the period, compares with the previous one and checks budgets', () => {
    useLedger.getState().set({
      profile: { name: 'T', email: 't@example.com', currency: 'USD' } as never,
      budgets: { Food: 100 },
      entries: [
        entry({ type: 'income', amount: 1000, category: 'Salary', date: '2026-11-01' }),
        entry({ amount: 150, category: 'Food', date: '2026-11-05', title: 'Groceries' }),
        entry({ amount: 50, category: 'Travel', date: '2026-11-12' }),
        entry({ type: 'transfer', amount: 300, date: '2026-11-12' }),
        entry({ amount: 100, category: 'Food', date: '2026-10-20' }),
      ],
    });
    const x = buildSummary(useLedger.getState(), 'month', now);
    expect(x.schema).toBe('ledgerly.summary/v1');
    expect(x.totals).toMatchObject({ income: 1000, expenses: 200, transfers: 300, net: 800, savingsRate: 80 });
    expect(x.previous).toEqual({ expenses: 100, changePct: 100 });
    expect(x.topCategories[0]).toEqual({ category: 'Food', amount: 150, share: 75 });
    expect(x.budgets).toEqual([{ category: 'Food', limit: 100, spent: 150, status: 'over' }]);
    expect(x.largestExpenses[0]?.title).toBe('Groceries');
    expect(x.highlights.some((h) => h.includes('Food is over budget'))).toBe(true);
    const text = summaryText(x);
    expect(text).toContain('Ledgerly summary · November 2026');
    expect(text).toContain('Expenses: $200.00');
    expect(text).not.toContain('300'); // transfers are not spending
    expect(summaryMarkdown(x)).toContain('| Income | $1,000.00 |');
    expect(JSON.parse(JSON.stringify(x))).toEqual(x);
  });
  it('handles an empty period', () => {
    const x = buildSummary(useLedger.getState(), 'week', now);
    expect(x.totals.savingsRate).toBeNull();
    expect(x.highlights[0]).toMatch(/No income or expenses/);
  });
});

describe('deep links', () => {
  it('pre-fills a new entry from query parameters', () => {
    expect(parseIncoming('?add=income&amount=1,250.505&title=Bonus&method=upi&date=2026-11-02&category=Salary', PAGES)).toEqual({
      kind: 'add', type: 'income', draft: { amount: '1250.51', title: 'Bonus', method: 'UPI', date: '2026-11-02', category: 'Salary' },
    });
    expect(parseIncoming('?add=bogus&amount=-5&date=2026-13-45', PAGES)).toEqual({ kind: 'add', type: 'expense', draft: {} });
  });
  it('turns shared text into quick add or a note', () => {
    expect(parseIncoming('?share=1&text=coffee%204.5%20yesterday', PAGES)).toEqual({ kind: 'add', type: 'expense', draft: { quick: 'coffee 4.5 yesterday' } });
    const long = parseIncoming(`?share=1&title=Order&text=${'a'.repeat(100)}&url=https://shop.example/1`, PAGES);
    expect(long).toMatchObject({ kind: 'add', draft: { title: 'Order' } });
    // Android share sheet (no share=1 marker)
    expect(parseIncoming('?title=&text=auto%2090', PAGES)).toEqual({ kind: 'add', type: 'expense', draft: { quick: 'auto 90' } });
  });
  it('opens actions, pages and summaries and ignores unknown links', () => {
    expect(parseIncoming('?action=scan', PAGES)).toEqual({ kind: 'scan' });
    expect(parseIncoming('?action=qr', PAGES)).toEqual({ kind: 'qr' });
    expect(parseIncoming('?page=budgets', PAGES)).toEqual({ kind: 'page', page: 'Budgets' });
    expect(parseIncoming('?summary=YEAR', PAGES)).toEqual({ kind: 'summary', period: 'year' });
    expect(parseIncoming('?page=Admin', PAGES)).toBeNull();
    expect(parseIncoming('', PAGES)).toBeNull();
  });
  it('builds links that round-trip', () => {
    const link = addEntryLink('https://app.example', 'expense', { amount: '12', title: 'Lunch & tea' });
    expect(parseIncoming(new URL(link).search, PAGES)).toEqual({ kind: 'add', type: 'expense', draft: { amount: '12', title: 'Lunch & tea' } });
  });
});
