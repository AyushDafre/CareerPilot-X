import { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileCheck2,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { deleteCandidateCredential } from '../lib/credentialService';
import { formatBytes } from '../lib/crypto';
import { safeExternalHref } from '../lib/security';
import { CredentialCategory, CredentialRecord } from '../types/career';
import { StatusLabel } from './StatusLabel';

interface Props {
  credentials: CredentialRecord[];
  loading: boolean;
  onAddNew: () => void;
  onEdit: (item: CredentialRecord) => void;
  onInspectAudit: (item: CredentialRecord) => void;
}

const CATEGORY_FILTERS: Array<{ id: 'all' | CredentialCategory; label: string }> = [
  { id: 'all', label: 'All Entries' },
  { id: 'project', label: 'Projects' },
  { id: 'internship', label: 'Internships' },
  { id: 'experience', label: 'Experience' },
  { id: 'certification', label: 'Certifications' },
  { id: 'education', label: 'Education' },
];

export function CredentialLedger({
  credentials,
  loading,
  onAddNew,
  onEdit,
  onInspectAudit,
}: Props) {
  const [filterCat, setFilterCat] = useState<'all' | CredentialCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return credentials.filter((item) => {
      if (filterCat !== 'all' && item.category !== filterCat) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.organization.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [credentials, filterCat, searchQuery]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteCandidateCredential(id);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-xl divide-y divide-slate-100">
        {[1, 2, 3].map((row) => (
          <div key={row} className="h-20 px-6 py-4 animate-pulse flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-4 w-48 bg-slate-200 rounded" />
              <div className="h-3 w-72 bg-slate-100 rounded" />
            </div>
            <div className="h-6 w-28 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {CATEGORY_FILTERS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterCat(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterCat === tab.id
                  ? 'bg-white text-[#0b1120] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or organization..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Credential
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-xl p-12 text-center">
          <h3 className="font-display text-base font-semibold text-slate-900">
            {credentials.length === 0
              ? 'No credentials submitted yet'
              : 'No matching credentials'}
          </h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            {credentials.length === 0
              ? 'Submit a project, internship, certification, or degree with verifiable evidence. Only manually audited credentials appear on your resume.'
              : 'Adjust your category filter or search query to view your submissions.'}
          </p>
          {credentials.length === 0 && (
            <button
              type="button"
              onClick={onAddNew}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Log First Credential
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-xl divide-y divide-slate-200/80 overflow-hidden">
          {filtered.map((item) => {
            const canEdit =
              item.verificationStatus === 'draft' ||
              item.verificationStatus === 'changes_requested';
            const safeUrl = safeExternalHref(item.evidenceUrl);

            return (
              <div key={item.id} className="p-6 hover:bg-slate-50/40 transition-colors space-y-3.5">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="capitalize font-medium text-slate-700">
                        {item.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.startDate} — {item.endDate}
                      </span>
                      <span aria-hidden="true">·</span>
                      <StatusLabel status={item.verificationStatus} />
                    </div>

                    <h3 className="font-display text-base font-semibold text-[#0b1120]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {item.organization}
                      {item.roleOrSubtitle ? ` · ${item.roleOrSubtitle}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectAudit(item)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Audit Trail
                    </button>

                    {canEdit ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onEdit(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          {item.verificationStatus === 'changes_requested'
                            ? 'Revise & Resubmit'
                            : 'Edit'}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleDelete(item.id)}
                          aria-label="Delete draft credential"
                          className="p-1.5 text-slate-400 hover:text-red-600 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500 px-2.5 py-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        Locked
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed max-w-4xl">{item.summary}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 pt-1">
                  <span>Proof: {item.evidenceType.replace('_', ' ')}</span>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-900 font-medium hover:underline"
                    >
                      <span>Evidence Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {item.documentSha256 && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600">
                      <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />
                      {item.documentName} ({formatBytes(item.documentSizeBytes)}) ·{' '}
                      {item.documentSha256.slice(0, 12)}...
                    </span>
                  )}
                  {item.verificationSeal && (
                    <span className="font-mono text-emerald-800 font-medium">
                      Seal: {item.verificationSeal}
                    </span>
                  )}
                </div>

                {item.reviewerNotes && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">Officer Audit Note: </span>
                    {item.reviewerNotes}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
