import { useEffect, useState } from 'react';
import { getCountdown } from '../lib/format';

interface CountdownTimerProps {
  endIso: string | null;
  variant?: 'dark' | 'light';
}

export function CountdownTimer({ endIso, variant = 'dark' }: CountdownTimerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parts = getCountdown(endIso, nowMs);
  if (parts.expired) {
    return (
      <span className={`text-xs font-medium ${variant === 'dark' ? 'text-[#F5A623]' : 'text-[#9E1255]'}`}>
        Offer ending soon
      </span>
    );
  }

  const boxClass =
    variant === 'dark'
      ? 'bg-white/12 text-white border border-white/15'
      : 'bg-[#3B0D38] text-white';
  const labelClass = variant === 'dark' ? 'text-white/75' : 'text-[#3B0D38]/70';

  const units = [
    ...(parts.days > 0 ? [{ label: 'd', value: String(parts.days).padStart(2, '0') }] : []),
    { label: 'h', value: String(parts.hours).padStart(2, '0') },
    { label: 'm', value: String(parts.minutes).padStart(2, '0') },
    { label: 's', value: String(parts.seconds).padStart(2, '0') },
  ];

  return (
    <div className="inline-flex items-center gap-1.5 tabular-nums" aria-label="Time remaining">
      {units.map((u, idx) => (
        <div key={u.label} className="inline-flex items-center gap-1">
          <span
            className={`min-w-[34px] px-2 py-1 rounded-lg text-center text-xs font-semibold leading-none ${boxClass}`}
          >
            {u.value}
            <span className={`ml-0.5 text-[10px] font-medium ${labelClass}`}>{u.label}</span>
          </span>
          {idx < units.length - 1 && (
            <span className={`text-xs font-semibold ${variant === 'dark' ? 'text-[#F5A623]' : 'text-[#C2186A]'}`}>
              :
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
