import { useState, type ReactNode } from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import { useMeta } from '../lib/meta';
import { teamScopeLabel, useFilters } from '../lib/filters';
import { rangeLabel } from '../lib/dateRange';
import { buildReport, SECTIONS, type SectionKey } from '../lib/report';
import { Card, PageHeader } from '../components/ui';

type Job = { id: string; label: string };
type Format = 'pdf' | 'csv';

function DownloadButton({ spinning, disabled, onClick, primary, children }: { spinning: boolean; disabled: boolean; onClick: () => void; primary?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={
        primary
          ? 'inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50'
          : 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50'
      }
    >
      {spinning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

export default function ReportsPage() {
  const { meta } = useMeta();
  const { range, teams } = useFilters();
  const [selected, setSelected] = useState<Set<SectionKey>>(() => new Set(SECTIONS.map((s) => s.key)));
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(format: Format, id: string, slug: string, sections: SectionKey[], metricKey?: string) {
    setJob({ id: `${format}:${id}`, label: slug });
    setError(null);
    try {
      const [report, pdf] = await Promise.all([buildReport({ sections, metricKey, range, teams, meta }), import('../lib/reportPdf')]);
      if (format === 'csv') {
        const { createReportCsv, downloadCsv } = await import('../lib/reportCsv');
        downloadCsv(createReportCsv(report), pdf.reportFileName(report, slug, 'csv'));
      } else {
        const doc = await pdf.createReportPdf(report);
        doc.save(pdf.reportFileName(report, slug));
      }
    } catch (err) {
      setError(`Could not generate the report: ${(err as Error).message}`);
    } finally {
      setJob(null);
    }
  }

  const toggle = (k: SectionKey) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  const busy = job != null;
  const selectedSections = SECTIONS.filter((s) => selected.has(s.key)).map((s) => s.key);
  const Btn = ({ id, children, onClick, primary, disabled }: { id: string; children: ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean }) => (
    <DownloadButton spinning={job?.id === id} disabled={busy || Boolean(disabled)} onClick={onClick} primary={primary}>
      {children}
    </DownloadButton>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle={`Downloadable PDF reports with charts, or CSV data, for every metric · ${teamScopeLabel(teams, meta)} · ${rangeLabel(range)} (change the teams and date range in the top bar)`}
      />

      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</div>}

      <Card
        title="Full report"
        subtitle="Cover summary of every selected metric, then one page section per area with trend and team comparison charts"
        actions={
          <div className="flex gap-2">
            <Btn id="pdf:full" primary disabled={selected.size === 0} onClick={() => download('pdf', 'full', 'metrics-report', selectedSections)}>
              Download PDF
            </Btn>
            <Btn id="csv:full" disabled={selected.size === 0} onClick={() => download('csv', 'full', 'metrics-report', selectedSections)}>
              Download CSV
            </Btn>
          </div>
        }
      >
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {SECTIONS.map((s) => (
            <label key={s.key} className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={selected.has(s.key)} onChange={() => toggle(s.key)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
              {s.title}
            </label>
          ))}
        </div>
        {selected.size === 0 && <p className="mt-2 text-xs text-rose-600">Select at least one area.</p>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {SECTIONS.map((s) => (
          <Card
            key={s.key}
            title={s.title}
            subtitle={s.description}
            actions={
              <div className="flex gap-2">
                <Btn id={`pdf:${s.key}`} onClick={() => download('pdf', s.key, s.key, [s.key])}>
                  Section PDF
                </Btn>
                <Btn id={`csv:${s.key}`} onClick={() => download('csv', s.key, s.key, [s.key])}>
                  Section CSV
                </Btn>
              </div>
            }
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-slate-100">
              {s.metrics(meta).map((m) => (
                <li key={m.key} className="flex items-center justify-between gap-3 px-5 py-2">
                  <span className="flex items-center gap-2 text-sm text-slate-700">
                    <FileText className="h-3.5 w-3.5 text-slate-400" />
                    {m.label}
                  </span>
                  <span className="flex items-center gap-1">
                    {(['pdf', 'csv'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        disabled={busy}
                        onClick={() => download(f, `${s.key}:${m.key}`, m.label, [s.key], m.key)}
                        aria-label={`Download ${m.label} report as ${f.toUpperCase()}`}
                        title={`Download ${m.label} report (${f.toUpperCase()})`}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 disabled:opacity-50"
                      >
                        {job?.id === `${f}:${s.key}:${m.key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                        {f.toUpperCase()}
                      </button>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
