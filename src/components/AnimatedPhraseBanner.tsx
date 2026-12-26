import { useEffect, useMemo, useState } from 'react';

interface AnimatedPhraseBannerProps {
  phrases?: string[];
  variant?: 'hero' | 'light';
  className?: string;
}

const DEFAULT_PHRASES = [
  'Welcome to the universe of shopping 🛍️',
  'Everything at one place for you 💓',
];

const TYPE_WORD_DELAY_MS = 320;
const HOLD_FULL_MS = 2300;
const ERASE_WORD_DELAY_MS = 190;
const PAUSE_EMPTY_MS = 340;

export function AnimatedPhraseBanner({
  phrases = DEFAULT_PHRASES,
  variant = 'hero',
  className = '',
}: AnimatedPhraseBannerProps) {
  const tokenized = useMemo(
    () => phrases.map((p) => p.split(' ').filter(Boolean)),
    [phrases]
  );

  const [phraseIndex, setPhraseIndex] = useState(0);
  const [wordCount, setWordCount] = useState(1);
  const [deleting, setDeleting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  useEffect(() => {
    if (reducedMotion || tokenized.length === 0) return;

    const currentWords = tokenized[phraseIndex] || [];
    let delay = TYPE_WORD_DELAY_MS;
    let timer: number;

    if (!deleting) {
      if (wordCount < currentWords.length) {
        delay = TYPE_WORD_DELAY_MS;
        timer = window.setTimeout(() => setWordCount((c) => c + 1), delay);
      } else {
        delay = HOLD_FULL_MS;
        timer = window.setTimeout(() => setDeleting(true), delay);
      }
    } else {
      if (wordCount > 0) {
        delay = ERASE_WORD_DELAY_MS;
        timer = window.setTimeout(() => setWordCount((c) => c - 1), delay);
      } else {
        delay = PAUSE_EMPTY_MS;
        timer = window.setTimeout(() => {
          setDeleting(false);
          setPhraseIndex((idx) => (idx + 1) % tokenized.length);
          setWordCount(1);
        }, delay);
      }
    }

    return () => window.clearTimeout(timer);
  }, [wordCount, deleting, phraseIndex, tokenized, reducedMotion]);

  const activeWords = reducedMotion
    ? tokenized[0] || []
    : (tokenized[phraseIndex] || []).slice(0, wordCount);

  const isHero = variant === 'hero';

  return (
    <div
      className={`min-h-[2.6rem] md:min-h-[3.1rem] flex items-center ${className}`}
      aria-live="polite"
    >
      <p
        className={`font-display italic tracking-[0.01em] flex flex-wrap items-center gap-x-[0.3em] gap-y-1 leading-snug ${
          isHero
            ? 'text-lg sm:text-xl md:text-[23px] font-medium text-shimmer-gold'
            : 'text-base sm:text-lg font-medium text-shimmer-plum'
        }`}
      >
        {activeWords.map((word, idx) => (
          <span
            key={`${phraseIndex}-${idx}-${word}`}
            className="inline-block animate-word-pop"
          >
            {word}
          </span>
        ))}
        {!reducedMotion && (
          <span
            aria-hidden="true"
            className={`inline-block w-[2px] h-[1.12em] rounded-full align-middle animate-caret-blink ml-0.5 ${
              isHero ? 'bg-[#E7BF71]' : 'bg-[#C2186A]'
            }`}
          />
        )}
      </p>
    </div>
  );
}
