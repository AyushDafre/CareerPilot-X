import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateSafeId, generateVerificationSeal } from './crypto';
import { safeExternalHref } from './security';
import {
  BLUEPRINT_LIMITS,
  CredentialCategory,
  CredentialRecord,
  CURRENT_TERMS_VERSION,
  EvidenceType,
  PrivateUserAccount,
  VerificationAuditLog,
  VerificationChecklist,
  VerificationStatus,
} from '../types/career';

export interface CredentialFormInput {
  category: CredentialCategory;
  title: string;
  organization: string;
  roleOrSubtitle: string;
  startDate: string;
  endDate: string;
  summary: string;
  highlights: string[];
  techStack: string[];
  evidenceType: EvidenceType;
  evidenceUrl: string;
  verifierContactName: string;
  verifierContactEmail: string;
  documentName: string;
  documentSha256: string;
  documentSizeBytes: number;
  githubCheckSummary: string;
}

function sanitizeCredentialInput(input: CredentialFormInput) {
  const cleanHighlights = input.highlights
    .map((h) => h.trim().slice(0, BLUEPRINT_LIMITS.MAX_HIGHLIGHT_LEN))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.MAX_HIGHLIGHTS);

  const cleanTech = input.techStack
    .map((t) => t.trim().slice(0, BLUEPRINT_LIMITS.MAX_TECH_LEN))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.MAX_TECH_STACK);

  const sanitizedUrl = safeExternalHref(input.evidenceUrl) || '';

  return {
    category: input.category,
    title: input.title.trim().slice(0, BLUEPRINT_LIMITS.MAX_TITLE),
    organization: input.organization.trim().slice(0, BLUEPRINT_LIMITS.MAX_ORG),
    roleOrSubtitle: input.roleOrSubtitle.trim().slice(0, BLUEPRINT_LIMITS.MAX_ROLE_SUBTITLE),
    startDate: input.startDate.trim().slice(0, BLUEPRINT_LIMITS.MAX_DATE),
    endDate: input.endDate.trim().slice(0, BLUEPRINT_LIMITS.MAX_DATE),
    summary: input.summary.trim().slice(0, BLUEPRINT_LIMITS.MAX_SUMMARY),
    highlights: cleanHighlights,
    techStack: cleanTech,
    evidenceType: input.evidenceType,
    evidenceUrl: sanitizedUrl.slice(0, BLUEPRINT_LIMITS.MAX_URL),
    verifierContactName: input.verifierContactName.trim().slice(0, BLUEPRINT_LIMITS.MAX_DISPLAY_NAME),
    verifierContactEmail: input.verifierContactEmail.trim().slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
    documentName: input.documentName.trim().slice(0, BLUEPRINT_LIMITS.MAX_DOC_NAME),
    documentSha256: input.documentSha256.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.MAX_SHA256),
    documentSizeBytes: Math.max(
      0,
      Math.min(BLUEPRINT_LIMITS.MAX_DOC_BYTES, Number(input.documentSizeBytes) || 0)
    ),
    githubCheckSummary: input.githubCheckSummary
      .trim()
      .slice(0, BLUEPRINT_LIMITS.MAX_GITHUB_SUMMARY),
  };
}

