import { useState } from 'react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Lock,
  LogOut,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { auth, githubProvider, googleProvider } from '../lib/firebase';
import { updateUserAccountProfile } from '../lib/credentialService';
import { safeExternalHref } from '../lib/security';
import {
  BLUEPRINT_LIMITS,
  CURRENT_TERMS_VERSION,
  PrivateUserAccount,
} from '../types/career';

interface AuthGateProps {
  onAuthenticated?: () => void;
}

export function AuthGateWindow({ onAuthenticated }: AuthGateProps) {
  const [signingInProvider, setSigningInProvider] = useState<'google' | 'github' | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [sealFailed, setSealFailed] = useState(false);

  const handleSocialSignIn = async (providerType: 'google' | 'github') => {
    if (!acceptedTerms) {
      setAuthError(
        'Please select the Terms of Service & Anti-Fraud Policy checkbox to proceed with sign-in or account creation.'
      );
      return;
    }

    setSigningInProvider(providerType);
    setAuthError(null);
    try {
      const provider = providerType === 'google' ? googleProvider : githubProvider;
      await signInWithPopup(auth, provider);
      onAuthenticated?.();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'GitHub sign-in is not yet enabled in your Firebase Console. Open Firebase Console → Authentication → Sign-in method → GitHub to enable it, or continue with Google.'
        );
      } else if (code === 'auth/account-exists-with-different-credential') {
        setAuthError(
          'An account with this email already exists under another sign-in provider. Sign in using your original provider (Google or GitHub).'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completion.');
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Authentication could not be completed. Please allow popups and try again.'
        );
      }
    } finally {
      setSigningInProvider(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f5f7] flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-6xl bg-white border border-slate-200/90 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-sm">
        {/* Left Pane: Executive Authentication Window */}
        <div className="lg:col-span-6 p-8 md:p-12 lg:p-14 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200/80">
              <span className="font-display text-xl font-bold tracking-tight text-[#0b1120] whitespace-nowrap">
                CareerPilot X
              </span>
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                Verified Career Operating System
              </span>
            </div>

            <div className="pt-8">
              <p className="text-xs font-medium text-slate-500 mb-2.5">
                Workspace Sign-In & Verification Portal
              </p>
              <h1 className="font-display text-3xl md:text-[34px] font-semibold tracking-tight text-[#0b1120] leading-[1.15] headline-balance">
                Build a career ledger backed by verified proof.
              </h1>
              <p className="mt-3.5 text-sm text-slate-600 leading-relaxed max-w-md">
                Submit projects, internships, and certifications with cryptographic document
                fingerprints. Only officer-audited entries appear on your published resume.
              </p>
            </div>

            {/* Mandatory Terms of Service Acknowledgment */}
            <div
              className={`mt-7 p-4 rounded-xl border transition-colors ${
                acceptedTerms
                  ? 'bg-slate-50/80 border-slate-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => {
                    setAcceptedTerms(e.target.checked);
                    if (e.target.checked) setAuthError(null);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0b1120] focus:ring-[#0b1120] shrink-0 cursor-pointer"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  I agree to the{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowTermsModal(true);
                    }}
                    className="font-semibold text-[#0b1120] underline underline-offset-2 hover:text-slate-700 cursor-pointer"
                  >
                    Terms of Service & Anti-Fraud Policy
                  </button>{' '}
                  ({CURRENT_TERMS_VERSION}), certifying that all uploaded credentials are authentic
                  and consenting to manual verification review.
                </span>
              </label>
            </div>

            {/* Social Login Provider Buttons */}
            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={() => handleSocialSignIn('google')}
                disabled={signingInProvider !== null}
                aria-disabled={!acceptedTerms}
                className={`w-full flex items-center justify-center gap-3 px-5 py-3.5 text-sm font-medium rounded-xl transition-colors cursor-pointer ${
                  acceptedTerms
                    ? 'bg-[#0b1120] text-white hover:bg-slate-800'
                    : 'bg-slate-200 text-slate-500 hover:bg-slate-200'
                } disabled:opacity-60`}
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                  />
                </svg>
                <span className="whitespace-nowrap">
                  {signingInProvider === 'google'
                    ? 'Authenticating with Google...'
                    : 'Continue with Google'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSocialSignIn('github')}
                disabled={signingInProvider !== null}
                aria-disabled={!acceptedTerms}
                className={`w-full flex items-center justify-center gap-3 px-5 py-3.5 text-sm font-medium rounded-xl border transition-colors cursor-pointer ${
                  acceptedTerms
                    ? 'bg-white text-[#0b1120] border-slate-300 hover:bg-slate-50'
                    : 'bg-slate-100 text-slate-400 border-slate-200'
                } disabled:opacity-60`}
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a10.9 10.9 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.24 2.76.12 3.05.74.8 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.07.78 2.15v3.19c0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"
                  />
                </svg>
                <span className="whitespace-nowrap">
                  {signingInProvider === 'github'
                    ? 'Authenticating with GitHub...'
                    : 'Continue with GitHub'}
                </span>
              </button>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                  <span>{authError}</span>
                </div>
              )}
            </div>

            <div className="mt-9 pt-6 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0b1120] mb-1">
                  <Lock className="w-3.5 h-3.5 text-slate-700" />
                  <span>Zero Self-Verification</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Security rules prevent candidates from approving or editing sealed credentials.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0b1120] mb-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
                  <span>Anti-Fraud Evidence Audit</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Local SHA-256 document hashing, duplicate checks, and live repository probes.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-6 mt-8 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>OAuth 2.0 Verified Session</span>
            <span>Private PII Isolation</span>
          </div>
        </div>

        {/* Right Pane: Architectural Visual & 3-Stage Verification Standard */}
        <div className="lg:col-span-6 relative min-h-[380px] lg:min-h-[660px] bg-[#0b1120] overflow-hidden">
          {!backdropFailed ? (
            <img
              src="/src/assets/images/auth_backdrop_editorial_1795921135405.jpg"
              alt="Minimalist architectural engineering workspace"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-800 to-[#0b1120]" />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-[#0b1120]/95 via-[#0b1120]/50 to-[#0b1120]/20 flex flex-col justify-end p-8 md:p-10 space-y-4">
            <div className="bg-[#0b1120]/80 backdrop-blur-md border border-white/15 rounded-xl p-5 space-y-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-800 border border-white/15 flex items-center justify-center">
                  {!sealFailed ? (
                    <img
                      src="/src/assets/images/verification_seal_emblem_1795921134910.jpg"
                      alt="Verification Seal Emblem"
                      referrerPolicy="no-referrer"
                      onError={() => setSealFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-slate-200" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-300">
                    Four-Point Manual Audit Standard
                  </p>
                  <p className="text-sm font-medium text-white leading-snug mt-0.5">
                    Every resume claim is matched to primary evidence before publication.
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 grid grid-cols-3 gap-3 text-[11px] text-slate-300">
                <div>
                  <div className="font-mono text-white">01. Hash</div>
                  <div className="text-slate-400 mt-0.5">SHA-256 & HTTPS proof</div>
                </div>
                <div>
                  <div className="font-mono text-white">02. Audit</div>
                  <div className="text-slate-400 mt-0.5">Officer 4-point review</div>
                </div>
                <div>
                  <div className="font-mono text-white">03. Seal</div>
                  <div className="text-slate-400 mt-0.5">Locked resume output</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Terms of Service & Anti-Fraud Policy Modal */}
      {showTermsModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tos-modal-title"
        >
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-700" />
                <h2 id="tos-modal-title" className="font-display text-sm font-semibold text-slate-900">
                  CareerPilot X Terms of Service & Anti-Fraud Policy ({CURRENT_TERMS_VERSION})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                aria-label="Close terms dialog"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-600 leading-relaxed max-h-[65vh] overflow-y-auto">
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  1. Authentic Credential Representation
                </h3>
                <p>
                  You certify that every project, internship, employment record, certification,
                  and academic credential you submit represents truthful work you personally
                  performed or earned. Submitting forged offer letters, altered certificates, or
                  misattributed repositories results in permanent rejection.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  2. Mandatory Manual Audit & Immutable Seals
                </h3>
                <p>
                  All entries remain withheld from your resume until an authorized Verification
                  Officer completes the four-point audit rubric. Once verified, credentials are
                  cryptographically sealed and locked against post-approval editing.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  3. Document Privacy & Local SHA-256 Hashing
                </h3>
                <p>
                  Supporting files selected in the Evidence Locker are hashed locally in your
                  browser using SHA-256. Raw private documents are not stored in public listings,
                  and your contact details remain isolated to your private account record.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  4. Automated Fraud Detection Signals
                </h3>
                <p>
                  To protect recruiters and verified candidates, CareerPilot X checks for duplicate
                  document fingerprints across submissions, personal reference email domains, and
                  timeline inconsistencies during verification review.
                </p>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setAuthError(null);
                  setShowTermsModal(false);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Accept & Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface AccountPanelProps {
  user: User;
  account: PrivateUserAccount | null;
  isAdmin: boolean;
}

export function AccountSecurityPanel({ user, account, isAdmin }: AccountPanelProps) {
  const [displayName, setDisplayName] = useState(account?.displayName || user.displayName || '');
  const [headline, setHeadline] = useState(account?.headline || 'Full Stack Software Engineer');
  const [location, setLocation] = useState(account?.location || '');
  const [githubHandle, setGithubHandle] = useState(account?.githubHandle || '');
  const [linkedinUrl, setLinkedinUrl] = useState(account?.linkedinUrl || '');
  const [phone, setPhone] = useState(account?.phone || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setSavedNotice(null);

    if (linkedinUrl.trim() && !safeExternalHref(linkedinUrl)) {
      setValidationError('LinkedIn URL must start with https://');
      return;
    }

    setSaving(true);
    try {
      await updateUserAccountProfile(user.uid, {
        displayName,
        headline,
        location,
        githubHandle,
        linkedinUrl,
        phone,
      });
      setSavedNotice('Account and resume header profile saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const providerLabel =
    user.providerData?.[0]?.providerId === 'github.com' ? 'GitHub OAuth' : 'Google OAuth';

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
            <img
              src={
                avatarFailed || !safeExternalHref(user.photoURL)
                  ? '/src/assets/images/avatar_candidate_default_1795921135617.jpg'
                  : (safeExternalHref(user.photoURL) as string)
              }
              alt={displayName || 'Authenticated User'}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-slate-900 truncate">
              {account?.displayName || user.displayName || 'Authenticated Candidate'}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
              <span className="font-mono">{user.email}</span>
              <span aria-hidden="true">·</span>
              <span>{providerLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {user.emailVerified ? 'Verified Email' : 'Unverified Email'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                <UserCheck className="w-3.5 h-3.5" />
                {isAdmin ? 'Candidate + Verification Officer' : 'Candidate Account'}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {/* Active Fraud & Security Safeguards Matrix */}
      <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-semibold text-slate-900">Terms & Policy Consent</div>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            {account?.termsAccepted
              ? `Version ${account.termsVersion} recorded and verified in database.`
              : 'Pending database synchronization.'}
          </p>
        </div>
        <div className="p-5">
          <div className="text-xs font-semibold text-slate-900">Private PII Isolation</div>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Contact details reside in an owner-only collection with zero public list access.
          </p>
        </div>
        <div className="p-5">
          <div className="text-xs font-semibold text-slate-900">Tamper-Locked Seals</div>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Verified credentials and audit trails cannot be edited or deleted after approval.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200/90 rounded-xl p-6 md:p-8 space-y-6"
      >
        <div className="pb-4 border-b border-slate-200/80">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Resume Identity & Contact Header
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Contact details stored in your private profile and rendered on your verified resume.
          </p>
        </div>

        {validationError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{validationError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Full Legal / Professional Name
            </label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.MAX_DISPLAY_NAME}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Target Engineering Headline
            </label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.MAX_HEADLINE}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Full Stack Developer · AI Systems"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              GitHub Username (for ownership verification)
            </label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.MAX_GITHUB_HANDLE}
              value={githubHandle}
              onChange={(e) => setGithubHandle(e.target.value)}
              placeholder="e.g. octocat"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Location
            </label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.MAX_LOCATION}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Bengaluru, India"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              LinkedIn Profile URL (HTTPS)
            </label>
            <input
              type="url"
              maxLength={BLUEPRINT_LIMITS.MAX_LINKEDIN_URL}
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://linkedin.com/in/username"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Phone (optional)
            </label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.MAX_PHONE}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-2">
          <div className="text-xs text-emerald-700 font-medium">{savedNotice || ''}</div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving Profile...' : 'Save Account Details'}
          </button>
        </div>
      </form>
    </div>
  );
}
