/**
 * Payload-First Security TDD Test Specification for CareerPilot X Firestore Rules.
 * Covers the Dirty Dozen adversarial payloads against firestore.rules.
 */
export interface AdversarialTestCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'delete' | 'list';
  actorUid: string;
  actorEmailVerified: boolean;
  actorIsAdmin: boolean;
  payload: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 'DD-01',
    name: 'Self-Verification Bypass on Create',
    collectionPath: 'credentials/cred_fake_01',
    operation: 'create',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {
      id: 'cred_fake_01',
      ownerId: 'candidate_1',
      verificationStatus: 'verified',
      verificationSeal: 'CPX-FORGED-9999',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'Self-Verification Escalation on Update',
    collectionPath: 'credentials/cred_pending_01',
    operation: 'update',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {
      verificationStatus: 'verified',
      checklist: {
        identityMatched: true,
        artifactConfirmed: true,
        timelineConsistent: true,
        originalityChecked: true,
      },
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Post-Approval Bait-and-Switch Edit',
    collectionPath: 'credentials/cred_verified_01',
    operation: 'update',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {
      title: 'Principal Staff Engineer (Bait-and-Switch)',
      organization: 'Fabricated Corp',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Ghost Field / Shadow Update',
    collectionPath: 'credentials/cred_draft_01',
    operation: 'update',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {
      isTrusted: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Identity Spoofing on Create',
    collectionPath: 'credentials/cred_spoof_01',
    operation: 'create',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {
      id: 'cred_spoof_01',
      ownerId: 'candidate_victim',
      verificationStatus: 'draft',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Admin Privilege Escalation',
    collectionPath: 'admins/candidate_1',
    operation: 'create',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {
      uid: 'candidate_1',
      email: 'attacker@example.com',
      role: 'lead_verifier',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'Unverified Email Admin Spoof',
    collectionPath: 'credentials/cred_unverified_01',
    operation: 'update',
    actorUid: 'attacker_uid',
    actorEmailVerified: false,
    actorIsAdmin: false,
    payload: {
      verificationStatus: 'verified',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'ID Poisoning with 200-char Path Variable',
    collectionPath: `credentials/${'a'.repeat(200)}`,
    operation: 'create',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: { id: 'a'.repeat(200) },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Backdated Timestamp Forgery',
    collectionPath: 'credentials/cred_time_01',
    operation: 'create',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'Immutable Audit Log Tampering',
    collectionPath: 'credentials/cred_01/auditLogs/log_01',
    operation: 'delete',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {},
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Array Exhaustion Attack (50 highlights)',
    collectionPath: 'credentials/cred_array_01',
    operation: 'create',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {
      highlights: Array.from({ length: 50 }, (_, i) => `Bullet ${i}`),
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Unfiltered Blanket List Scraping',
    collectionPath: 'credentials',
    operation: 'list',
    actorUid: 'candidate_1',
    actorEmailVerified: true,
    actorIsAdmin: false,
    payload: {},
    expectedOutcome: 'PERMISSION_DENIED',
  },
];
