import { effectiveCap, money, monthEntries, total, type Entry, type Goal } from '@/store/ledger';

type AdviceInput = {
  entries: Entry[];
  goals: Goal[];
  budgets: Record<string, number>;
  globalCap: number;
  rollover: boolean;
  monthlyIncome: number;
  currency: string;
  concern: string;
  now?: Date;
};

/**
 * Rule-based suggestions computed on the device from the user's own records.
 * Used when the AI coach is unavailable, so the feature still gives specific, useful advice.
 */
export function localAdvice({ entries, goals, budgets, globalCap, rollover, monthlyIncome, currency, concern, now = new Date() }: AdviceInput): string[] {
  const tips: string[] = [];
  const month = monthEntries(entries, now);
  const spent = total(month, 'expense');
  const earned = total(month, 'income') || monthlyIncome;
  const day = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const projected = day ? (spent / day) * daysInMonth : spent;
  const cap = effectiveCap({ globalCap, rollover, entries }, now);
  const byCat = month
    .filter((e) => e.type === 'expense')
    .reduce<Record<string, number>>((a, e) => ({ ...a, [e.category]: (a[e.category] ?? 0) + e.amount }), {});
  const ranked = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const fmt = (n: number) => money(n, currency);
  const wants = concern.toLowerCase();

  // A category the user mentioned comes first.
  const mentioned = ranked.find(([c]) => wants.includes(c.toLowerCase().split(' ')[0] ?? c.toLowerCase()));
  if (mentioned) {
    const [c, v] = mentioned;
    tips.push(`You've spent ${fmt(v)} on ${c} this month. Setting a ${fmt(Math.round(v * 0.8))} limit for it in Budgets would cut it by about 20%.`);
  }
  for (const [c, limit] of Object.entries(budgets)) {
    const used = byCat[c] ?? 0;
    if (limit > 0 && used > limit) tips.push(`${c} is over its ${fmt(limit)} limit by ${fmt(used - limit)}. Pause non-essential ${c.toLowerCase()} spending for the rest of the month.`);
  }
  if (cap > 0 && projected > cap) tips.push(`At your current pace you'll spend about ${fmt(projected)} this month, ${fmt(projected - cap)} over your ${fmt(cap)} limit. Keeping to ${fmt(Math.max(0, (cap - spent) / Math.max(1, daysInMonth - day + 1)))} a day gets you back on track.`);
  else if (!cap && earned > 0) tips.push(`Set a monthly spending limit in Budgets. A limit of ${fmt(Math.round(earned * 0.7))} (70% of income) leaves room to save every month.`);
  const top = ranked[0];
  if (top && top !== mentioned && spent > 0) tips.push(`${top[0]} is your biggest category at ${fmt(top[1])} (${Math.round((top[1] / spent) * 100)}% of spending). It's the quickest place to find savings.`);
  const target = wants.match(/(\d[\d,]*(?:\.\d+)?)/)?.[1];
  if (target && /save|saving/.test(wants)) {
    const goal = Number(target.replace(/,/g, ''));
    const left = Math.max(1, daysInMonth - day + 1);
    tips.push(`To set aside ${fmt(goal)} this month, move ${fmt(goal / left)} a day into savings, or ${fmt(goal)} as soon as income arrives so it isn't spent first.`);
  }
  if (earned > 0) {
    const rate = ((earned - spent) / earned) * 100;
    if (rate < 20) tips.push(`You're keeping ${Math.max(0, Math.round(rate))}% of this month's income. Aim for 20% (${fmt(earned * 0.2)}) by trimming your top two categories.`);
  }
  const behind = goals.filter((g) => g.saved < g.target && g.deadline && new Date(`${g.deadline}T12:00:00`) > now);
  for (const g of behind.slice(0, 1)) {
    const months = Math.max(1, (new Date(`${g.deadline}T12:00:00`).getFullYear() - now.getFullYear()) * 12 + new Date(`${g.deadline}T12:00:00`).getMonth() - now.getMonth());
    tips.push(`For "${g.name}", save ${fmt((g.target - g.saved) / months)} a month to reach ${fmt(g.target)} by ${g.deadline}.`);
  }
  if (!tips.length) tips.push('Add a few weeks of expenses and a monthly limit in Budgets. The coach can then point out exactly where your money goes.');
  return [...new Set(tips)].slice(0, 5);
}
