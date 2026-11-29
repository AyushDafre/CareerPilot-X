import { useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  GitBranch,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { computeFileSha256, formatBytes } from '../lib/crypto';
import {
  createCredentialRecord,
  CredentialFormInput,
  updateCandidateCredential,
} from '../lib/credentialService';
import { getAuthBearerHeaders } from '../lib/firebase';
import {
  isChronologyInvalid,
  isConsumerEmailDomain,
  safeExternalHref,
} from '../lib/security';
import {
  BLUEPRINT_LIMITS,
  CredentialCategory,
  CredentialRecord,
  EvidenceType,
  GitHubInspectionResult,
} from '../types/career';

interface Props {
  user: User;
  ownerName: string;
  editingItem: CredentialRecord | null;
  initialPreset?: {
    title: string;
    summary: string;
    techStack: string[];
  } | null;
  existingCredentials: CredentialRecord[];
  onClose: () => void;
}

const CATEGORIES: Array<{ value: CredentialCategory; label: string }> = [
  { value: 'project', label: 'Project' },
  { value: 'internship', label: 'Internship' },
  { value: 'experience', label: 'Work Experience' },
  { value: 'certification', label: 'Certification' },
  { value: 'education', label: 'Education' },
];

const EVIDENCE_TYPES: Array<{ value: EvidenceType; label: string }> = [
  { value: 'github_repo', label: 'GitHub Repository' },
  { value: 'offer_letter', label: 'Offer / Completion Letter' },
  { value: 'certificate_id', label: 'Certificate ID & Issuer URL' },
  { value: 'deployed_url', label: 'Live Deployment / Demo' },
  { value: 'supervisor_attestation', label: 'Supervisor Attestation' },
  { value: 'transcript', label: 'Official Academic Transcript' },
];

export function CredentialFormModal({
  user,
  ownerName,
  editingItem,
  initialPreset,
  existingCredentials,
  onClose,
}: Props) {
  const [category, setCategory] = useState<CredentialCategory>(editingItem?.category || 'project');
  const [title, setTitle] = useState(editingItem?.title || initialPreset?.title || '');
  const [organization, setOrganization] = useState(editingItem?.organization || '');
  const [roleOrSubtitle, setRoleOrSubtitle] = useState(editingItem?.roleOrSubtitle || '');
  const [startDate, setStartDate] = useState(editingItem?.startDate || '2026-01');
  const [endDate, setEndDate] = useState(editingItem?.endDate || 'Present');
  const [summary, setSummary] = useState(editingItem?.summary || initialPreset?.summary || '');
  const [highlights, setHighlights] = useState<string[]>(
    editingItem?.highlights?.length ? editingItem.highlights : ['']
  );
  const [techInput, setTechInput] = useState(
    editingItem?.techStack?.join(', ') || initialPreset?.techStack?.join(', ') || ''
  );
  const [evidenceType, setEvidenceType] = useState<EvidenceType>(
    editingItem?.evidenceType || 'github_repo'
  );
  const [evidenceUrl, setEvidenceUrl] = useState(editingItem?.evidenceUrl || '');
  const [verifierContactName, setVerifierContactName] = useState(
    editingItem?.verifierContactName || ''
  );
  const [verifierContactEmail, setVerifierContactEmail] = useState(
    editingItem?.verifierContactEmail || ''
  );
  const [documentName, setDocumentName] = useState(editingItem?.documentName || '');
  const [documentSha256, setDocumentSha256] = useState(editingItem?.documentSha256 || '');
  const [documentSizeBytes, setDocumentSizeBytes] = useState(
    editingItem?.documentSizeBytes || 0
  );
  const [githubCheckSummary, setGithubCheckSummary] = useState(
    editingItem?.githubCheckSummary || ''
  );
  const [githubInspection, setGithubInspection] = useState<GitHubInspectionResult | null>(null);

  const [checkingGithub, setCheckingGithub] = useState(false);
  const [refiningBullets, setRefiningBullets] = useState(false);
  const [hashingFile, setHashingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fraudWarning, setFraudWarning] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setFraudWarning(null);
    if (file.size > BLUEPRINT_LIMITS.MAX_DOC_BYTES) {
      setErrorMsg('Supporting evidence file must be under 50 MB.');
      return;
    }
    setHashingFile(true);
    try {
      const digest = await computeFileSha256(file);
      const duplicateMatch = existingCredentials.find(
        (c) => c.id !== editingItem?.id && c.documentSha256 === digest
      );
      if (duplicateMatch) {
        setFraudWarning(
          `Notice: This exact file fingerprint matches "${duplicateMatch.title}". Reusing an unrelated document across entries will be flagged during manual audit.`
        );
      }
      setDocumentName(file.name.slice(0, BLUEPRINT_LIMITS.MAX_DOC_NAME));
      setDocumentSha256(digest);
      setDocumentSizeBytes(file.size);
    } catch {
      setErrorMsg('Failed to compute SHA-256 checksum for the selected document.');
    } finally {
      setHashingFile(false);
    }
  };

  const handleGitHubInspect = async () => {
    setErrorMsg(null);
    setCheckingGithub(true);
    setGithubInspection(null);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/verify/github-check', {
        method: 'POST',
        headers,
        body: JSON.stringify({ repoUrl: evidenceUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'GitHub inspection failed.');
        return;
      }
      setGithubInspection(data as GitHubInspectionResult);
      setGithubCheckSummary(data.summary || '');
    } catch {
      setErrorMsg('Network error inspecting GitHub repository.');
    } finally {
      setCheckingGithub(false);
    }
  };

  const handleRefineBullets = async () => {
    setErrorMsg(null);
    setRefiningBullets(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/ai/refine-bullets', {
        method: 'POST',
        headers,
        body: JSON.stringify({ title, organization, summary }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not refine bullets.');
        return;
      }
      if (Array.isArray(data.bullets) && data.bullets.length > 0) {
        setHighlights(data.bullets.slice(0, BLUEPRINT_LIMITS.MAX_HIGHLIGHTS));
      }
    } catch {
      setErrorMsg('Network error calling bullet refinement service.');
    } finally {
      setRefiningBullets(false);
    }
  };

  const validateForSubmit = (submitForReview: boolean): string | null => {
    if (title.trim().length < 2) return 'Title must be at least 2 characters.';
    if (organization.trim().length < 2)
      return 'Organization or issuer must be at least 2 characters.';
    if (isChronologyInvalid(startDate, endDate)) {
      return 'End date cannot precede the start date.';
    }
    if (summary.trim().length < BLUEPRINT_LIMITS.MIN_SUMMARY) {
      return `Technical summary must be at least ${BLUEPRINT_LIMITS.MIN_SUMMARY} characters.`;
    }
    if (evidenceUrl.trim() && !safeExternalHref(evidenceUrl)) {
      return 'Evidence URL must use a valid https:// address.';
    }
    if (submitForReview) {
      const hasUrl = Boolean(safeExternalHref(evidenceUrl));
      const hasDoc = documentSha256.trim().length === 64;
      const hasContact =
        verifierContactName.trim().length >= 2 && verifierContactEmail.includes('@');
      if (!hasUrl && !hasDoc) {
        return 'Submitting for manual verification requires at least a valid HTTPS Evidence URL or a SHA-256 fingerprinted document.';
      }
      if (category === 'internship' && !hasDoc && !hasContact) {
        return 'Internships require either an offer/completion letter document hash or a supervisor reference email.';
      }
    }
    return null;
  };

  const handleSubmit = async (submitForReview: boolean) => {
    const validationErr = validateForSubmit(submitForReview);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    const payload: CredentialFormInput = {
      category,
      title,
      organization,
      roleOrSubtitle,
      startDate,
      endDate,
      summary,
      highlights: highlights.filter((h) => h.trim().length > 0),
      techStack: techInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      evidenceType,
      evidenceUrl,
      verifierContactName,
      verifierContactEmail,
      documentName,
      documentSha256,
      documentSizeBytes,
      githubCheckSummary,
    };

    try {
      if (editingItem) {
        await updateCandidateCredential(user, editingItem, payload, submitForReview);
      } else {
        await createCredentialRecord(user, ownerName, payload, submitForReview);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save credential.');
    } finally {
      setSubmitting(false);
    }
  };

  const showConsumerEmailNotice =
    (category === 'internship' || category === 'experience') &&
    isConsumerEmailDomain(verifierContactEmail);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cred-modal-title"
    >
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl overflow-hidden my-8 shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="cred-modal-title" className="font-display text-base font-semibold text-slate-900">
              {editingItem ? 'Edit Unverified Credential' : 'Add Career Credential & Proof'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Items remain excluded from your resume until manually verified by an officer.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              <span>{errorMsg}</span>
            </div>
          )}

          {fraudWarning && (
            <div className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>{fraudWarning}</span>
            </div>
          )}

          {/* Category segmented tabs */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              Credential Category
            </label>
            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategory(cat.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    category === cat.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Title / Role / Degree *
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.MAX_TITLE}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Full Stack Engineering Intern"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Organization / Institution / Repo Scope *
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.MAX_ORG}
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g. Acme Cloud Systems or Open Source"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Credential ID or Team Subtitle
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.MAX_ROLE_SUBTITLE}
                value={roleOrSubtitle}
                onChange={(e) => setRoleOrSubtitle(e.target.value)}
                placeholder="e.g. Platform Infrastructure Team"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Start (YYYY-MM) *
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.MAX_DATE}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  placeholder="2026-01"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  End (YYYY-MM / Present) *
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.MAX_DATE}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  placeholder="2026-06"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-medium text-slate-700">
                Factual Scope & Deliverables Summary *
              </label>
              <button
                type="button"
                onClick={handleRefineBullets}
                disabled={refiningBullets || summary.trim().length < 10}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {refiningBullets ? 'Refining...' : 'Refine Bullets from Facts'}
              </button>
            </div>
            <textarea
              rows={3}
              maxLength={BLUEPRINT_LIMITS.MAX_SUMMARY}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe exact architecture, deliverables, and verifiable responsibilities..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700">
                Resume Bullet Points (Max {BLUEPRINT_LIMITS.MAX_HIGHLIGHTS})
              </label>
              {highlights.length < BLUEPRINT_LIMITS.MAX_HIGHLIGHTS && (
                <button
                  type="button"
                  onClick={() => setHighlights([...highlights, ''])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Bullet
                </button>
              )}
            </div>
            <div className="space-y-2">
              {highlights.map((bullet, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.MAX_HIGHLIGHT_LEN}
                    value={bullet}
                    onChange={(e) => {
                      const next = [...highlights];
                      next[idx] = e.target.value;
                      setHighlights(next);
                    }}
                    placeholder={`Bullet ${idx + 1} (factual achievement or deliverable)`}
                    className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                  {highlights.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setHighlights(highlights.filter((_, i) => i !== idx))}
                      aria-label="Remove bullet"
                      className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Technologies / Skills (comma separated, max 12)
            </label>
            <input
              type="text"
              value={techInput}
              onChange={(e) => setTechInput(e.target.value)}
              placeholder="React, TypeScript, Express, MongoDB, FastAPI"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>

          {/* Mandatory Verification Evidence Section */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Mandatory Verification Evidence Locker
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Attach HTTPS verification URLs, official reference email, and cryptographic SHA-256
                  document hashes. Duplicate hashes or unverified claims are flagged during audit.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Primary Evidence Type
                </label>
                <select
                  value={evidenceType}
                  onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                >
                  {EVIDENCE_TYPES.map((ev) => (
                    <option key={ev.value} value={ev.value}>
                      {ev.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Evidence Verification URL (HTTPS only)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    maxLength={BLUEPRINT_LIMITS.MAX_URL}
                    value={evidenceUrl}
                    onChange={(e) => setEvidenceUrl(e.target.value)}
                    placeholder="https://github.com/user/repo or verification link"
                    className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                  {evidenceUrl.includes('github.com') && (
                    <button
                      type="button"
                      onClick={handleGitHubInspect}
                      disabled={checkingGithub}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      {checkingGithub ? 'Checking...' : 'Check Repo'}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Supervisor / Issuer Reference Name
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.MAX_DISPLAY_NAME}
                  value={verifierContactName}
                  onChange={(e) => setVerifierContactName(e.target.value)}
                  placeholder="Engineering Manager or Professor Name"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Official Reference Email
                </label>
                <input
                  type="email"
                  maxLength={BLUEPRINT_LIMITS.MAX_EMAIL}
                  value={verifierContactEmail}
                  onChange={(e) => setVerifierContactEmail(e.target.value)}
                  placeholder="manager@company.com"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
                {showConsumerEmailNotice && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Use an official corporate or institutional email when available; personal webmail domains trigger manual scrutiny.
                  </p>
                )}
              </div>
            </div>

            {githubInspection && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-medium text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>GitHub Repository Snapshot Attached: {githubInspection.fullName}</span>
                </div>
                <p className="text-slate-600 font-mono">{githubInspection.summary}</p>
              </div>
            )}

            {/* Supporting Document SHA-256 Hash Upload */}
            <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900">
                    Supporting Document Fingerprint (Offer Letter, Certificate, Transcript)
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Files are hashed locally in your browser using SHA-256 to prove tamper-free authenticity.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{hashingFile ? 'Hashing...' : 'Select File to Hash'}</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.docx"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              </div>

              {documentSha256 && (
                <div className="mt-3 pt-3 border-t border-slate-200 flex items-start gap-2 text-xs text-slate-700">
                  <FileCheck2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      {documentName} ({formatBytes(documentSizeBytes)})
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 break-all mt-0.5">
                      SHA-256: {documentSha256}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(false)}
              className="px-4 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(true)}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit for Manual Verification'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
