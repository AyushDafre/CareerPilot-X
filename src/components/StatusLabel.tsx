import {
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { VerificationStatus } from '../types/career';

interface StatusMeta {
  label: string;
  textColor: string;
  Icon: typeof CheckCircle2;
}

const STATUS_MAP: Record<VerificationStatus, StatusMeta> = {
  draft: {
    label: 'Draft (Hidden from Resume)',
    textColor: 'text-slate-600',
    Icon: FileEdit,
  },
  pending_review: {
    label: 'Pending Manual Audit',
    textColor: 'text-amber-700',
    Icon: Clock,
  },
  under_review: {
    label: 'Under Officer Review',
    textColor: 'text-sky-700',
    Icon: Eye,
  },
  verified: {
    label: 'Verified Credential',
    textColor: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  changes_requested: {
    label: 'Changes Requested',
    textColor: 'text-amber-700',
    Icon: RotateCcw,
  },
  rejected: {
    label: 'Rejected (Blocked)',
    textColor: 'text-red-700',
    Icon: XCircle,
  },
};

export function StatusLabel({ status }: { status: VerificationStatus }) {
  const meta = STATUS_MAP[status];
  const Icon = meta.Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textColor}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
