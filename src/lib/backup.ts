import { localDate, type Entry, type EntryType } from '@/store/ledger';

/** Everything a user enters, so a JSON backup restores the whole ledger. */
export const BACKUP_KEYS = ['entries', 'goals', 'holdings', 'recurring', 'rules', 'budgets', 'monthlyIncome', 'globalCap', 'dailyCap', 'rollover', 'customCategories', 'hiddenCategories', 'categoryIcons', 'rates', 'otherAssets', 'borrowedBalance', 'borrows', 'loans', 'assets'] as const;
const LISTS = ['entries', 'goals', 'holdings', 'recurring', 'rules', 'borrows', 'loans', 'assets'] as const;
const STRING_LISTS = ['customCategories', 'hiddenCategories'] as const;
const MAPS = ['budgets', 'categoryIcons', 'rates'] as const;
const NUMBERS = ['monthlyIncome', 'globalCap', 'dailyCap', 'otherAssets', 'borrowedBalance'] as const;
const TYPES: EntryType[] = ['expense', 'income', 'transfer', 'saving', 'investment'];

type Data = Record<string, unknown>;

export function buildBackup(state: Data) {
  const out: Data = { version: 2, exportedAt: new Date().toISOString() };
  const p = state['profile'] as { name?: string; email?: string; currency?: string } | null;
  if (p) out['profile'] = { name: p.name, email: p.email, currency: p.currency };
  for (const k of BACKUP_KEYS) out[k] = state[k];
  return out;
}

const isRecord = (x: unknown): x is { id: string } => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string';
const isPlainObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Validate a parsed JSON backup and return the store patch. Fields the file lacks keep their current value. */
export function restoreBackup(data: unknown): Data {
  if (!isPlainObject(data) || !Array.isArray(data['entries'])) throw new Error('Invalid backup');
  const patch: Data = {};
  for (const k of LISTS) if (Array.isArray(data[k])) patch[k] = (data[k] as unknown[]).filter(isRecord);
  patch['entries'] = (patch['entries'] as Entry[]).filter(e => typeof e.amount === 'number' && Number.isFinite(e.amount) && typeof e.date === 'string');
  for (const k of STRING_LISTS) if (Array.isArray(data[k])) patch[k] = (data[k] as unknown[]).filter((x): x is string => typeof x === 'string');
  for (const k of MAPS) if (isPlainObject(data[k])) patch[k] = data[k];
  for (const k of NUMBERS) if (data[k] !== undefined) patch[k] = Math.max(0, Number(data[k]) || 0);
  if (typeof data['rollover'] === 'boolean') patch['rollover'] = data['rollover'];
  return patch;
}

/** RFC 4180-style CSV parsing: quoted fields, escaped quotes, empty fields and newlines inside quotes. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

/** Turn a CSV export (ours or a bank's with similar headers) into entries; rows without a positive amount are skipped. */
export function entriesFromCsv(text: string, makeId: () => string = () => crypto.randomUUID()): Entry[] {
  const rows = parseCsvRows(text);
  if (!rows.length) return [];
  const header = (rows[0] ?? []).map(h => h.trim().toLowerCase());
  const known = ['date', 'type', 'title', 'amount', 'category', 'note', 'tags'];
  const hasHeader = header.some(h => known.includes(h) || h === 'description');
  const col = (name: string, fallback: number) => {
    const i = header.indexOf(name);
    return hasHeader ? i : fallback;
  };
  const idx = { date: col('date', 0), type: col('type', 1), title: header.includes('title') || !hasHeader ? col('title', 2) : header.indexOf('description'), amount: col('amount', 3), category: col('category', 4), note: col('note', 5), tags: col('tags', 6) };
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const out: Entry[] = [];
  for (const r of hasHeader ? rows.slice(1) : rows) {
    const raw = Number(get(r, idx.amount).replace(/[^\d.-]/g, ''));
    if (!Number.isFinite(raw) || raw === 0) continue;
    const typeText = get(r, idx.type).toLowerCase();
    const type: EntryType = TYPES.includes(typeText as EntryType) ? (typeText as EntryType) : 'expense';
    const dateText = get(r, idx.date);
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateText) ? dateText : !Number.isNaN(new Date(dateText).getTime()) && dateText ? localDate(new Date(dateText)) : localDate();
    out.push({
      id: makeId(),
      date: parsed,
      type,
      title: get(r, idx.title) || 'Imported entry',
      amount: Math.abs(raw),
      category: get(r, idx.category) || 'Other',
      note: get(r, idx.note),
      tags: get(r, idx.tags).split(/[ ,]+/).filter(Boolean),
    });
  }
  return out;
}
