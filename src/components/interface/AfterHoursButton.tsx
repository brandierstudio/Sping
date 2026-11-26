import React, { useEffect, useRef } from 'react';
import { PRODUCT_MAP } from '../../data/products';
import { audioEngine, createEmptyMusicBands, useAudio } from '../../hooks/useAudio';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useExperienceStore } from '../../store/experienceStore';

const BAR_COUNT = 7;

export const AfterHoursButton: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const inspectBack = useExperienceStore((s) => s.inspectBack);
  const toggleInspectBack = useExperienceStore((s) => s.toggleInspectBack);
  const {
    afterHoursActive,
    afterHoursPending,
    afterHoursError,
    toggleAfterHours,
    playClick,
  } = useAudio();
  const reducedMotion = useReducedMotion();

  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const product = PRODUCT_MAP[displayedFlavour];

  // Drive the 7-bar spectrum directly via DOM transforms (~30fps) with zero React re-renders
  useEffect(() => {
    if (!afterHoursActive || reducedMotion) {
      for (let i = 0; i < BAR_COUNT; i++) {
        const el = barRefs.current[i];
        if (el) el.style.transform = 'scaleY(0.22)';
      }
      return;
    }

    const bands = createEmptyMusicBands();
    let rafId = 0;
    let lastDraw = 0;

    const animateBars = (now: number) => {
      if (now - lastDraw >= 32) {
        lastDraw = now;
        audioEngine.sampleMusicBands(bands);
        for (let i = 0; i < BAR_COUNT; i++) {
          const el = barRefs.current[i];
          if (!el) continue;
          const level = bands.bars[i] ?? 0;
          const scale = Math.min(1, 0.2 + level * 0.92);
          el.style.transform = `scaleY(${scale.toFixed(3)})`;
        }
      }
      rafId = requestAnimationFrame(animateBars);
    };

    rafId = requestAnimationFrame(animateBars);
    return () => cancelAnimationFrame(rafId);
  }, [afterHoursActive, reducedMotion]);

  const ink = afterHoursActive ? product.night.ink : product.ink;
  const mutedInk = afterHoursActive ? product.night.inkMuted : product.inkMuted;
  const accent = afterHoursActive ? product.night.liquidGlow : product.liquid;

  const label = afterHoursPending
    ? 'Loading audio'
    : afterHoursActive
      ? 'Music on'
      : 'After Hours';

  return (
    <div className="pointer-events-auto fixed bottom-[calc(max(176px,22.5vh)+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-25 flex flex-col items-center gap-1.5 md:left-auto md:translate-x-0 md:bottom-[15.2vh] md:right-[3.3vw] md:items-end">
      <div className="flex items-center gap-2">
        {/* Compact 360° View-Back inspection toggle (works with or without music) */}
        {!afterHoursActive && (
          <button
            type="button"
            onClick={() => {
              playClick();
              toggleInspectBack();
            }}
            aria-pressed={inspectBack}
            aria-label={inspectBack ? 'Return to front of can' : 'Rotate can to view back label'}
            className="flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 py-2 text-[10px] font-semibold tracking-[0.14em] uppercase transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-[48px] sm:px-3.5"
            style={{
              backgroundColor: inspectBack
                ? `${product.ink}14`
                : 'rgba(255, 255, 255, 0.72)',
              borderColor: inspectBack ? `${product.ink}45` : `${product.ink}22`,
              color: product.ink,
              backdropFilter: 'blur(10px)',
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={`transition-transform duration-500 ${inspectBack ? 'rotate-180' : ''}`}
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            <span className="hidden sm:inline">{inspectBack ? 'Front' : 'View back'}</span>
            <span className="sm:hidden">360°</span>
          </button>
        )}

        {/* Prominent After Hours Speaker Control */}
        <button
          type="button"
          onClick={() => {
            void toggleAfterHours();
          }}
          aria-pressed={afterHoursActive}
          aria-label={
            afterHoursActive
              ? 'Stop Sprig After Hours music and return to daylight studio mode'
              : 'Start Sprig After Hours music and 360-degree bar lighting mode'
          }
          className="group flex min-h-[48px] items-center gap-2.5 rounded-full border px-4 py-2 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-[52px] sm:px-5"
          style={{
            backgroundColor: afterHoursActive
              ? 'rgba(24, 18, 22, 0.84)'
              : 'rgba(255, 255, 255, 0.8)',
            borderColor: afterHoursActive ? `${accent}88` : `${product.ink}28`,
            color: ink,
            backdropFilter: 'blur(12px)',
            boxShadow: afterHoursActive
              ? `0 10px 28px -8px ${accent}55, inset 0 1px 0 rgba(255,255,255,0.12)`
              : '0 8px 22px -12px rgba(24, 24, 28, 0.25)',
          }}
        >
          {/* Speaker Icon */}
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors duration-300"
            style={{
              backgroundColor: afterHoursActive ? `${accent}26` : `${product.ink}0D`,
              color: afterHoursActive ? accent : product.ink,
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {afterHoursActive ? (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              ) : (
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" opacity="0.55" />
              )}
            </svg>
          </span>

          {/* Label */}
          <div className="flex flex-col items-start text-left leading-none">
            <span className="text-[11px] font-bold tracking-[0.13em] uppercase">{label}</span>
            <span
              className="mt-0.5 text-[9px] font-medium tracking-[0.06em]"
              style={{ color: mutedInk }}
            >
              {afterHoursActive ? '360° lounge' : 'Music + 360°'}
            </span>
          </div>

          {/* Restrained 7-bar live audio equalizer when active */}
          {afterHoursActive && (
            <div
              className="ml-0.5 flex h-5 items-end gap-[2.5px]"
              aria-hidden="true"
            >
              {Array.from({ length: BAR_COUNT }).map((_, i) => (
                <span
                  key={i}
                  ref={(el) => {
                    barRefs.current[i] = el;
                  }}
                  className="block h-full w-[2.5px] origin-bottom rounded-full"
                  style={{
                    backgroundColor: accent,
                    transform: reducedMotion ? 'scaleY(0.55)' : 'scaleY(0.22)',
                    willChange: reducedMotion ? 'auto' : 'transform',
                  }}
                />
              ))}
            </div>
          )}
        </button>
      </div>

      {/* Compact non-blocking error message if Web Audio cannot start */}
      {afterHoursError && (
        <p
          role="status"
          className="rounded-full px-3 py-1 text-[10px] font-medium"
          style={{
            backgroundColor: 'rgba(180, 35, 24, 0.12)',
            color: afterHoursActive ? '#FCA5A5' : '#991B1B',
          }}
        >
          {afterHoursError}
        </p>
      )}
    </div>
  );
};
