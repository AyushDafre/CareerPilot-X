import { CredentialRecord } from '../types/career';

const CONSUMER_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'mail.com',
]);

/**
 * Strictly permits https:// URLs only, blocking javascript:, data:, vbscript:, and insecure links.
 */
export function safeExternalHref(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isConsumerEmailDomain(email?: string | null): boolean {
  if (!email) return false;
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2) return false;
  return CONSUMER_EMAIL_DOMAINS.has(parts[1]);
}

export function isChronologyInvalid(startDate: string, endDate: string): boolean {
  if (!startDate || !endDate) return false;
  if (endDate.trim().toLowerCase() === 'present') return false;
  const startMatch = startDate.trim().match(/^(\d{4})-(\d{2})$/);
  const endMatch = endDate.trim().match(/^(\d{4})-(\d{2})$/);
  if (!startMatch || !endMatch) return false;
  return endDate.trim() < startDate.trim();
}

export interface FraudRiskSignal {
  severity: 'high' | 'medium';
  title: string;
  detail: string;
}

export function detectFraudSignals(
  item: CredentialRecord,
  allCredentials: CredentialRecord[]
): FraudRiskSignal[] {
  const signals: FraudRiskSignal[] = [];

  // 1. Duplicate cryptographic document fingerprint check across credentials
  if (item.documentSha256 && item.documentSha256.length === 64) {
    const duplicates = allCredentials.filter(
      (other) => other.id !== item.id && other.documentSha256 === item.documentSha256
    );
    if (duplicates.length > 0) {
      signals.push({
        severity: 'high',
        title: 'Duplicate Document Fingerprint',
        detail: `This exact SHA-256 file hash also appears on "${duplicates[0].title}" (${duplicates[0].ownerName}). Verify document authenticity carefully.`,
      });
    }
  }

  // 2. Consumer email domain used for corporate internship/experience reference
  if (
    (item.category === 'internship' || item.category === 'experience') &&
    item.verifierContactEmail &&
    isConsumerEmailDomain(item.verifierContactEmail)
  ) {
    signals.push({
      severity: 'medium',
      title: 'Personal Reference Email Domain',
      detail: `Reference email (${item.verifierContactEmail}) uses a free consumer webmail domain instead of an official corporate domain.`,
    });
  }

  // 3. Date chronology mismatch
  if (isChronologyInvalid(item.startDate, item.endDate)) {
    signals.push({
      severity: 'high',
      title: 'Date Chronology Anomaly',
      detail: `End date (${item.endDate}) precedes start date (${item.startDate}).`,
    });
  }

  // 4. Missing verifiable proof URL AND missing document fingerprint
  if (!safeExternalHref(item.evidenceUrl) && !item.documentSha256) {
    signals.push({
      severity: 'high',
      title: 'Insufficient Verifiable Proof',
      detail: 'Submission has neither a valid HTTPS evidence URL nor a SHA-256 document hash.',
    });
  }

  return signals;
}
