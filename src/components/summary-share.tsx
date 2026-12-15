import { useMemo, useState } from 'react';
import { Braces, Copy, Download, FileText, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ArrowRow } from '@/components/arrow-row';
import { money, useLedger } from '@/store/ledger';
import { buildSummary, summaryMarkdown, summaryText, type SummaryPeriod } from '@/lib/summary';

const PERIODS: { key: SummaryPeriod; label: string }[] = [
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
  { key: 'year', label: 'This year' },
];

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error('Copying is blocked here. Use Share or a download instead.');
  }
}

/** Period summary that can be sent to any app: the share sheet, clipboard, Markdown, JSON (machine-readable) or CSV. */
export function SummaryShare({ initialPeriod = 'month' }: { initialPeriod?: SummaryPeriod }) {
  const s = useLedger();
  const [period, setPeriod] = useState<SummaryPeriod>(initialPeriod);
  const summary = useMemo(() => buildSummary(s, period), [s, period]);
  const currency = summary.currency;
  const stamp = `${summary.period.from}_${summary.period.to}`;
  const text = summaryText(summary);

  const share = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `Ledgerly · ${summary.period.label}`, text });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    await copy(text, 'Summary');
  };

  const shareJson = async () => {
    const json = JSON.stringify(summary, null, 2);
    const file = typeof File === 'function' ? new File([json], `ledgerly-summary-${stamp}.json`, { type: 'application/json' }) : null;
    if (file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `Ledgerly summary · ${summary.period.label}` });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    download(`ledgerly-summary-${stamp}.json`, json, 'application/json');
  };

  const csv = () => {
    const rows = s.entries.filter((e) => e.date >= summary.period.from && e.date <= summary.period.to).sort((a, b) => a.date.localeCompare(b.date));
    const body = ['date,type,title,amount,category,note', ...rows.map((e) => [e.date, e.type, e.title, e.amount, e.category, e.note ?? ''].map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))].join('\n');
    download(`ledgerly-report-${stamp}.csv`, body, 'text/csv');
  };

  return (
    <div className="panel p-5 mt-5">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold">Summary &amp; sharing</h2>
      </div>
      <ArrowRow className="mb-4">
        {PERIODS.map((p) => (
          <Button key={p.key} variant={period === p.key ? 'default' : 'secondary'} className="pill shrink-0 text-xs" onClick={() => setPeriod(p.key)}>
            {p.label}
          </Button>
        ))}
      </ArrowRow>
      <p className="text-sm text-muted-foreground">
        {summary.period.label} · {money(summary.totals.income, currency)} in · {money(summary.totals.expenses, currency)} out
      </p>
      {summary.highlights.length > 0 && (
        <ul className="mt-3 mb-4 space-y-1 text-sm">
          {summary.highlights.slice(0, 3).map((h) => (
            <li key={h} className="flex gap-2">
              <span className="text-primary">•</span>
              <span>{h}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground mb-3">Send this summary to messaging, notes or AI apps, or export it for spreadsheets and automations.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <Button className="pill col-span-2 sm:col-span-1" onClick={() => void share()}>
          <Share2 /> Share summary
        </Button>
        <Button variant="secondary" className="pill" onClick={() => void copy(text, 'Summary')}>
          <Copy /> Copy text
        </Button>
        <Button variant="secondary" className="pill" onClick={() => void copy(summaryMarkdown(summary), 'Markdown')}>
          <FileText /> Markdown
        </Button>
        <Button variant="secondary" className="pill" onClick={() => void shareJson()}>
          <Braces /> JSON
        </Button>
        <Button variant="secondary" className="pill" onClick={csv}>
          <Download /> CSV
        </Button>
        <Button variant="secondary" className="pill" onClick={() => window.print()}>
          <Download /> Print / PDF
        </Button>
      </div>
    </div>
  );
}