export async function ensureUserAccountDoc(user: User, termsAcceptedNow = false): Promise<void> {
  if (!user.emailVerified) {
    return;
  }

  const path = `users/${user.uid}/private/account`;
  const ref = doc(db, 'users', user.uid, 'private', 'account');
  const providerId = (user.providerData?.[0]?.providerId || 'google.com').slice(0, 40);
  const safePhoto = safeExternalHref(user.photoURL) || '';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        email: (user.email || 'unknown@example.com').slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
        displayName: (user.displayName || user.email?.split('@')[0] || 'Candidate').slice(
          0,
          BLUEPRINT_LIMITS.MAX_DISPLAY_NAME
        ),
        photoUrl: safePhoto.slice(0, BLUEPRINT_LIMITS.MAX_URL),
        authProvider: providerId,
        termsAccepted: true,
        termsVersion: CURRENT_TERMS_VERSION,
        termsAcceptedAt: serverTimestamp(),
        headline: 'Full Stack Software Engineer',
        location: '',
        githubHandle: '',
        linkedinUrl: '',
        phone: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (termsAcceptedNow && !snap.data()?.termsAccepted) {
      await updateDoc(ref, {
        termsAccepted: true,
        termsVersion: CURRENT_TERMS_VERSION,
        termsAcceptedAt: serverTimestamp(),
        authProvider: providerId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserAccountProfile(
  uid: string,
  updates: {
    displayName: string;
    headline: string;
    location: string;
    githubHandle: string;
    linkedinUrl: string;
    phone: string;
  }
): Promise<void> {
  const path = `users/${uid}/private/account`;
  const ref = doc(db, 'users', uid, 'private', 'account');
  const safeLinkedin = safeExternalHref(updates.linkedinUrl) || '';

  try {
    await updateDoc(ref, {
      displayName:
        updates.displayName.trim().slice(0, BLUEPRINT_LIMITS.MAX_DISPLAY_NAME) || 'Candidate',
      headline: updates.headline.trim().slice(0, BLUEPRINT_LIMITS.MAX_HEADLINE),
      location: updates.location.trim().slice(0, BLUEPRINT_LIMITS.MAX_LOCATION),
      githubHandle: updates.githubHandle.trim().slice(0, BLUEPRINT_LIMITS.MAX_GITHUB_HANDLE),
      linkedinUrl: safeLinkedin.slice(0, BLUEPRINT_LIMITS.MAX_LINKEDIN_URL),
      phone: updates.phone.trim().slice(0, BLUEPRINT_LIMITS.MAX_PHONE),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserAccount(
  uid: string,
  onData: (account: PrivateUserAccount | null) => void
) {
  const path = `users/${uid}/private/account`;
  const ref = doc(db, 'users', uid, 'private', 'account');
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as PrivateUserAccount) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function checkIsVerifierAdmin(user: User): Promise<boolean> {
  if (user.emailVerified && user.email === 'arnavdafre08@gmail.com') {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function subscribeCredentials(
  user: User,
  isAdmin: boolean,
  onData: (items: CredentialRecord[]) => void
) {
  const path = 'credentials';
  const baseRef = collection(db, 'credentials');
  const q = isAdmin
    ? query(baseRef, orderBy('updatedAt', 'desc'))
    : query(baseRef, where('ownerId', '==', user.uid), orderBy('updatedAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const records = snapshot.docs.map((d) => d.data() as CredentialRecord);
      onData(records);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAuditLogs(
  credentialId: string,
  onData: (logs: VerificationAuditLog[]) => void
) {
  const path = `credentials/${credentialId}/auditLogs`;
  const q = query(
    collection(db, 'credentials', credentialId, 'auditLogs'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as VerificationAuditLog));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCredentialRecord(
  user: User,
  ownerName: string,
  input: CredentialFormInput,
  submitImmediately: boolean
): Promise<string> {
  const credentialId = generateSafeId('cred');
  const logId = generateSafeId('log');
  const clean = sanitizeCredentialInput(input);
  const targetStatus: VerificationStatus = submitImmediately ? 'pending_review' : 'draft';

  const credRef = doc(db, 'credentials', credentialId);
  const logRef = doc(db, 'credentials', credentialId, 'auditLogs', logId);

  const batch = writeBatch(db);
  batch.set(credRef, {
    id: credentialId,
    ownerId: user.uid,
    ownerName: (ownerName || user.displayName || 'Candidate').slice(
      0,
      BLUEPRINT_LIMITS.MAX_DISPLAY_NAME
    ),
    ownerEmail: (user.email || '').slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
    ...clean,
    verificationStatus: targetStatus,
    checklist: {
      identityMatched: false,
      artifactConfirmed: false,
      timelineConsistent: false,
      originalityChecked: false,
    },
    reviewerId: '',
    reviewerEmail: '',
    reviewerNotes: '',
    verificationSeal: '',
    submittedAt: submitImmediately ? serverTimestamp() : null,
    reviewedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(logRef, {
    id: logId,
    credentialId,
    credentialOwnerId: user.uid,
    actorId: user.uid,
    actorEmail: (user.email || '').slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
    actorRole: 'candidate',
    action: submitImmediately ? 'submitted' : 'created',
    fromStatus: 'none',
    toStatus: targetStatus,
    notes: submitImmediately
      ? 'Candidate submitted credential and cryptographic evidence for manual audit.'
      : 'Candidate created unverified draft credential.',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return credentialId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `credentials/${credentialId}`);
  }
}

export async function updateCandidateCredential(
  user: User,
  existing: CredentialRecord,
  input: CredentialFormInput,
  submitImmediately: boolean
): Promise<void> {
  const clean = sanitizeCredentialInput(input);
  const targetStatus: VerificationStatus = submitImmediately ? 'pending_review' : 'draft';
  const logId = generateSafeId('log');

  const credRef = doc(db, 'credentials', existing.id);
  const logRef = doc(db, 'credentials', existing.id, 'auditLogs', logId);

  const batch = writeBatch(db);
  batch.update(credRef, {
    ...clean,
    verificationStatus: targetStatus,
    checklist: {
      identityMatched: false,
      artifactConfirmed: false,
      timelineConsistent: false,
      originalityChecked: false,
    },
    submittedAt: submitImmediately ? serverTimestamp() : existing.submittedAt || null,
    updatedAt: serverTimestamp(),
  });

  batch.set(logRef, {
    id: logId,
    credentialId: existing.id,
    credentialOwnerId: existing.ownerId,
    actorId: user.uid,
    actorEmail: (user.email || '').slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
    actorRole: 'candidate',
    action: submitImmediately ? 'submitted' : 'updated_draft',
    fromStatus: existing.verificationStatus,
    toStatus: targetStatus,
    notes: submitImmediately
      ? 'Candidate submitted updated evidence for manual verification.'
      : 'Candidate updated unverified draft.',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `credentials/${existing.id}`);
  }
}

export async function deleteCandidateCredential(credentialId: string): Promise<void> {
  const path = `credentials/${credentialId}`;
  try {
    await deleteDoc(doc(db, 'credentials', credentialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function performVerifierAction(
  verifier: User,
  credential: CredentialRecord,
  action: 'claim' | 'verify' | 'request_changes' | 'reject',
  checklist: VerificationChecklist,
  notes: string,
  githubCheckSummary?: string
): Promise<void> {
  const logId = generateSafeId('log');
  const credRef = doc(db, 'credentials', credential.id);
  const logRef = doc(db, 'credentials', credential.id, 'auditLogs', logId);

  const trimmedNotes = notes.trim().slice(0, BLUEPRINT_LIMITS.MAX_REVIEWER_NOTES);
  let nextStatus: VerificationStatus = credential.verificationStatus;
  let auditAction: VerificationAuditLog['action'] = 'claimed_review';
  let verificationSeal = '';
  let includeReviewedAt = false;

  if (action === 'claim') {
    nextStatus = 'under_review';
    auditAction = 'claimed_review';
  } else if (action === 'verify') {
    nextStatus = 'verified';
    auditAction = 'verified';
    verificationSeal = generateVerificationSeal(credential.id);
    includeReviewedAt = true;
  } else if (action === 'request_changes') {
    nextStatus = 'changes_requested';
    auditAction = 'changes_requested';
    includeReviewedAt = true;
  } else if (action === 'reject') {
    nextStatus = 'rejected';
    auditAction = 'rejected';
    includeReviewedAt = true;
  }

  const updatePayload: Record<string, unknown> = {
    verificationStatus: nextStatus,
    checklist,
    reviewerId: verifier.uid,
    reviewerEmail: (verifier.email || '').slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
    reviewerNotes: trimmedNotes,
    verificationSeal,
    updatedAt: serverTimestamp(),
  };

  if (includeReviewedAt) {
    updatePayload.reviewedAt = serverTimestamp();
  }

  if (typeof githubCheckSummary === 'string' && githubCheckSummary.trim()) {
    updatePayload.githubCheckSummary = githubCheckSummary
      .trim()
      .slice(0, BLUEPRINT_LIMITS.MAX_GITHUB_SUMMARY);
  }

  const batch = writeBatch(db);
  batch.update(credRef, updatePayload);
  batch.set(logRef, {
    id: logId,
    credentialId: credential.id,
    credentialOwnerId: credential.ownerId,
    actorId: verifier.uid,
    actorEmail: (verifier.email || '').slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
    actorRole: 'verifier',
    action: auditAction,
    fromStatus: credential.verificationStatus,
    toStatus: nextStatus,
    notes:
      trimmedNotes ||
      (action === 'verify'
        ? `Manual verification completed. Issued seal ${verificationSeal}.`
        : 'Reviewer claimed credential for manual inspection.'),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `credentials/${credential.id}`);
  }
}
