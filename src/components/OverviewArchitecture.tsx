import { ArrowRight, Cpu, Plus, ShieldCheck } from 'lucide-react';
import { CredentialCategory, CredentialRecord } from '../types/career';
import { SealIntegrityTool } from './SealIntegrityTool';
import { StatusLabel } from './StatusLabel';

interface Props {
  credentials: CredentialRecord[];
  isAdmin: boolean;
  onAddCredential: () => void;
  onOpenLedger: () => void;
  onOpenAIStudio: () => void;
  onOpenVerificationDesk: () => void;
  onOpenResume: () => void;
}

const CATEGORY_LABELS: Array<{ key: CredentialCategory; label: string }> = [
  { key: 'project', label: 'Projects' },
  { key: 'internship', label: 'Internships' },
  { key: 'experience', label: 'Work Experience' },
  { key: 'certification', label: 'Certifications' },
  { key: 'education', label: 'Education' },
];

export function OverviewArchitecture({
  credentials,
  isAdmin,
  onAddCredential,
  onOpenLedger,
  onOpenAIStudio,
  onOpenVerificationDesk,
  onOpenResume,
}: Props) {
  const verifiedCredentials = credentials.filter((c) => c.verificationStatus === 'verified');
  const verifiedCount = verifiedCredentials.length;
  const pendingCount = credentials.filter(
    (c) =>
      c.verificationStatus === 'pending_review' ||
      c.verificationStatus === 'under_review'
  ).length;
  const revisionCount = credentials.filter(
    (c) => c.verificationStatus === 'changes_requested'
  ).length;
  const draftCount = credentials.filter((c) => c.verificationStatus === 'draft').length;

  const uniqueVerifiedSkills = Array.from(
    new Set(
      verifiedCredentials.flatMap((c) => c.techStack || []).map((s) => s.trim()).filter(Boolean)
    )
  );
  const shaLockedCount = credentials.filter(
    (c) => typeof c.documentSha256 === 'string' && c.documentSha256.length === 64
  ).length;

  const totalCount = credentials.length;
  const recentCredentials = credentials.slice(0, 5);

  const pipelineRows = [
    { label: 'Verified & Sealed', count: verifiedCount, barClass: 'bg-emerald-600' },
    { label: 'Pending / Under Review', count: pendingCount, barClass: 'bg-amber-500' },
    { label: 'Changes Requested', count: revisionCount, barClass: 'bg-rose-500' },
    { label: 'Unpublished Drafts', count: draftCount, barClass: 'bg-slate-400' },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Obsidian Command Header */}
      <div className="bg-[#0b1120] text-white rounded-2xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Zero-Fake Credential Enforcement &amp; Grounded AI Studio</span>
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white headline-balance">
            Career Verification &amp; AI Command
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Attach HTTPS proof and SHA-256 document fingerprints for manual officer review, then use
            grounded Gemini intelligence across your verified seals for job matching, mock
            interviews, and outreach.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenAIStudio}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#0b1120] bg-emerald-400 rounded-lg hover:bg-emerald-300 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5" />
            Launch AI Studio
          </button>
          <button
            type="button"
            onClick={onAddCredential}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-white/12 border border-white/15 rounded-lg hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Credential
          </button>
          {isAdmin && pendingCount > 0 ? (
            <button
              type="button"
              onClick={onOpenVerificationDesk}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-200 bg-transparent border border-white/20 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              Review Queue ({pendingCount})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenResume}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-200 bg-transparent border border-white/20 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              Verified Resume
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Unified 4-Column Hairline KPI Ledger */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5 md:p-6">
          <div className="text-xs font-medium text-slate-500">Verified on Resume</div>
          <div className="font-display text-3xl font-semibold text-emerald-700 mt-1.5 tabular-nums">
            {verifiedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Sealed &amp; published</div>
        </div>
        <div className="p-5 md:p-6">
          <div className="text-xs font-medium text-slate-500">Pending Manual Audit</div>
          <div className="font-display text-3xl font-semibold text-amber-700 mt-1.5 tabular-nums">
            {pendingCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">In officer review queue</div>
        </div>
        <div className="p-5 md:p-6">
          <div className="text-xs font-medium text-slate-500">Verified Skills Indexed</div>
          <div className="font-display text-3xl font-semibold text-[#0b1120] mt-1.5 tabular-nums">
            {uniqueVerifiedSkills.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Proven across sealed work</div>
        </div>
        <div className="p-5 md:p-6">
          <div className="text-xs font-medium text-slate-500">SHA-256 Proofs Locked</div>
          <div className="font-display text-3xl font-semibold text-[#0b1120] mt-1.5 tabular-nums">
            {shaLockedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Cryptographic file hashes</div>
        </div>
      </div>

      {/* Interactive Analytics + Cryptographic Seal Verifier Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0b1120]">
                Verification Pipeline &amp; Portfolio Coverage
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live breakdown of credential audit states and verified category coverage.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAIStudio}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Cpu className="w-3.5 h-3.5" />
              Open AI Copilot
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Audit Stage Distribution */}
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Audit Pipeline ({totalCount} Total)
              </div>
              <div className="space-y-2.5">
                {pipelineRows.map((row) => {
                  const pct = totalCount > 0 ? Math.round((row.count / totalCount) * 100) : 0;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700">{row.label}</span>
                        <span className="font-mono text-slate-900 tabular-nums">{row.count}</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Category Distribution */}
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Category Breakdown
              </div>
              <div className="space-y-2.5">
                {CATEGORY_LABELS.map((cat) => {
                  const count = credentials.filter((c) => c.category === cat.key).length;
                  const verifiedCatCount = verifiedCredentials.filter(
                    (c) => c.category === cat.key
                  ).length;
                  const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                  return (
                    <div key={cat.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700">{cat.label}</span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {verifiedCatCount}/{count} verified
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0b1120] rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Grounded AI Readiness Strip */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                {verifiedCount > 0
                  ? `AI Career Studio Ready (${verifiedCount} sealed credential${
                      verifiedCount === 1 ? '' : 's'
                    })`
                  : 'Complete 1 Manual Verification to Unlock AI Career Studio'}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                {uniqueVerifiedSkills.length > 0
                  ? `Grounded skill graph: ${uniqueVerifiedSkills.slice(0, 6).join(', ')}${
                      uniqueVerifiedSkills.length > 6
                        ? ` +${uniqueVerifiedSkills.length - 6} more`
                        : ''
                    }`
                  : 'Run Job Fit Analysis, Mock Technical Interviews, and Seal-Cited Outreach once verified.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAIStudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start AI Session
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Cryptographic Seal & Tamper Verifier */}
        <div className="lg:col-span-5">
          <SealIntegrityTool credentials={credentials} />
        </div>
      </div>

      {/* Recent Ledger Activity */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Recent Credential Activity
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest submissions and audit state transitions on your account.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLedger}
            className="text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap cursor-pointer"
          >
            View All Entries →
          </button>
        </div>

        {recentCredentials.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-600">
              No credentials recorded yet. Add your first project, internship, or certification to
              begin manual verification.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                  <th className="py-2.5 px-6">Credential</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Period</th>
                  <th className="py-2.5 px-4">Audit Status</th>
                  <th className="py-2.5 px-6 text-right">Seal ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {recentCredentials.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-6">
                      <div className="font-semibold text-slate-900">{item.title}</div>
                      <div className="text-slate-500">{item.organization}</div>
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-700">{item.category}</td>
                    <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {item.startDate} — {item.endDate}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={item.verificationStatus} />
                    </td>
                    <td className="py-3 px-6 text-right font-mono text-slate-600 whitespace-nowrap">
                      {item.verificationSeal || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
