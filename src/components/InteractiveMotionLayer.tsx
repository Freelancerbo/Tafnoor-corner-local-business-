import { useEffect, useRef } from 'react';

const MAX_ACTIVE_BURSTS = 6;
const MAX_TRAIL_DOTS = 12;

export function InteractiveMotionLayer() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const aura = auraRef.current;
    if (!container || !aura) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let activeBursts = 0;
    let activeTrailDots = 0;
    let rafId = 0;
    let pendingX = -200;
    let pendingY = -200;
    let auraVisible = false;
    let lastTrailTime = 0;

    const updateAura = () => {
      rafId = 0;
      if (!auraVisible) {
        aura.style.opacity = '0';
        return;
      }
      aura.style.opacity = '1';
      aura.style.transform = `translate3d(${pendingX}px, ${pendingY}px, 0) translate(-50%, -50%)`;
    };

    const spawnTrailDot = (x: number, y: number) => {
      if (activeTrailDots >= MAX_TRAIL_DOTS) return;
      activeTrailDots += 1;
      const dot = document.createElement('span');
      dot.className = 'touch-trail-dot';
      dot.style.left = `${x}px`;
      dot.style.top = `${y}px`;
      container.appendChild(dot);
      window.setTimeout(() => {
        dot.remove();
        activeTrailDots = Math.max(0, activeTrailDots - 1);
      }, 520);
    };

    const spawnBurst = (x: number, y: number, isInteractiveTarget: boolean) => {
      if (activeBursts >= MAX_ACTIVE_BURSTS) return;
      activeBursts += 1;

      const burst = document.createElement('span');
      burst.className = 'touch-burst-root';
      burst.style.left = `${x}px`;
      burst.style.top = `${y}px`;

      // Expanding delicate ring ripple
      const ring = document.createElement('span');
      ring.className = isInteractiveTarget ? 'touch-ring touch-ring-btn' : 'touch-ring';
      burst.appendChild(ring);

      // Tiny luxury motes (fewer on empty canvas, crisp diamond burst on taps/buttons)
      const moteCount = isInteractiveTarget ? 6 : 4;
      for (let i = 0; i < moteCount; i += 1) {
        const angle = (Math.PI * 2 * i) / moteCount + (Math.random() - 0.5) * 0.45;
        const dist = (isInteractiveTarget ? 28 : 20) + Math.random() * 14;
        const dx = Math.round(Math.cos(angle) * dist);
        const dy = Math.round(Math.sin(angle) * dist);
        const mote = document.createElement('span');
        mote.className = i % 2 === 0 ? 'touch-mote touch-mote-accent' : 'touch-mote touch-mote-gold';
        mote.style.setProperty('--mx', `${dx}px`);
        mote.style.setProperty('--my', `${dy}px`);
        burst.appendChild(mote);
      }

      container.appendChild(burst);
      window.setTimeout(() => {
        burst.remove();
        activeBursts = Math.max(0, activeBursts - 1);
      }, 640);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        pendingX = e.clientX;
        pendingY = e.clientY;
        auraVisible = true;
        if (!rafId) rafId = window.requestAnimationFrame(updateAura);
      } else {
        const now = performance.now();
        if (now - lastTrailTime > 52) {
          lastTrailTime = now;
          spawnTrailDot(e.clientX, e.clientY);
        }
      }
    };

    const onPointerLeave = () => {
      auraVisible = false;
      if (!rafId) rafId = window.requestAnimationFrame(updateAura);
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(target?.closest('button, a, [role="tab"], [role="button"]'));
      spawnBurst(e.clientX, e.clientY, isInteractive);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerdown', onPointerDown);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
    >
      <div ref={auraRef} className="cursor-aura-glow" />
    </div>
  );
}
