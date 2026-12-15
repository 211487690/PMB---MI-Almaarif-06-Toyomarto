import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ConfirmationTone = 'success' | 'info' | 'warning' | 'error';

interface ConfirmationCardProps {
  visible?: boolean;
  tone?: ConfirmationTone;
  title: string;
  description?: string;
  children?: ReactNode;
  onClose?: () => void;
  className?: string;
}

export function ConfirmationCard({
  visible = true,
  tone = 'success',
  title,
  description,
  children,
  onClose,
  className = '',
}: ConfirmationCardProps) {
  const palette: Record<
    ConfirmationTone,
    { wrap: string; iconWrap: string; title: string; desc: string }
  > = {
    success: {
      wrap: 'bg-gradient-to-r from-emerald-50 via-white to-emerald-100/70 border-emerald-300 shadow-sm',
      iconWrap: 'bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] text-white',
      title: 'text-[#14221B]',
      desc: 'text-emerald-900',
    },
    info: {
      wrap: 'bg-gradient-to-r from-teal-50 via-white to-emerald-50/70 border-teal-300 shadow-sm',
      iconWrap: 'bg-gradient-to-br from-[#0F766E] to-[#0D9488] text-white',
      title: 'text-[#14221B]',
      desc: 'text-teal-900',
    },
    warning: {
      wrap: 'bg-gradient-to-r from-amber-50 via-white to-orange-50/50 border-amber-300 shadow-sm',
      iconWrap: 'bg-gradient-to-br from-amber-600 to-amber-500 text-white',
      title: 'text-amber-950',
      desc: 'text-amber-900',
    },
    error: {
      wrap: 'bg-gradient-to-r from-rose-50 via-white to-red-50/50 border-rose-300 shadow-sm',
      iconWrap: 'bg-gradient-to-br from-rose-700 to-rose-600 text-white',
      title: 'text-rose-950',
      desc: 'text-rose-900',
    },
  };

  const styles = palette[tone];
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
      ? AlertTriangle
      : tone === 'error'
      ? XCircle
      : Info;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          role={tone === 'error' ? 'alert' : 'status'}
          className={`border rounded-2xl p-5 ${styles.wrap} ${className}`}
        >
          <div className="flex items-start gap-4">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${styles.iconWrap}`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className={`text-base font-semibold ${styles.title}`}>{title}</h3>
              {description && (
                <p className={`text-sm mt-1 leading-relaxed ${styles.desc}`}>{description}</p>
              )}
              {children && <div className="mt-3">{children}</div>}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#4B5E53] hover:text-[#14221B] hover:bg-black/5 shrink-0"
                aria-label="Tutup kartu konfirmasi"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
