import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  FileText,
  Lock,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { getAuthBearerHeaders } from '../lib/firebase';
import { CredentialRecord } from '../types/career';

interface Props {
  candidateName: string;
  credentials: CredentialRecord[];
  onStartSuggestedProject: (preset: {
    title: string;
    summary: string;
    techStack: string[];
  }) => void;
  onGoToLedger: () => void;
}

type CopilotMode = 'job-match' | 'interview' | 'outreach';

interface JobMatchResult {
  matchedSkills: string[];
  missingSkills: string[];
  tailoredPitch: string;
  actionableProjects: Array<{
    title: string;
    rationale: string;
    suggestedStack: string[];
  }>;
}

interface InterviewTurn {
  question: string;
  candidateAnswer?: string;
  strengths?: string;
  coachingFeedback?: string;
}

interface OutreachResult {
  subjectLine: string;
  body: string;
}

export function AICareerCopilot({
  candidateName,
  credentials,
  onStartSuggestedProject,
  onGoToLedger,
}: Props) {
  const verifiedCredentials = credentials.filter((c) => c.verificationStatus === 'verified');
  const [mode, setMode] = useState<CopilotMode>('job-match');

  // Job Fit state
  const [targetRole, setTargetRole] = useState('Full Stack Software Engineer');
  const [jobDescription, setJobDescription] = useState('');
  const [matching, setMatching] = useState(false);
  const [matchResult, setMatchResult] = useState<JobMatchResult | null>(null);

  // Mock Interview state
  const [selectedCredId, setSelectedCredId] = useState<string>(
    verifiedCredentials[0]?.id || ''
  );
  const [interviewTurns, setInterviewTurns] = useState<InterviewTurn[]>([]);
  const [answerDraft, setAnswerDraft] = useState('');
  const [interviewing, setInterviewing] = useState(false);

  // Outreach state
  const [companyName, setCompanyName] = useState('');
  const [outreachRole, setOutreachRole] = useState('Full Stack Developer');
  const [outreachTone, setOutreachTone] = useState<'formal_cover_letter' | 'concise_outreach'>(
    'concise_outreach'
  );
  const [generatingOutreach, setGeneratingOutreach] = useState(false);
  const [outreachResult, setOutreachResult] = useState<OutreachResult | null>(null);
  const [copiedOutreach, setCopiedOutreach] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const compactVerified = verifiedCredentials.map((c) => ({
    category: c.category,
    title: c.title,
    organization: c.organization,
    summary: c.summary,
    techStack: c.techStack || [],
    verificationSeal: c.verificationSeal || '',
  }));

  const handleRunJobMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMatching(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/ai/job-match', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetRole,
          jobDescription,
          verifiedCredentials: compactVerified,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Job fit analysis failed.');
        return;
      }
      setMatchResult(data as JobMatchResult);
    } catch {
      setErrorMsg('Network error running AI job fit analysis.');
    } finally {
      setMatching(false);
    }
  };

  const activeInterviewCred =
    verifiedCredentials.find((c) => c.id === selectedCredId) || verifiedCredentials[0];

  const handleStartInterview = async () => {
    if (!activeInterviewCred) return;
    setErrorMsg(null);
    setInterviewing(true);
    setInterviewTurns([]);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/ai/mock-interview', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          credential: {
            category: activeInterviewCred.category,
            title: activeInterviewCred.title,
            organization: activeInterviewCred.organization,
            summary: activeInterviewCred.summary,
            techStack: activeInterviewCred.techStack || [],
            verificationSeal: activeInterviewCred.verificationSeal || '',
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to start mock interview.');
        return;
      }
      setInterviewTurns([{ question: data.question }]);
    } catch {
      setErrorMsg('Network error starting mock interview.');
    } finally {
      setInterviewing(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInterviewCred || interviewTurns.length === 0 || !answerDraft.trim()) return;
    const latestTurn = interviewTurns[interviewTurns.length - 1];
    setErrorMsg(null);
    setInterviewing(true);

    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/ai/mock-interview', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          credential: {
            category: activeInterviewCred.category,
            title: activeInterviewCred.title,
            organization: activeInterviewCred.organization,
            summary: activeInterviewCred.summary,
            techStack: activeInterviewCred.techStack || [],
            verificationSeal: activeInterviewCred.verificationSeal || '',
          },
          question: latestTurn.question,
          candidateAnswer: answerDraft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to evaluate answer.');
        return;
      }

      setInterviewTurns((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          candidateAnswer: answerDraft.trim(),
          strengths: data.strengths,
          coachingFeedback: data.coachingFeedback,
        };
        if (data.followUpQuestion) {
          updated.push({ question: data.followUpQuestion });
        }
        return updated;
      });
      setAnswerDraft('');
    } catch {
      setErrorMsg('Network error evaluating interview response.');
    } finally {
      setInterviewing(false);
    }
  };

  const handleGenerateOutreach = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setGeneratingOutreach(true);
    setCopiedOutreach(false);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/ai/cover-letter', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          candidateName,
          companyName,
          targetRole: outreachRole,
          tone: outreachTone,
          verifiedCredentials: compactVerified,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to generate outreach draft.');
        return;
      }
      setOutreachResult(data as OutreachResult);
    } catch {
      setErrorMsg('Network error generating verified outreach.');
    } finally {
      setGeneratingOutreach(false);
    }
  };

  const handleCopyOutreach = async () => {
    if (!outreachResult) return;
    await navigator.clipboard.writeText(
      `Subject: ${outreachResult.subjectLine}\n\n${outreachResult.body}`
    );
    setCopiedOutreach(true);
    setTimeout(() => setCopiedOutreach(false), 2000);
  };

  if (verifiedCredentials.length === 0) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-2xl p-10 md:p-14 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="font-display text-xl font-semibold text-[#0b1120]">
          AI Career Studio Requires Verified Credentials
        </h2>
        <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
          To guarantee truthful career recommendations, mock interviews, and cover letters, Gemini
          only operates on credentials that have passed manual verification. Submit a project or
          internship and complete verification first.
        </p>
        <button
          type="button"
          onClick={onGoToLedger}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          Go to Credential Ledger
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* AI Studio Header & Mode Switcher */}
      <div className="bg-[#0b1120] text-white rounded-2xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
            <Cpu className="w-4 h-4" />
            <span>
              Grounded AI Intelligence · {verifiedCredentials.length} Verified Credential
              {verifiedCredentials.length === 1 ? '' : 's'} Active
            </span>
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight headline-balance">
            AI Career Copilot Studio
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Analyze real job descriptions against your sealed credentials, practice architecture-level
            mock interviews, and draft verified outreach citing your exact Verification Seals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-white/10 rounded-xl shrink-0">
          {[
            { id: 'job-match' as const, label: 'Job Fit Analyzer', Icon: Target },
            { id: 'interview' as const, label: 'Mock Interview', Icon: MessageSquare },
            { id: 'outreach' as const, label: 'Verified Outreach', Icon: FileText },
          ].map((tab) => {
            const Icon = tab.Icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  mode === tab.id
                    ? 'bg-white text-[#0b1120]'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Mode 1: Job Fit & Skill-Gap Analyzer */}
      {mode === 'job-match' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleRunJobMatch}
            className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-[#0b1120]">
                Target Role & Job Description
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Compare job requirements strictly against your verified ledger.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Role Title *
              </label>
              <input
                type="text"
                required
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Full Stack AI Engineer"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Paste Job Description *
              </label>
              <textarea
                rows={8}
                required
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste required skills, responsibilities, and qualifications from a job posting..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={matching}
              className="w-full px-4 py-2.5 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {matching ? 'Analyzing Verified Fit...' : 'Analyze Fit Against Verified Ledger'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-6">
            {!matchResult ? (
              <div className="bg-white border border-slate-200/90 rounded-xl p-10 text-center space-y-2">
                <Target className="w-6 h-6 text-slate-400 mx-auto" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Ready for Grounded Skill-Gap Analysis
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Paste any job posting on the left to inspect which requirements are already
                  backed by your verified seals and what project to build next.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-slate-200/90 rounded-xl p-6 md:p-8 space-y-6">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#0b1120] mb-2">
                    Verified Executive Pitch
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl p-4">
                    {matchResult.tailoredPitch}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-200/80">
                  <div>
                    <h4 className="text-xs font-semibold text-emerald-800 mb-2">
                      Proven by Verified Credentials ({matchResult.matchedSkills?.length || 0})
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {(matchResult.matchedSkills || []).map((skill, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                          <span>{skill}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-amber-800 mb-2">
                      Gaps Requiring Verified Proof ({matchResult.missingSkills?.length || 0})
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {(matchResult.missingSkills || []).map((gap, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono text-amber-700 shrink-0">—</span>
                          <span>{gap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {matchResult.actionableProjects?.length > 0 && (
                  <div className="pt-4 border-t border-slate-200/80 space-y-3">
                    <h4 className="text-xs font-semibold text-slate-900">
                      Recommended Projects to Build & Verify
                    </h4>
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                      {matchResult.actionableProjects.map((proj, idx) => (
                        <div
                          key={idx}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="text-xs font-semibold text-slate-900">
                              {proj.title}
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {proj.rationale}
                            </p>
                            {proj.suggestedStack?.length > 0 && (
                              <div className="text-[11px] font-mono text-slate-500">
                                {proj.suggestedStack.join(' · ')}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onStartSuggestedProject({
                                title: proj.title,
                                summary: proj.rationale,
                                techStack: proj.suggestedStack || [],
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Start Draft
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 2: Interactive Technical Mock Interview */}
      {mode === 'interview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0b1120]">
                Select Verified Credential
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Practice answering technical deep-dives tailored to your real work.
              </p>
            </div>

            <div className="space-y-2">
              {verifiedCredentials.map((cred) => (
                <button
                  key={cred.id}
                  type="button"
                  onClick={() => setSelectedCredId(cred.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    activeInterviewCred?.id === cred.id
                      ? 'border-[#0b1120] bg-slate-50'
                      : 'border-slate-200 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">{cred.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {cred.organization} · {cred.verificationSeal}
                  </div>
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={interviewing || !activeInterviewCred}
              onClick={handleStartInterview}
              className="w-full px-4 py-2.5 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {interviewing && interviewTurns.length === 0
                ? 'Preparing Question...'
                : interviewTurns.length > 0
                ? 'Restart Interview Session'
                : 'Start Technical Interview'}
            </button>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200/90 rounded-xl p-6 md:p-8 space-y-6">
            {interviewTurns.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <MessageSquare className="w-6 h-6 text-slate-400 mx-auto" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Interactive Technical Interview Simulator
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Select a verified project or internship and click Start Technical Interview to
                  receive architecture and implementation questions with rubric feedback.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {interviewTurns.map((turn, idx) => (
                  <div key={idx} className="space-y-3 pb-5 border-b border-slate-100 last:border-none">
                    <div className="text-xs font-mono text-slate-500">
                      Question {idx + 1} · {activeInterviewCred?.title}
                    </div>
                    <p className="text-sm font-medium text-[#0b1120] leading-relaxed">
                      {turn.question}
                    </p>

                    {turn.candidateAnswer && (
                      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed">
                        <div className="font-semibold text-slate-900 mb-1">Your Response</div>
                        {turn.candidateAnswer}
                      </div>
                    )}

                    {(turn.strengths || turn.coachingFeedback) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        {turn.strengths && (
                          <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-emerald-950">
                            <div className="font-semibold mb-1">What Worked Well</div>
                            {turn.strengths}
                          </div>
                        )}
                        {turn.coachingFeedback && (
                          <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl text-amber-950">
                            <div className="font-semibold mb-1">Technical Depth Coaching</div>
                            {turn.coachingFeedback}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                <form onSubmit={handleSubmitAnswer} className="space-y-3 pt-2">
                  <textarea
                    rows={3}
                    value={answerDraft}
                    onChange={(e) => setAnswerDraft(e.target.value)}
                    placeholder="Type your technical explanation, trade-offs, and architecture decisions..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-slate-900"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={interviewing || !answerDraft.trim()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {interviewing ? 'Evaluating Response...' : 'Submit Answer & Continue'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 3: Verified Outreach & Cover Letter */}
      {mode === 'outreach' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleGenerateOutreach}
            className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-[#0b1120]">
                Seal-Cited Outreach Generator
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Draft cover letters or recruiter messages citing your real Verification Seal IDs.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Company *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Stripe, Razorpay, Vercel"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Role *
              </label>
              <input
                type="text"
                required
                value={outreachRole}
                onChange={(e) => setOutreachRole(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Format
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setOutreachTone('concise_outreach')}
                  className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    outreachTone === 'concise_outreach'
                      ? 'bg-white text-[#0b1120] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Recruiter Note
                </button>
                <button
                  type="button"
                  onClick={() => setOutreachTone('formal_cover_letter')}
                  className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    outreachTone === 'formal_cover_letter'
                      ? 'bg-white text-[#0b1120] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Cover Letter
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={generatingOutreach}
              className="w-full px-4 py-2.5 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {generatingOutreach ? 'Drafting Verified Copy...' : 'Generate Verified Outreach'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-6 md:p-8">
            {!outreachResult ? (
              <div className="py-12 text-center space-y-2">
                <ShieldCheck className="w-6 h-6 text-slate-400 mx-auto" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Zero-Exaggeration Outreach Drafts
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Every generated message cites only your manually verified projects and internships
                  along with their Verification Seal numbers.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
                  <div className="text-xs font-semibold text-slate-900">
                    Subject: {outreachResult.subjectLine}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyOutreach}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    {copiedOutreach ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Draft
                      </>
                    )}
                  </button>
                </div>
                <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {outreachResult.body}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
