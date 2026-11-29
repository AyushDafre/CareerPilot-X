import { useState } from 'react';
import { ShieldCheck, Lock, Printer } from 'lucide-react';
import { CredentialRecord, PrivateUserAccount } from '../types/career';
import { StatusLabel } from './StatusLabel';

interface Props {
  account: PrivateUserAccount | null;
  fallbackName: string;
  fallbackEmail: string;
  credentials: CredentialRecord[];
  onGoToLedger: () => void;
}

export function VerifiedResumeView({
  account,
  fallbackName,
  fallbackEmail,
  credentials,
  onGoToLedger,
}: Props) {
  const [density, setDensity] = useState<'editorial' | 'compact'>('editorial');

  // STRICT ZERO-FAKE POLICY: Only manually verified credentials may appear on the resume
  const verifiedItems = credentials.filter((c) => c.verificationStatus === 'verified');
  const withheldItems = credentials.filter((c) => c.verificationStatus !== 'verified');

  const experienceAndInternships = verifiedItems.filter(
    (c) => c.category === 'experience' || c.category === 'internship'
  );
  const projects = verifiedItems.filter((c) => c.category === 'project');
  const education = verifiedItems.filter((c) => c.category === 'education');
  const certifications = verifiedItems.filter((c) => c.category === 'certification');

  const allSkills = Array.from(
    new Set(verifiedItems.flatMap((item) => item.techStack || []))
  );

  const displayName = account?.displayName || fallbackName || 'Verified Candidate';
  const headline = account?.headline || 'Full Stack Software Engineer';

  return (
    <div className="space-y-6">
      {/* Studio Toolbar (Hidden on Print) */}
      <div className="print:hidden bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Verified-Only Resume Studio
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Displaying {verifiedItems.length} manually verified credential
            {verifiedItems.length === 1 ? '' : 's'}. {withheldItems.length} unverified
            submission{withheldItems.length === 1 ? ' is' : 's are'} strictly withheld.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setDensity('editorial')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                density === 'editorial'
                  ? 'bg-white text-[#0b1120] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Executive
            </button>
            <button
              type="button"
              onClick={() => setDensity('compact')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                density === 'compact'
                  ? 'bg-white text-[#0b1120] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Compact ATS
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={verifiedItems.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save Verified PDF
          </button>
        </div>
      </div>

      {/* Document Studio Surface */}
      {verifiedItems.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-xl p-12 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Your Verified Resume Is Currently Empty
          </h3>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            To prevent unverified or fabricated claims, CareerPilot X strictly withholds draft,
            pending, and rejected credentials from your resume until a Verification Officer issues
            a manual seal.
          </p>
          <button
            type="button"
            onClick={onGoToLedger}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Open Credential Ledger
          </button>
        </div>
      ) : (
        <div className="bg-slate-200/50 border border-slate-200/90 rounded-2xl p-4 md:p-10 print:bg-white print:border-none print:p-0">
          <article
            className={`bg-white border border-slate-200/90 rounded-xl max-w-4xl mx-auto shadow-sm print:shadow-none print:border-none print:p-0 ${
              density === 'editorial' ? 'p-8 md:p-12 space-y-7' : 'p-6 md:p-9 space-y-5'
            }`}
          >
            {/* Resume Header */}
            <header className="pb-5 border-b border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b1120]">
                  {displayName}
                </h1>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                  <ShieldCheck className="w-4 h-4" />
                  CareerPilot X Verified Ledger
                </span>
              </div>
              <p className="text-sm font-medium text-slate-700 mt-1">{headline}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-2">
                <span>{account?.email || fallbackEmail}</span>
                {account?.location && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{account.location}</span>
                  </>
                )}
                {account?.phone && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{account.phone}</span>
                  </>
                )}
                {account?.githubHandle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">github.com/{account.githubHandle}</span>
                  </>
                )}
                {account?.linkedinUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{account.linkedinUrl}</span>
                  </>
                )}
              </div>
            </header>

            {/* Verified Experience & Internships */}
            {experienceAndInternships.length > 0 && (
              <section className="space-y-3.5">
                <h2 className="font-display text-xs font-bold tracking-wider uppercase text-slate-500 border-b border-slate-200 pb-1.5">
                  Experience & Internships
                </h2>
                <div className={density === 'editorial' ? 'space-y-5' : 'space-y-3.5'}>
                  {experienceAndInternships.map((item) => (
                    <div key={item.id} className="space-y-1.5">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                        <div className="text-sm font-semibold text-slate-900">
                          {item.title} ·{' '}
                          <span className="font-medium text-slate-700">{item.organization}</span>
                        </div>
                        <div className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                          {item.startDate} — {item.endDate}
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.summary}</p>
                      {item.highlights.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                          {item.highlights.map((bullet, idx) => (
                            <li key={idx}>{bullet}</li>
                          ))}
                        </ul>
                      )}
                      <div className="text-[11px] font-mono text-emerald-800 pt-0.5">
                        Verified Credential · Seal {item.verificationSeal}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Verified Projects */}
            {projects.length > 0 && (
              <section className="space-y-3.5">
                <h2 className="font-display text-xs font-bold tracking-wider uppercase text-slate-500 border-b border-slate-200 pb-1.5">
                  Verified Engineering Projects
                </h2>
                <div className={density === 'editorial' ? 'space-y-5' : 'space-y-3.5'}>
                  {projects.map((item) => (
                    <div key={item.id} className="space-y-1.5">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                        <div className="text-sm font-semibold text-slate-900">
                          {item.title}
                          {item.organization ? ` · ${item.organization}` : ''}
                        </div>
                        <div className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                          {item.startDate} — {item.endDate}
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.summary}</p>
                      {item.highlights.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                          {item.highlights.map((bullet, idx) => (
                            <li key={idx}>{bullet}</li>
                          ))}
                        </ul>
                      )}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-500 pt-0.5">
                        <span className="text-emerald-800">Seal {item.verificationSeal}</span>
                        {item.techStack.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.techStack.join(' · ')}</span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Verified Education */}
            {education.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-xs font-bold tracking-wider uppercase text-slate-500 border-b border-slate-200 pb-1.5">
                  Education
                </h2>
                <div className="space-y-3">
                  {education.map((item) => (
                    <div key={item.id} className="space-y-1">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                        <div className="text-sm font-semibold text-slate-900">
                          {item.title} ·{' '}
                          <span className="font-medium text-slate-700">{item.organization}</span>
                        </div>
                        <div className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                          {item.startDate} — {item.endDate}
                        </div>
                      </div>
                      <p className="text-xs text-slate-600">{item.summary}</p>
                      <div className="text-[11px] font-mono text-emerald-800">
                        Seal {item.verificationSeal}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Verified Certifications */}
            {certifications.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-xs font-bold tracking-wider uppercase text-slate-500 border-b border-slate-200 pb-1.5">
                  Certifications
                </h2>
                <div className="space-y-2.5">
                  {certifications.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{item.title}</span>
                        <span className="text-slate-600"> — {item.organization}</span>
                        <span className="font-mono text-emerald-800 ml-2">
                          ({item.verificationSeal})
                        </span>
                      </div>
                      <span className="font-mono text-slate-500 tabular-nums shrink-0">
                        {item.startDate}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Verified Technical Stack */}
            {allSkills.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-display text-xs font-bold tracking-wider uppercase text-slate-500 border-b border-slate-200 pb-1.5">
                  Verified Technical Stack
                </h2>
                <p className="text-xs text-slate-700 leading-relaxed">{allSkills.join(' · ')}</p>
              </section>
            )}
          </article>
        </div>
      )}

      {/* Withheld Unverified Credentials Disclosure (Hidden on Print) */}
      {withheldItems.length > 0 && (
        <div className="print:hidden bg-white border border-slate-200/90 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <Lock className="w-4 h-4 text-slate-600" />
            <span>Withheld from Resume Pending Manual Verification ({withheldItems.length})</span>
          </div>
          <div className="divide-y divide-slate-100">
            {withheldItems.map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="text-slate-700">
                  <span className="font-medium text-slate-900">{item.title}</span> ·{' '}
                  {item.organization}
                </div>
                <StatusLabel status={item.verificationStatus} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
