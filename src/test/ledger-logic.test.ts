import { beforeEach, describe, expect, it } from 'vitest';
import { addMonthsClamped, effectiveCap, goalsAfterEntryChange, localDate, money, useLedger, type Entry, type Goal } from '@/store/ledger';
import { mergeSnapshots } from '@/lib/cloud-sync';
import { entriesFromCsv, parseCsvRows, restoreBackup } from '@/lib/backup';
import { loanMath, nextEmi } from '@/components/debts';
import { parseReceipt } from '@/components/receipt-scan';
import { localAdvice } from '@/lib/local-advice';

const entry = (over: Partial<Entry>): Entry => ({ id: crypto.randomUUID(), title: 'x', amount: 10, type: 'expense', category: 'Other', date: '2026-11-10', ...over });

beforeEach(() => {
  useLedger.getState().reset();
});

describe('dates', () => {
  it('formats local calendar dates, not UTC', () => {
    expect(localDate(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
    expect(localDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
  it('keeps the anchor day when adding months', () => {
    const jan31 = new Date(2026, 0, 31, 12);
    expect(localDate(addMonthsClamped(jan31, 1))).toBe('2026-02-28');
    expect(localDate(addMonthsClamped(jan31, 2))).toBe('2026-03-31');
  });
});

describe('recurring processing', () => {
  it('does not drift a month-end schedule', () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 3, 31, 12);
    const due = localDate(start.getDate() === 31 ? start : new Date(now.getFullYear(), now.getMonth() - 3, 0, 12));
    useLedger.getState().set({ recurring: [{ id: 'r1', title: 'Rent', amount: 100, type: 'expense', category: 'Bills', nextDue: due, frequency: 'monthly', active: true }] });
    useLedger.getState().processRecurring();
    const s = useLedger.getState();
    const days = s.entries.map((e) => Number(e.date.slice(8)));
    const anchor = Number(due.slice(8));
    // Each charge falls on the anchor day, or the month's last day when the month is shorter.
    for (const e of s.entries) {
      const [y, m] = e.date.split('-').map(Number) as [number, number];
      const last = new Date(y, m, 0).getDate();
      expect(Number(e.date.slice(8))).toBe(Math.min(anchor, last));
    }
    expect(days.length).toBeGreaterThanOrEqual(3);
    expect((s.recurring[0]?.nextDue ?? '') > localDate()).toBe(true);
  });
  it('deactivates a one-off schedule after it runs', () => {
    useLedger.getState().set({ recurring: [{ id: 'r2', title: 'Fee', amount: 5, type: 'expense', category: 'Bills', nextDue: '2020-01-01', frequency: 'once', active: true }] });
    useLedger.getState().processRecurring();
    expect(useLedger.getState().entries).toHaveLength(1);
    expect(useLedger.getState().recurring[0]?.active).toBe(false);
  });
});

describe('money', () => {
  it('falls back instead of throwing on a bad currency code', () => {
    expect(money(5, 'NOPE!')).toBe('$5.00');
    expect(money(Number.NaN, 'USD')).toBe('$0.00');
  });
});

describe('budget rollover', () => {
  it('adds last month\'s unused limit only when rollover is on', () => {
    const now = new Date(2026, 10, 15);
    const entries = [entry({ date: '2026-10-05', amount: 300 })];
    expect(effectiveCap({ globalCap: 1000, rollover: false, entries }, now)).toBe(1000);
    expect(effectiveCap({ globalCap: 1000, rollover: true, entries }, now)).toBe(1700);
    expect(effectiveCap({ globalCap: 1000, rollover: true, entries: [entry({ date: '2026-10-05', amount: 1500 })] }, now)).toBe(1000);
  });
});

describe('goal totals follow saving entries', () => {
  const goals: Goal[] = [{ id: 'g1', name: 'Trip', target: 1000, saved: 200, deadline: '' }, { id: 'g2', name: 'Car', target: 500, saved: 50, deadline: '' }];
  it('edits, moves and removes contributions', () => {
    const before = { type: 'saving' as const, amount: 100, goalId: 'g1' };
    expect(goalsAfterEntryChange(goals, before, { ...before, amount: 150 })[0]?.saved).toBe(250);
    const moved = goalsAfterEntryChange(goals, before, { ...before, goalId: 'g2' });
    expect(moved.map((g) => g.saved)).toEqual([100, 150]);
    expect(goalsAfterEntryChange(goals, before, null)[0]?.saved).toBe(100);
    expect(goalsAfterEntryChange(goals, before, { ...before, type: 'expense' })[0]?.saved).toBe(100);
  });
  it('leaves goals untouched for non-saving entries', () => {
    expect(goalsAfterEntryChange(goals, null, { type: 'expense', amount: 5, goalId: 'g1' })).toBe(goals);
  });
});

describe('deletion tracking', () => {
  it('remembers deleted record ids and forgets them on undo', () => {
    const s = useLedger.getState();
    s.set({ profile: { name: 'A', email: '', currency: 'USD' } });
    const e = entry({ id: 'e1' });
    s.set({ entries: [e] });
    useLedger.getState().set({ entries: [] });
    expect(useLedger.getState().deletedIds).toContain('e1');
    useLedger.getState().set({ entries: [e] });
    expect(useLedger.getState().deletedIds).not.toContain('e1');
  });
  it('does not treat a full reset as deletions', () => {
    useLedger.getState().set({ profile: { name: 'A', email: '', currency: 'USD' }, entries: [entry({ id: 'e2' })] });
    useLedger.getState().reset();
    expect(useLedger.getState().deletedIds).toEqual([]);
  });
});

describe('cloud merge', () => {
  const a = { id: 'a', title: 'A', amount: 1 };
  const b = { id: 'b', title: 'B', amount: 2 };
  it('does not resurrect records deleted on another device', () => {
    const local = { entries: [a, b], deletedIds: [] };
    const cloud = { entries: [a], deletedIds: ['b'] };
    expect((mergeSnapshots(local, cloud)['entries'] as { id: string }[]).map((x) => x.id)).toEqual(['a']);
  });
  it('lets unsynced local edits win conflicts', () => {
    const local = { entries: [{ ...a, amount: 99 }], globalCap: 500 };
    const cloud = { entries: [a], globalCap: 100 };
    expect(mergeSnapshots(local, cloud, true)).toMatchObject({ entries: [{ amount: 99 }], globalCap: 500 });
    expect(mergeSnapshots(local, cloud, false)).toMatchObject({ entries: [{ amount: 1 }], globalCap: 100 });
  });
  it('never wipes local records with an empty cloud list', () => {
    expect((mergeSnapshots({ entries: [a] }, { entries: [] })['entries'] as unknown[]).length).toBe(1);
  });
});

describe('backup and CSV import', () => {
  it('parses quoted, empty and multi-line CSV fields', () => {
    expect(parseCsvRows('a,"b ""q""",,d\n"line\nbreak",x')).toEqual([['a', 'b "q"', '', 'd'], ['line\nbreak', 'x']]);
  });
  it('maps columns by header and skips rows without an amount', () => {
    const csv = 'Date,Description,Amount,Category\n2026-11-02,Coffee,4.50,Food & Drink\n2026-11-03,Nothing,,Other\n2026-11-04,Refund,-20,Shopping';
    const out = entriesFromCsv(csv, () => 'id');
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ date: '2026-11-02', title: 'Coffee', amount: 4.5, category: 'Food & Drink', type: 'expense' });
    expect(out[1]?.amount).toBe(20);
  });
  it('round-trips our own export columns', () => {
    const csv = 'date,type,title,amount,category,note,tags\n"2026-11-01","income","Pay","1000","Salary","","work bonus"';
    expect(entriesFromCsv(csv, () => 'id')[0]).toMatchObject({ type: 'income', amount: 1000, tags: ['work', 'bonus'] });
  });
  it('restores every list from a backup and rejects junk', () => {
    const patch = restoreBackup({ entries: [entry({ id: 'k' }), { bad: true }], loans: [{ id: 'l1' }], budgets: { Food: 10 }, rollover: true, globalCap: '250' });
    expect((patch['entries'] as unknown[]).length).toBe(1);
    expect(patch).toMatchObject({ loans: [{ id: 'l1' }], budgets: { Food: 10 }, rollover: true, globalCap: 250 });
    expect(() => restoreBackup({ nope: 1 })).toThrow();
  });
});

describe('loans', () => {
  it('puts a 31st EMI on the last day of shorter months', () => {
    expect(localDate(nextEmi(31, new Date(2026, 1, 10)))).toBe('2026-02-28');
    expect(localDate(nextEmi(5, new Date(2026, 1, 10)))).toBe('2026-03-05');
    expect(localDate(nextEmi(10, new Date(2026, 1, 10)))).toBe('2026-02-10');
  });
  it('computes the remaining balance', () => {
    const l = { id: 'l', name: 'Car', principal: 1200, rate: 0, emi: 100, emiDay: 1, startDate: '2026-01-01', paidEmis: 3 };
    expect(loanMath(l).balance).toBe(900);
    expect(loanMath(l).n).toBe(9);
  });
});

describe('receipt parsing', () => {
  it('takes the final total, not the subtotal', () => {
    const r = parseReceipt('Corner Cafe\nSubtotal 400.00\nTax 20.00\nTotal: 420.00', ['Food & Drink', 'Other']);
    expect(r.amount).toBe('420');
    expect(r.category).toBe('Food & Drink');
  });
});

describe('local coach', () => {
  it('gives specific suggestions from the user\'s numbers', () => {
    const now = new Date(2026, 10, 10);
    const tips = localAdvice({ entries: [entry({ category: 'Food & Drink', amount: 300, date: '2026-11-05' })], goals: [], budgets: { 'Food & Drink': 200 }, globalCap: 0, rollover: false, monthlyIncome: 1000, currency: 'USD', concern: 'I overspend on food', now });
    expect(tips.join(' ')).toContain('Food & Drink');
    expect(tips.some((t) => t.includes('over its $200.00 limit'))).toBe(true);
  });
});
