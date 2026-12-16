import type { EntryType, PayMethod } from '@/store/ledger';
import type { SummaryPeriod } from '@/lib/summary';

/**
 * Links other apps (shortcuts, automations, the system share sheet, home-screen shortcuts) can open:
 *   /?add=expense&amount=12.5&title=Coffee&category=Food%20%26%20Drink&date=2026-11-02&method=UPI&note=...
 *   /?share=1&title=...&text=coffee 4.5 yesterday      (PWA share target)
 *   /?action=scan | /?action=qr                          (receipt OCR, UPI QR)
 *   /?page=Budgets                                       (open a section)
 *   /?summary=week|month|year                            (open Insights on that summary)
 * Nothing is ever saved from a link: entries open pre-filled for the user to confirm.
 */
export type EntryDraft = { title?: string; amount?: string; category?: string; date?: string; note?: string; method?: PayMethod; quick?: string };
export type Incoming =
  | { kind: 'add'; type: EntryType; draft: EntryDraft }
  | { kind: 'scan' }
  | { kind: 'qr' }
  | { kind: 'page'; page: string }
  | { kind: 'summary'; period: SummaryPeriod };

const TYPES: EntryType[] = ['expense', 'income', 'transfer', 'saving', 'investment'];
const METHODS: PayMethod[] = ['UPI', 'Cash', 'Card'];
const PERIODS: SummaryPeriod[] = ['week', 'month', 'year'];
const clean = (v: string | null, max = 120) =>
  [...(v ?? '')]
    .map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c))
    .join('')
    .trim()
    .slice(0, max);
/** Query keys this module reads; removed from the address bar once handled. */
export const LINK_KEYS = ['add', 'amount', 'title', 'category', 'date', 'note', 'method', 'share', 'text', 'url', 'action', 'page', 'summary'];

export function parseIncoming(search: string, pages: readonly string[]): Incoming | null {
  const q = new URLSearchParams(search);
  const action = clean(q.get('action'), 20).toLowerCase();
  if (action === 'scan') return { kind: 'scan' };
  if (action === 'qr') return { kind: 'qr' };
  const summary = clean(q.get('summary'), 10).toLowerCase() as SummaryPeriod;
  if (PERIODS.includes(summary)) return { kind: 'summary', period: summary };
  // The PWA/Android share target sends title, text and url without a marker, so `text` or `url` alone also counts.
  if (q.has('share') || ((q.has('text') || q.has('url')) && !q.has('add'))) {
    const title = clean(q.get('title'));
    const text = clean(q.get('text'), 300);
    const url = clean(q.get('url'), 300);
    // Text like "coffee 4.5 yesterday" goes through Quick add; anything else is kept as a note.
    const looksLikeEntry = /\d/.test(text) && text.length <= 80;
    return {
      kind: 'add',
      type: 'expense',
      draft: looksLikeEntry ? { quick: text, ...(title ? { note: title } : {}) } : { ...(title ? { title } : {}), note: [text, url].filter(Boolean).join(' ').slice(0, 300) },
    };
  }
  const add = clean(q.get('add'), 20).toLowerCase();
  if (add) {
    const type = TYPES.includes(add as EntryType) ? (add as EntryType) : 'expense';
    const amount = Number(clean(q.get('amount'), 20).replace(/,/g, ''));
    const date = clean(q.get('date'), 10);
    const methodText = clean(q.get('method'), 10).toLowerCase();
    const method = METHODS.find((m) => m.toLowerCase() === methodText);
    const draft: EntryDraft = {};
    if (Number.isFinite(amount) && amount > 0 && amount < 1e10) draft.amount = String(Math.round(amount * 100) / 100);
    if (clean(q.get('title'))) draft.title = clean(q.get('title'));
    if (clean(q.get('category'), 40)) draft.category = clean(q.get('category'), 40);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(new Date(`${date}T12:00:00`).getTime())) draft.date = date;
    if (clean(q.get('note'), 300)) draft.note = clean(q.get('note'), 300);
    if (method) draft.method = method;
    return { kind: 'add', type, draft };
  }
  const page = clean(q.get('page'), 30).toLowerCase();
  const match = pages.find((p) => p.toLowerCase() === page);
  if (match) return { kind: 'page', page: match };
  return null;
}

/** Build a link another app can open to pre-fill a new entry. */
export function addEntryLink(origin: string, type: EntryType, draft: EntryDraft = {}) {
  const q = new URLSearchParams({ add: type });
  for (const [k, v] of Object.entries(draft)) if (v && k !== 'quick') q.set(k, String(v));
  return `${origin}/?${q.toString()}`;
}
