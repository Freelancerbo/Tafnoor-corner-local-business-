import { useState } from 'react';
import { Package } from 'lucide-react';
import { safeUrl } from '../lib/format';

interface SmartImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SmartImage({ src, alt, className = '', fallbackLabel }: SmartImageProps) {
  const [failed, setFailed] = useState(false);
  const cleaned = safeUrl(src);

  if (!cleaned || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F4E9F1] via-[#FCE6F0]/60 to-[#FEF3D9]/70 text-[#3B0D38]/60 ${className}`}
        aria-label={alt}
      >
        <Package className="w-8 h-8 mb-1.5 opacity-60" strokeWidth={1.5} />
        {fallbackLabel && (
          <span className="text-xs font-medium px-3 text-center line-clamp-1 opacity-75">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={cleaned}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
