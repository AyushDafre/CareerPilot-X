import { useState } from 'react';
import { CheckCircle2, FileSearch, ShieldAlert, Upload } from 'lucide-react';
import { computeFileSha256 } from '../lib/crypto';
import { CredentialRecord } from '../types/career';

interface Props {
  credentials: CredentialRecord[];
}

export function SealIntegrityTool({ credentials }: Props) {
  const [sealQuery, setSealQuery] = useState('');
  const [checkingFile, setCheckingFile] = useState(false);
  const [fileCheckResult, setFileCheckResult] = useState<{
    fileName: string;
    sha256: string;
    matchedCredential: CredentialRecord | null;
  } | null>(null);

  const trimmedSeal = sealQuery.trim().toUpperCase();
  const sealMatch =
    trimmedSeal.length >= 4
      ? credentials.find(
          (c) =>
            c.verificationSeal &&
            c.verificationSeal.toUpperCase() === trimmedSeal &&
            c.verificationStatus === 'verified'
        ) || null
      : null;

  const handleFileVerify = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCheckingFile(true);
    try {
      const digest = await computeFileSha256(file);
      const match = credentials.find((c) => c.documentSha256 === digest) || null;
      setFileCheckResult({
        fileName: file.name,
        sha256: digest,
        matchedCredential: match,
      });
    } finally {
      setCheckingFile(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-5">
      <div>
        <h3 className="font-display text-sm font-semibold text-[#0b1120]">
          Cryptographic Seal & Document Integrity Checker
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Verify a Seal ID or drop a local document to confirm its SHA-256 fingerprint matches your
          sealed record byte-for-byte.
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Verify Seal Code
          </label>
          <div className="relative">
            <FileSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sealQuery}
              onChange={(e) => setSealQuery(e.target.value)}
              placeholder="e.g. CPX-2026-..."
              className="w-full pl-8 pr-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>
          {trimmedSeal.length >= 4 && (
            <div className="mt-2 text-xs">
              {sealMatch ? (
                <div className="flex items-start gap-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Valid Seal: {sealMatch.title}</div>
                    <div className="text-[11px] text-emerald-800">
                      {sealMatch.organization} · Verified by {sealMatch.reviewerEmail || 'Officer'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-600">
                  <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>No active verified credential found for this seal code.</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-700">
              Document SHA-256 Tamper Check
            </span>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>{checkingFile ? 'Checking...' : 'Check File Hash'}</span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.docx"
                onChange={handleFileVerify}
                className="sr-only"
              />
            </label>
          </div>

          {fileCheckResult && (
            <div className="mt-2.5 text-xs">
              {fileCheckResult.matchedCredential ? (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 space-y-0.5">
                  <div className="font-semibold">
                    Authentic Match: {fileCheckResult.matchedCredential.title}
                  </div>
                  <div className="font-mono text-[11px] break-all text-emerald-800">
                    SHA-256: {fileCheckResult.sha256}
                  </div>
                </div>
              ) : (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 space-y-0.5">
                  <div className="font-semibold">
                    No matching sealed record for {fileCheckResult.fileName}
                  </div>
                  <div className="font-mono text-[11px] break-all text-amber-800">
                    Computed: {fileCheckResult.sha256}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
