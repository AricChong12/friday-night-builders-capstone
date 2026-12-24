import {
  CheckCircle2,
  Download,
  FileText,
  Printer,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CATEGORY_LABELS,
  formatShortDate,
  ipuTextColor,
  SEVERITY_LABELS,
  STATUS_LABELS,
  statusTextColor,
} from '../lib/labels';
import type { AgentStatus, IncidentReport } from '../types';

interface EscalationQueueViewProps {
  reports: IncidentReport[];
  activeReportId: string | null;
  onSelectReport: (id: string) => void;
  onReportUpdated: (updated: IncidentReport) => void;
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function buildMarkdownBrief(report: IncidentReport): string {
  const d = report.draft;
  const env = report.environmentalContext;
  return [
    `# TeduhMY Civic Escalation Brief — ${d?.referenceCode ?? report.id}`,
    '',
    `- **Status:** ${STATUS_LABELS[report.status]}`,
    `- **Title:** ${report.title}`,
    `- **Category:** ${CATEGORY_LABELS[report.category]} | **Severity:** ${SEVERITY_LABELS[report.severity]}`,
    `- **Location:** ${report.mukimTaman}, ${report.district}, ${report.state} (\`${report.lat.toFixed(4)}, ${report.lng.toFixed(4)}\`)`,
    `- **Primary Agency:** ${d?.primaryAgency ?? 'TBD'}`,
    `- **Channel:** ${d?.escalationChannel ?? 'SISPAA'}`,
    `- **Submitted:** ${formatShortDate(report.createdAt)}`,
    '',
    '## Environmental Context',
    env
      ? `- **APIMS Station:** ${env.stationName} (${env.stationCode}) — IPU **${env.ipu}** (${env.ipuBand}), PM2.5 ${env.pm25} µg/m³\n- **Heat Index:** ${env.heatIndexC}°C (${env.tempC}°C / ${env.humidityPct}% RH) — ${env.heatWarning}`
      : '- Pending environmental context lookup.',
    '',
    '## Ringkasan Aduan (Bahasa Melayu)',
    `**Subjek:** ${d?.subjectBm ?? ''}`,
    '',
    d?.summaryBm ?? '',
    '',
    `**Tindakan Dipohon:** ${d?.requestedActionBm ?? ''}`,
    '',
    '## Complaint Summary (English)',
    `**Subject:** ${d?.subjectEn ?? ''}`,
    '',
    d?.summaryEn ?? '',
    '',
    `**Requested Action:** ${d?.requestedActionEn ?? ''}`,
    '',
    '## Resident Micro-Intervention & Health Advisory',
    `- **Micro-Intervention:** ${d?.microIntervention ?? ''}`,
    `- **Health Guidance:** ${d?.healthAdvisory ?? ''}`,
    '',
    `## Original Citizen Description (${report.languageDetected})`,
    `> ${report.description}`,
  ].join('\n');
}

export function EscalationQueueView({
  reports,
  activeReportId,
  onSelectReport,
  onReportUpdated,
}: EscalationQueueViewProps) {
  const report =
    reports.find((r) => r.id === activeReportId) ?? reports[0] ?? null;

  const [primaryAgency, setPrimaryAgency] = useState('');
  const [escalationChannel, setEscalationChannel] = useState('');
  const [subjectBm, setSubjectBm] = useState('');
  const [summaryBm, setSummaryBm] = useState('');
  const [subjectEn, setSubjectEn] = useState('');
  const [summaryEn, setSummaryEn] = useState('');
  const [reviewerNotes, setReviewerNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    if (!report) return;
    setPrimaryAgency(report.draft?.primaryAgency ?? '');
    setEscalationChannel(report.draft?.escalationChannel ?? '');
    setSubjectBm(report.draft?.subjectBm ?? '');
    setSummaryBm(report.draft?.summaryBm ?? '');
    setSubjectEn(report.draft?.subjectEn ?? '');
    setSummaryEn(report.draft?.summaryEn ?? '');
    setReviewerNotes(report.reviewerNotes ?? '');
    setSaveNotice(null);
    setImageError(false);
  }, [report?.id]);

  if (!report) {
    return (
      <div className="bg-white border border-[#E2E6E2] rounded-lg p-12 text-center">
        <p className="text-sm text-[#4A5A52]">No incident reports in the escalation queue yet.</p>
      </div>
    );
  }

