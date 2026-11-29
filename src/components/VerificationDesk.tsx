import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  GitBranch,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { formatBytes } from '../lib/crypto';
import { performVerifierAction, subscribeAuditLogs } from '../lib/credentialService';
import { getAuthBearerHeaders } from '../lib/firebase';
import { detectFraudSignals, safeExternalHref } from '../lib/security';
import {
  BLUEPRINT_LIMITS,
  CredentialRecord,
  GitHubInspectionResult,
  VerificationAuditLog,
  VerificationChecklist,
  VerificationStatus,
} from '../types/career';
import { StatusLabel } from './StatusLabel';

interface Props {
  user: User;
  isAdmin: boolean;
  credentials: CredentialRecord[];
  initialSelectedId?: string | null;
}

const QUEUE_FILTERS: Array<{ id: 'queue' | 'all' | VerificationStatus; label: string }> = [
  { id: 'queue', label: 'Actionable Queue' },
  { id: 'verified', label: 'Verified' },
  { id: 'changes_requested', label: 'Changes Requested' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All Records' },
];

export function VerificationDesk({
  user,
  isAdmin,
  credentials,
  initialSelectedId,
}: Props) {
  const [filter, setFilter] = useState<'queue' | 'all' | VerificationStatus>('queue');
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId || null);
  const [auditLogs, setAuditLogs] = useState<VerificationAuditLog[]>([]);

  const [checklist, setChecklist] = useState<VerificationChecklist>({
    identityMatched: false,
    artifactConfirmed: false,
    timelineConsistent: false,
    originalityChecked: false,
  });
  const [notes, setNotes] = useState('');
  const [githubProbe, setGithubProbe] = useState<GitHubInspectionResult | null>(null);
  const [checkingGithub, setCheckingGithub] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const visibleList = useMemo(() => {
    return credentials.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'queue') {
        return (
          item.verificationStatus === 'pending_review' ||
          item.verificationStatus === 'under_review'
        );
      }
      return item.verificationStatus === filter;
    });
  }, [credentials, filter]);

  const selectedItem = useMemo(() => {
    if (selectedId) {
      const match = credentials.find((c) => c.id === selectedId);
      if (match) return match;
    }
    return visibleList[0] || credentials[0] || null;
  }, [credentials, visibleList, selectedId]);

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
      setFilter('all');
    }
  }, [initialSelectedId]);

  useEffect(() => {
    if (!selectedItem) {
      setAuditLogs([]);
      return;
    }
    setChecklist(selectedItem.checklist);
    setNotes(selectedItem.reviewerNotes || '');
    setGithubProbe(null);
    setActionError(null);
    setActionSuccess(null);

    const unsub = subscribeAuditLogs(selectedItem.id, setAuditLogs);
    return () => unsub();
  }, [selectedItem?.id]);

  const allChecklistChecked =
    checklist.identityMatched &&
    checklist.artifactConfirmed &&
    checklist.timelineConsistent &&
    checklist.originalityChecked;

  const handleRunGithubProbe = async () => {
    if (!selectedItem?.evidenceUrl) return;
    setCheckingGithub(true);
    setActionError(null);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/verify/github-check', {
        method: 'POST',
        headers,
        body: JSON.stringify({ repoUrl: selectedItem.evidenceUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'GitHub inspection failed.');
        return;
      }
      setGithubProbe(data as GitHubInspectionResult);
    } catch {
      setActionError('Network error running GitHub verification check.');
    } finally {
      setCheckingGithub(false);
    }
  };

  const handleVerifierDecision = async (
    action: 'claim' | 'verify' | 'request_changes' | 'reject'
  ) => {
    if (!selectedItem) return;
    setActionError(null);
    setActionSuccess(null);

    if (action === 'verify' && !allChecklistChecked) {
      setActionError(
        'All 4 manual verification rubric criteria must be checked before issuing a verification seal.'
      );
      return;
    }

    if (
      (action === 'request_changes' || action === 'reject') &&
      notes.trim().length < BLUEPRINT_LIMITS.MIN_REJECT_NOTES
    ) {
      setActionError(
        `Provide at least ${BLUEPRINT_LIMITS.MIN_REJECT_NOTES} characters of officer audit notes explaining why changes are requested or rejected.`
      );
      return;
    }

    setProcessing(true);
    try {
      await performVerifierAction(
        user,
        selectedItem,
        action,
        checklist,
        notes,
        githubProbe?.summary
      );
      setActionSuccess(
        action === 'verify'
          ? 'Credential verified and cryptographic seal issued. It is now eligible for resume display.'
          : action === 'claim'
          ? 'Submission claimed for active manual review.'
          : action === 'request_changes'
          ? 'Returned to candidate with required changes.'
          : 'Credential rejected and permanently blocked from resume rendering.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Verification action failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0b1120]">
            Manual Verification Audit Workbench
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? 'Authorized Verification Officer session active. Every credential requires explicit 4-point manual sign-off.'
              : 'Candidate Audit Tracker. Only authorized Verification Officers can approve credentials or issue seals.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {QUEUE_FILTERS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-[#0b1120] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Queue List */}
        <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-xl divide-y divide-slate-200/80 overflow-hidden">
          {visibleList.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No submissions in this queue filter.
            </div>
          ) : (
            visibleList.map((item) => {
              const isSelected = selectedItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                    <span className="capitalize">{item.category}</span>
                    <span className="font-mono tabular-nums">{item.startDate}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {item.title}
                  </div>
                  <div className="text-xs text-slate-600 truncate mt-0.5">
                    {item.ownerName} · {item.organization}
                  </div>
                  <div className="mt-2">
                    <StatusLabel status={item.verificationStatus} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Inspection Detail Pane */}
        <div className="lg:col-span-8 space-y-6">
          {!selectedItem ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a credential submission to inspect its evidence and audit trail.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
                    <span className="capitalize font-medium text-slate-700">
                      {selectedItem.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {selectedItem.startDate} — {selectedItem.endDate}
                    </span>
                    <span aria-hidden="true">·</span>
                    <StatusLabel status={selectedItem.verificationStatus} />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    {selectedItem.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Candidate: <span className="font-medium text-slate-900">{selectedItem.ownerName}</span> ({selectedItem.ownerEmail}) · Organization: {selectedItem.organization}
                  </p>
                </div>

                {selectedItem.verificationSeal && (
                  <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 font-mono shrink-0">
                    {selectedItem.verificationSeal}
                  </div>
                )}
              </div>

              {/* Automated Anti-Fraud Risk Signals */}
              {(() => {
                const signals = detectFraudSignals(selectedItem, credentials);
                if (signals.length === 0) return null;
                return (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                      <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        Automated Fraud & Integrity Signals ({signals.length})
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {signals.map((sig, i) => (
                        <div key={i} className="text-xs text-amber-900">
                          <span className="font-semibold">{sig.title}:</span> {sig.detail}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Submitted Evidence Inspection */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-900">
                  Submitted Evidence & Integrity Artifacts
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <div>
                    <div className="text-slate-500 mb-1">Evidence Type</div>
                    <div className="font-medium text-slate-900 capitalize">
                      {selectedItem.evidenceType.replace('_', ' ')}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Supervisor / Issuer Reference</div>
                    <div className="font-medium text-slate-900">
                      {selectedItem.verifierContactName || 'Not provided'}
                      {selectedItem.verifierContactEmail
                        ? ` (${selectedItem.verifierContactEmail})`
                        : ''}
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <div className="text-slate-500 mb-1">Evidence URL</div>
                    {safeExternalHref(selectedItem.evidenceUrl) ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <a
                          href={safeExternalHref(selectedItem.evidenceUrl) as string}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-slate-900 font-medium hover:underline break-all"
                        >
                          <span>{safeExternalHref(selectedItem.evidenceUrl)}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                        {selectedItem.evidenceUrl?.includes('github.com') && (
                          <button
                            type="button"
                            onClick={handleRunGithubProbe}
                            disabled={checkingGithub}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                            {checkingGithub ? 'Inspecting Repo...' : 'Verify via GitHub API'}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-500">No valid HTTPS URL attached</span>
                    )}
                  </div>

                  {selectedItem.documentSha256 && (
                    <div className="md:col-span-2 pt-2 border-t border-slate-200">
                      <div className="flex items-center gap-1.5 font-medium text-slate-900">
                        <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          {selectedItem.documentName} ({formatBytes(selectedItem.documentSizeBytes)})
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 break-all mt-1">
                        SHA-256 Digest: {selectedItem.documentSha256}
                      </div>
                    </div>
                  )}

                  {(githubProbe || selectedItem.githubCheckSummary) && (
                    <div className="md:col-span-2 pt-2 border-t border-slate-200 space-y-2">
                      <div className="font-medium text-slate-900">
                        Live GitHub Inspection Output
                      </div>
                      <p className="font-mono text-[11px] text-slate-700">
                        {githubProbe?.summary || selectedItem.githubCheckSummary}
                      </p>
                      {githubProbe && githubProbe.recentCommits.length > 0 && (
                        <div className="space-y-1">
                          {githubProbe.recentCommits.map((c) => (
                            <div
                              key={c.sha}
                              className="text-[11px] font-mono text-slate-600 truncate"
                            >
                              {c.sha} · {c.author} · {c.message}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Technical Claims */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-900">Candidate Claims</h4>
                <p className="text-sm text-slate-600 leading-relaxed">{selectedItem.summary}</p>
                {selectedItem.highlights.length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1 pt-1">
                    {selectedItem.highlights.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 4-Point Manual Verification Checklist */}
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-900">
                    Four-Point Manual Audit Rubric
                  </h4>
                  <span className="text-xs text-slate-500">
                    {Object.values(checklist).filter(Boolean).length} / 4 confirmed
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      key: 'identityMatched' as const,
                      label: 'Identity & Authorship Match',
                      desc: 'Repo author, letter recipient, or issuer matches candidate.',
                    },
                    {
                      key: 'artifactConfirmed' as const,
                      label: 'Primary Artifact Confirmed',
                      desc: 'Live URL, certificate ID, or document hash inspected.',
                    },
                    {
                      key: 'timelineConsistent' as const,
                      label: 'Timeline & Scope Consistent',
                      desc: 'Dates and claimed responsibilities align with proof.',
                    },
                    {
                      key: 'originalityChecked' as const,
                      label: 'Originality & Anti-Fake Check',
                      desc: 'No fabricated organizations or cloned template claims.',
                    },
                  ].map((rule) => (
                    <label
                      key={rule.key}
                      className={`flex items-start gap-3 p-3 border rounded-xl text-xs transition-colors ${
                        isAdmin ? 'cursor-pointer hover:bg-slate-50' : 'opacity-80'
                      } ${
                        checklist[rule.key]
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!isAdmin}
                        checked={checklist[rule.key]}
                        onChange={(e) =>
                          setChecklist((prev) => ({
                            ...prev,
                            [rule.key]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                      />
                      <div>
                        <div className="font-medium text-slate-900">{rule.label}</div>
                        <div className="text-slate-500 mt-0.5">{rule.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>

                {isAdmin && (
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Officer Audit Notes (required when requesting changes or rejecting)
                      </label>
                      <textarea
                        rows={2}
                        maxLength={BLUEPRINT_LIMITS.MAX_REVIEWER_NOTES}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Record verification findings, commit SHA checked, or missing evidence..."
                        className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>

                    {actionError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{actionError}</span>
                      </div>
                    )}

                    {actionSuccess && (
                      <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{actionSuccess}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      {(selectedItem.verificationStatus === 'pending_review' ||
                        selectedItem.verificationStatus === 'under_review') && (
                        <>
                          {selectedItem.verificationStatus === 'pending_review' && (
                            <button
                              type="button"
                              disabled={processing}
                              onClick={() => handleVerifierDecision('claim')}
                              className="px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Claim for Review
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={processing || !allChecklistChecked}
                            onClick={() => handleVerifierDecision('verify')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Approve & Issue Verification Seal
                          </button>
                        </>
                      )}

                      {(selectedItem.verificationStatus === 'pending_review' ||
                        selectedItem.verificationStatus === 'under_review' ||
                        selectedItem.verificationStatus === 'verified') && (
                        <>
                          <button
                            type="button"
                            disabled={processing}
                            onClick={() => handleVerifierDecision('request_changes')}
                            className="px-4 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Request Changes
                          </button>
                          <button
                            type="button"
                            disabled={processing}
                            onClick={() => handleVerifierDecision('reject')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject Submission
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Immutable Audit Log */}
              <div className="pt-5 border-t border-slate-200 space-y-3">
                <h4 className="text-xs font-semibold text-slate-900">
                  Immutable Verification Audit Trail
                </h4>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No audit events recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2 border-b border-slate-100 last:border-none text-xs"
                      >
                        <div>
                          <span className="font-medium text-slate-900 capitalize">
                            {log.action.replace('_', ' ')}
                          </span>{' '}
                          <span className="text-slate-500">
                            ({log.fromStatus} → {log.toStatus}) by {log.actorEmail}
                          </span>
                          {log.notes && (
                            <p className="text-slate-600 mt-0.5">{log.notes}</p>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {log.createdAt?.toDate
                            ? log.createdAt.toDate().toLocaleString()
                            : 'Pending sync'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
