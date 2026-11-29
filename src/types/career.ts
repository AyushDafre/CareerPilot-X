import { Timestamp } from 'firebase/firestore';

export type CredentialCategory =
  | 'project'
  | 'internship'
  | 'certification'
  | 'experience'
  | 'education';

export type EvidenceType =
  | 'github_repo'
  | 'offer_letter'
  | 'certificate_id'
  | 'deployed_url'
  | 'supervisor_attestation'
  | 'transcript';

export type VerificationStatus =
  | 'draft'
  | 'pending_review'
  | 'under_review'
  | 'verified'
  | 'changes_requested'
  | 'rejected';

export interface VerificationChecklist {
  identityMatched: boolean;
  artifactConfirmed: boolean;
  timelineConsistent: boolean;
  originalityChecked: boolean;
}

export interface PrivateUserAccount {
  ownerId: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  authProvider?: string;
  termsAccepted: boolean;
  termsVersion: string;
  termsAcceptedAt?: Timestamp;
  headline: string;
  location?: string;
  githubHandle?: string;
  linkedinUrl?: string;
  phone?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CredentialRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  category: CredentialCategory;
  title: string;
  organization: string;
  roleOrSubtitle?: string;
  startDate: string;
  endDate: string;
  summary: string;
  highlights: string[];
  techStack: string[];
  evidenceType: EvidenceType;
  evidenceUrl?: string;
  verifierContactName?: string;
  verifierContactEmail?: string;
  documentName?: string;
  documentSha256?: string;
  documentSizeBytes?: number;
  githubCheckSummary?: string;
  verificationStatus: VerificationStatus;
  checklist: VerificationChecklist;
  reviewerId?: string;
  reviewerEmail?: string;
  reviewerNotes?: string;
  verificationSeal?: string;
  submittedAt?: Timestamp | null;
  reviewedAt?: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface VerificationAuditLog {
  id: string;
  credentialId: string;
  credentialOwnerId: string;
  actorId: string;
  actorEmail: string;
  actorRole: 'candidate' | 'verifier';
  action:
    | 'created'
    | 'updated_draft'
    | 'submitted'
    | 'claimed_review'
    | 'verified'
    | 'changes_requested'
    | 'rejected';
  fromStatus: string;
  toStatus: string;
  notes?: string;
  createdAt: Timestamp;
}

export interface GitHubInspectionResult {
  fullName: string;
  description: string;
  htmlUrl: string;
  defaultBranch: string;
  stars: number;
  forks: number;
  language: string;
  pushedAt: string;
  ownerLogin: string;
  ownerType: string;
  recentCommits: Array<{
    sha: string;
    author: string;
    date: string;
    message: string;
  }>;
  summary: string;
  checkedAt: string;
}

export const CURRENT_TERMS_VERSION = '2026-11';

export const BLUEPRINT_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  MAX_ID: 128,
  MAX_DISPLAY_NAME: 120,
  MAX_EMAIL: 160,
  MAX_HEADLINE: 160,
  MAX_LOCATION: 100,
  MAX_GITHUB_HANDLE: 64,
  MAX_LINKEDIN_URL: 300,
  MAX_PHONE: 32,
  MAX_TITLE: 140,
  MAX_ORG: 140,
  MAX_ROLE_SUBTITLE: 120,
  MAX_DATE: 20,
  MAX_SUMMARY: 1200,
  MIN_SUMMARY: 10,
  MAX_HIGHLIGHTS: 6,
  MAX_HIGHLIGHT_LEN: 260,
  MAX_TECH_STACK: 12,
  MAX_TECH_LEN: 50,
  MAX_URL: 500,
  MAX_DOC_NAME: 180,
  MAX_SHA256: 64,
  MAX_DOC_BYTES: 52428800,
  MAX_REVIEWER_NOTES: 1000,
  MIN_REJECT_NOTES: 10,
  MAX_GITHUB_SUMMARY: 320,
} as const;

export const BOOTSTRAPPED_VERIFIER_EMAIL = 'arnavdafre08@gmail.com';
