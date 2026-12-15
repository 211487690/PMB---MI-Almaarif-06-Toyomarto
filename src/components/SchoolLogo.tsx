import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { SchoolSettings } from '../types/spmb';

const DEFAULT_CREST = '/src/assets/images/madrasah_crest_emblem_1797317741716.jpg';

interface SchoolLogoProps {
  settings: SchoolSettings | null;
  className?: string;
}

export function SchoolLogo({ settings, className = 'w-16 h-16 rounded-2xl' }: SchoolLogoProps) {
  const [imgError, setImgError] = useState(false);
  const src = settings?.customLogoDataUrl
    ? settings.customLogoDataUrl
    : settings?.hasCustomLogo
    ? `/api/settings/logo?v=${settings.logoVersion}`
    : DEFAULT_CREST;

  if (imgError) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] flex items-center justify-center text-white shrink-0 shadow-sm`}
      >
        <ShieldCheck className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={`Logo ${settings?.schoolName || 'MI Almaarif 06 Toyomarto'}`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${className} object-cover border border-emerald-200/80 bg-white shrink-0 shadow-sm`}
    />
  );
}