  const persistUpdate = async (nextStatus?: AgentStatus, label?: string) => {
    setIsSaving(true);
    setSaveNotice(null);
    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus ?? report.status,
          reviewerNotes,
          draftPatch: {
            primaryAgency,
            escalationChannel,
            subjectBm,
            summaryBm,
            subjectEn,
            summaryEn,
          },
        }),
      });
      const data = (await res.json()) as { report?: IncidentReport; error?: string };
      if (!res.ok || !data.report) {
        throw new Error(data.error || 'Could not update report.');
      }
      onReportUpdated(data.report);
      setSaveNotice(label ?? 'Changes saved.');
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setIsSaving(false);
    }
  };

  const clusterReports = reports.filter((r) => report.duplicateClusterIds.includes(r.id));

  return (
    <div className="space-y-6">
      <section className="no-print border-b border-[#E2E6E2] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1B5E42] mb-2">
            Human-in-the-Loop Escalation Queue
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#111C17]">
            Verify evidence and approve SISPAA/Majlis packets.
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                `${report.draft?.referenceCode ?? report.id}.json`,
                JSON.stringify(report, null, 2),
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#D4DAD5] text-[#111C17] rounded-lg hover:border-[#1B5E42] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                `${report.draft?.referenceCode ?? report.id}.md`,
                buildMarkdownBrief(report),
                'text/markdown'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#D4DAD5] text-[#111C17] rounded-lg hover:border-[#1B5E42] transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Export Markdown
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#D4DAD5] text-[#111C17] rounded-lg hover:border-[#1B5E42] transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Printable Brief
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Queue Selector List */}
        <aside className="no-print lg:col-span-3 bg-white border border-[#E2E6E2] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EEF1EE] text-xs font-semibold text-[#4A5A52]">
            Queue ({reports.length})
          </div>
          <div className="divide-y divide-[#EEF1EE] max-h-[680px] overflow-y-auto">
            {reports.map((item) => {
              const active = item.id === report.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectReport(item.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    active ? 'bg-[#F2F7F4]' : 'bg-white hover:bg-[#F7F8F7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-mono-data text-[#6B7A72]">
                      {item.draft?.referenceCode ?? item.id}
                    </span>
                    <span className={`font-medium ${statusTextColor(item.status)}`}>
                      {STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-[#111C17] line-clamp-2">
                    {item.title}
                  </div>
                  <div className="text-xs text-[#6B7A72] mt-1">
                    {item.district} · {SEVERITY_LABELS[item.severity]}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Side-by-Side Evidence + Bilingual Draft */}
        <div className="lg:col-span-9 print-container grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Evidence Column */}
          <section className="xl:col-span-5 bg-white border border-[#E2E6E2] rounded-lg p-5 space-y-5">
            <div className="flex items-baseline justify-between gap-2 border-b border-[#EEF1EE] pb-3">
              <div>
                <div className="font-mono-data text-xs text-[#6B7A72]">
                  {report.draft?.referenceCode ?? report.id}
                </div>
                <h2 className="text-base font-semibold text-[#111C17] mt-0.5">
                  Original Evidence
                </h2>
              </div>
              <span className={`text-xs font-semibold ${statusTextColor(report.status)}`}>
                {STATUS_LABELS[report.status]}
              </span>
            </div>

            {report.imageUrl && !imageError ? (
              <div className="aspect-[4/3] w-full rounded-lg overflow-hidden border border-[#E2E6E2] bg-[#EDF1EE]">
                <img
                  src={report.imageUrl}
                  alt={report.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="py-6 px-4 rounded-lg bg-[#F7F8F7] text-xs text-[#6B7A72] text-center">
                Text-only submission (no photo attached).
              </div>
            )}

            <div>
              <div className="text-xs text-[#6B7A72] mb-1">
                Citizen note ({report.languageDetected})
              </div>
              <p className="text-sm text-[#111C17] leading-relaxed">{report.description}</p>
            </div>

            <dl className="divide-y divide-[#EEF1EE] text-xs">
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#6B7A72]">Location</dt>
                <dd className="text-right font-medium text-[#111C17]">
                  {report.mukimTaman}, {report.district}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#6B7A72]">GPS Coordinates</dt>
                <dd className="font-mono-data text-[#111C17]">
                  {report.lat.toFixed(4)}, {report.lng.toFixed(4)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#6B7A72]">Category</dt>
                <dd className="font-medium text-[#111C17]">
                  {CATEGORY_LABELS[report.category]}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#6B7A72]">Severity / Confidence</dt>
                <dd className="font-mono-data text-[#111C17]">
                  {SEVERITY_LABELS[report.severity]} · {Math.round(report.confidence * 100)}%
                </dd>
              </div>
              {report.environmentalContext && (
                <>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-[#6B7A72]">APIMS Station</dt>
                    <dd
                      className={`font-mono-data font-medium ${ipuTextColor(
                        report.environmentalContext.ipuBand
                      )}`}
                    >
                      {report.environmentalContext.stationName} · IPU{' '}
                      {report.environmentalContext.ipu} ({report.environmentalContext.ipuBand})
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-[#6B7A72]">Heat Index</dt>
                    <dd className="font-mono-data text-[#111C17]">
                      {report.environmentalContext.heatIndexC}°C (
                      {report.environmentalContext.tempC}°C /{' '}
                      {report.environmentalContext.humidityPct}% RH)
                    </dd>
                  </div>
                </>
              )}
            </dl>

            {clusterReports.length > 0 && (
              <div className="pt-3 border-t border-[#EEF1EE]">
                <div className="text-xs font-semibold text-[#111C17] mb-2">
                  Nearby Duplicate Cluster ({clusterReports.length})
                </div>
                <div className="space-y-1.5">
                  {clusterReports.map((dup) => (
                    <button
                      key={dup.id}
                      type="button"
                      onClick={() => onSelectReport(dup.id)}
                      className="block w-full text-left text-xs text-[#1B5E42] hover:underline cursor-pointer"
                    >
                      {dup.draft?.referenceCode ?? dup.id} — {dup.title} ({dup.mukimTaman})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {report.environmentalContext?.nearbyCoolingSpots &&
              report.environmentalContext.nearbyCoolingSpots.length > 0 && (
                <div className="pt-3 border-t border-[#EEF1EE]">
                  <div className="text-xs font-semibold text-[#111C17] mb-2">
                    Nearest Cooling Spots
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#4A5A52]">
                    {report.environmentalContext.nearbyCoolingSpots.map((spot) => (
                      <li key={spot.id}>
                        <span className="font-medium text-[#111C17]">{spot.name}</span> ·{' '}
                        {spot.shadeRating}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
          </section>

          {/* Editable Bilingual Draft Column */}
          <section className="xl:col-span-7 bg-white border border-[#E2E6E2] rounded-lg p-6 space-y-5">
            <div className="border-b border-[#EEF1EE] pb-3 flex items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#111C17]">
                  Editable Escalation Dossier (BM + EN)
                </h2>
                <p className="text-xs text-[#6B7A72] mt-0.5">
                  {report.draft?.priorityTier ?? 'Ready for routing review'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#4A5A52] mb-1">
                  Primary Agency
                </label>
                <input
                  type="text"
                  value={primaryAgency}
                  onChange={(e) => setPrimaryAgency(e.target.value)}
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A5A52] mb-1">
                  Escalation Channel
                </label>
                <input
                  type="text"
                  value={escalationChannel}
                  onChange={(e) => setEscalationChannel(e.target.value)}
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[#EEF1EE]">
              <h3 className="text-xs font-semibold text-[#1B5E42]">Bahasa Melayu Draft</h3>
              <div>
                <label className="block text-xs text-[#6B7A72] mb-1">Subjek Aduan</label>
                <input
                  type="text"
                  value={subjectBm}
                  onChange={(e) => setSubjectBm(e.target.value)}
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>
              <div>
                <label className="block text-xs text-[#6B7A72] mb-1">Ringkasan Bukti</label>
                <textarea
                  rows={3}
                  value={summaryBm}
                  onChange={(e) => setSummaryBm(e.target.value)}
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[#EEF1EE]">
              <h3 className="text-xs font-semibold text-[#1B5E42]">English Summary Draft</h3>
              <div>
                <label className="block text-xs text-[#6B7A72] mb-1">Subject</label>
                <input
                  type="text"
                  value={subjectEn}
                  onChange={(e) => setSubjectEn(e.target.value)}
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>
              <div>
                <label className="block text-xs text-[#6B7A72] mb-1">Summary</label>
                <textarea
                  rows={3}
                  value={summaryEn}
                  onChange={(e) => setSummaryEn(e.target.value)}
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#EEF1EE] text-xs">
              <div>
                <div className="font-semibold text-[#111C17] mb-1">
                  Resident Micro-Intervention
                </div>
                <p className="text-[#4A5A52] leading-relaxed">
                  {report.draft?.microIntervention ?? '—'}
                </p>
              </div>
              <div>
                <div className="font-semibold text-[#111C17] mb-1">KKM / Health Guidance</div>
                <p className="text-[#4A5A52] leading-relaxed">
                  {report.draft?.healthAdvisory ?? '—'}
                </p>
              </div>
            </div>

            <div className="no-print pt-3 border-t border-[#EEF1EE] space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#4A5A52] mb-1">
                  Reviewer Notes
                </label>
                <input
                  type="text"
                  value={reviewerNotes}
                  onChange={(e) => setReviewerNotes(e.target.value)}
                  placeholder="Optional verification note before export..."
                  className="w-full bg-white border border-[#D4DAD5] rounded-lg px-3 py-2 text-sm text-[#111C17] focus:outline-none focus:ring-2 focus:ring-[#1B5E42]/30"
                />
              </div>

              {saveNotice && (
                <div className="text-xs font-medium text-[#1B5E42]">{saveNotice}</div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => persistUpdate('approved', 'Approved and ready for export.')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1B5E42] hover:bg-[#144832] text-white text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve Packet
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => persistUpdate(undefined, 'Draft edits saved.')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-[#D4DAD5] hover:border-[#1B5E42] text-[#111C17] text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  Save Edits
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => persistUpdate('needs_revision', 'Marked as needs revision.')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-[#D4DAD5] hover:border-[#B45309] text-[#B45309] text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  Request Revision
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
