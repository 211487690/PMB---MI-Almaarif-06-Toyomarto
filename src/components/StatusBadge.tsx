import { AlertTriangle, CheckCircle2, Clock, FileEdit, ShieldCheck, XCircle } from 'lucide-react';
import { STATUS_META, type ApplicationStatus } from '../types/spmb';

interface StatusIndicatorProps {
  status: ApplicationStatus;
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  const meta = STATUS_META[status];

  const toneClasses: Record<string, string> = {
    neutral: 'text-slate-700',
    blue: 'text-teal-700',
    amber: 'text-amber-800',
    emerald: 'text-emerald-800',
    crimson: 'text-rose-800',
  };

  const Icon =
    status === 'DRAFT'
      ? FileEdit
      : status === 'DIAJUKAN'
      ? Clock
      : status === 'PERLU_PERBAIKAN'
      ? AlertTriangle
      : status === 'TERVERIFIKASI'
      ? ShieldCheck
      : status === 'DITERIMA'
      ? CheckCircle2
      : status === 'CADANGAN'
      ? Clock
      : XCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
        compact ? 'text-xs' : 'text-sm'
      } ${toneClasses[meta.tone]}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
