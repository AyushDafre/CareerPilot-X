import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Cpu,
  FileText,
  Layers,
  LayoutGrid,
  Menu,
  Plus,
  ShieldCheck,
  UserCog,
  X,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { AICareerCopilot } from './components/AICareerCopilot';
import { AccountSecurityPanel, AuthGateWindow } from './components/AuthWindow';
import { CredentialFormModal } from './components/CredentialFormModal';
import { CredentialLedger } from './components/CredentialLedger';
import { OverviewArchitecture } from './components/OverviewArchitecture';
import { VerificationDesk } from './components/VerificationDesk';
import { VerifiedResumeView } from './components/VerifiedResumeView';
import {
  checkIsVerifierAdmin,
  ensureUserAccountDoc,
  subscribeCredentials,
  subscribeUserAccount,
} from './lib/credentialService';
import { auth } from './lib/firebase';
import { CredentialRecord, PrivateUserAccount } from './types/career';

type WorkspaceTab = 'overview' | 'ai-studio' | 'ledger' | 'verification' | 'resume' | 'account';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; Icon: typeof LayoutGrid }> = [
  { id: 'overview', label: 'Overview', Icon: LayoutGrid },
  { id: 'ai-studio', label: 'AI Career Studio', Icon: Cpu },
  { id: 'ledger', label: 'Credential Ledger', Icon: Layers },
  { id: 'verification', label: 'Verification Desk', Icon: ShieldCheck },
  { id: 'resume', label: 'Verified Resume', Icon: FileText },
  { id: 'account', label: 'Account & Auth', Icon: UserCog },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [account, setAccount] = useState<PrivateUserAccount | null>(null);
  const [credentials, setCredentials] = useState<CredentialRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CredentialRecord | null>(null);
  const [suggestedPreset, setSuggestedPreset] = useState<{
    title: string;
    summary: string;
    techStack: string[];
  } | null>(null);
  const [auditInspectId, setAuditInspectId] = useState<string | null>(null);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        if (firebaseUser.emailVerified) {
          await ensureUserAccountDoc(firebaseUser, true);
          const adminStatus = await checkIsVerifierAdmin(firebaseUser);
          setIsAdmin(adminStatus);
        } else {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
        setAccount(null);
        setCredentials([]);
      }
      setAuthReady(true);
    });

    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    const unsubAccount = subscribeUserAccount(user.uid, setAccount);
    const unsubCreds = subscribeCredentials(user, isAdmin, (items) => {
      setCredentials(items);
      setLoadingData(false);
    });

    return () => {
      unsubAccount();
      unsubCreds();
    };
  }, [authReady, user, isAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 space-y-3 animate-pulse">
          <div className="h-5 w-36 bg-slate-200 rounded" />
          <div className="h-4 w-64 bg-slate-100 rounded" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        <AuthGateWindow />
      </MotionConfig>
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
          <h1 className="font-display text-lg font-semibold text-slate-900">
            Verified Email Required
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your signed-in account ({user.email || 'no email'}) does not have a verified primary
            email address. To protect against impersonation, verify your primary email on your
            provider or sign in with a verified Google account.
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Return to Sign In
          </button>
        </div>
      </div>
    );
  }

  const myCredentials = credentials.filter((c) => c.ownerId === user.uid);
  const activeTabLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Overview';

  const openAddModal = () => {
    setEditingItem(null);
    setSuggestedPreset(null);
    setModalOpen(true);
  };

  const openEditModal = (item: CredentialRecord) => {
    setEditingItem(item);
    setSuggestedPreset(null);
    setModalOpen(true);
  };

  const openPresetModal = (preset: { title: string; summary: string; techStack: string[] }) => {
    setEditingItem(null);
    setSuggestedPreset(preset);
    setModalOpen(true);
  };

  const openAuditTrail = (item: CredentialRecord) => {
    setAuditInspectId(item.id);
    setActiveTab('verification');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#f4f5f7] text-[#0b1120] flex">
        {/* Executive Obsidian Desktop Sidebar */}
        <aside className="print:hidden hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0b1120] text-slate-300 border-r border-slate-800">
          <div className="h-16 px-6 flex items-center border-b border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              CareerPilot X
            </button>
          </div>

          <nav className="flex-1 px-3.5 py-6 space-y-1" aria-label="Workspace Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.Icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white/12 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-white/6'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className="w-full text-left p-2.5 rounded-lg hover:bg-white/6 transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-white truncate">
                {account?.displayName || user.displayName || 'Candidate'}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {isAdmin ? 'Candidate & Verification Officer' : 'Candidate Account'}
              </div>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="print:hidden fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/50"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="relative w-64 max-w-xs bg-[#0b1120] text-slate-300 h-full border-r border-slate-800 flex flex-col">
              <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
                <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
                  CareerPilot X
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.Icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-white/12 text-white'
                          : 'text-slate-400 hover:text-white hover:bg-white/6'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Main Workspace Container */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          <header className="print:hidden h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 md:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                <span className="font-medium text-slate-900 whitespace-nowrap">
                  CareerPilot X
                </span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeTabLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0b1120] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Credential
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto">
            {activeTab === 'overview' && (
              <OverviewArchitecture
                credentials={myCredentials}
                isAdmin={isAdmin}
                onAddCredential={openAddModal}
                onOpenLedger={() => setActiveTab('ledger')}
                onOpenAIStudio={() => setActiveTab('ai-studio')}
                onOpenVerificationDesk={() => setActiveTab('verification')}
                onOpenResume={() => setActiveTab('resume')}
              />
            )}

            {activeTab === 'ai-studio' && (
              <AICareerCopilot
                candidateName={account?.displayName || user.displayName || 'Candidate'}
                credentials={myCredentials}
                onStartSuggestedProject={openPresetModal}
                onGoToLedger={() => setActiveTab('ledger')}
              />
            )}

            {activeTab === 'ledger' && (
              <CredentialLedger
                credentials={myCredentials}
                loading={loadingData}
                onAddNew={openAddModal}
                onEdit={openEditModal}
                onInspectAudit={openAuditTrail}
              />
            )}

            {activeTab === 'verification' && (
              <VerificationDesk
                user={user}
                isAdmin={isAdmin}
                credentials={isAdmin ? credentials : myCredentials}
                initialSelectedId={auditInspectId}
              />
            )}

            {activeTab === 'resume' && (
              <VerifiedResumeView
                account={account}
                fallbackName={user.displayName || 'Verified Candidate'}
                fallbackEmail={user.email || ''}
                credentials={myCredentials}
                onGoToLedger={() => setActiveTab('ledger')}
              />
            )}

            {activeTab === 'account' && (
              <AccountSecurityPanel user={user} account={account} isAdmin={isAdmin} />
            )}
          </main>
        </div>

        {modalOpen && (
          <CredentialFormModal
            user={user}
            ownerName={account?.displayName || user.displayName || 'Candidate'}
            editingItem={editingItem}
            initialPreset={suggestedPreset}
            existingCredentials={myCredentials}
            onClose={() => {
              setModalOpen(false);
              setEditingItem(null);
              setSuggestedPreset(null);
            }}
          />
        )}
      </div>
    </MotionConfig>
  );
}
