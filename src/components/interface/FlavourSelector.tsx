import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FLAVOUR_ORDER, PRODUCT_MAP } from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { useExperienceStore } from '../../store/experienceStore';
import type { FlavourId } from '../../types';
import { MiniCanArt } from './MiniCanArt';

export const FlavourSelector: React.FC = () => {
  const activeFlavour = useExperienceStore((s) => s.activeFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const setActiveFlavour = useExperienceStore((s) => s.setActiveFlavour);
  const setActivePage = useExperienceStore((s) => s.setActivePage);
  const { playClick } = useAudio();

  const [hoveredFlavour, setHoveredFlavour] = useState<FlavourId | null>(null);
  const [focusedFlavour, setFocusedFlavour] = useState<FlavourId | null>(null);
  const [tappedFlavour, setTappedFlavour] = useState<FlavourId | null>(null);
  const tapTimerRef = useRef<number | null>(null);

  const clearTapTimer = useCallback(() => {
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTapTimer();
  }, [clearTapTimer]);

  const showTapTooltip = useCallback(
    (flavour: FlavourId) => {
      clearTapTimer();
      setTappedFlavour(flavour);
      tapTimerRef.current = window.setTimeout(() => {
        setTappedFlavour(null);
        tapTimerRef.current = null;
      }, 2600);
    },
    [clearTapTimer],
  );

  const handleSelect = (flavour: FlavourId, fromPointer = false) => {
    setActivePage('experience');
    if (fromPointer) {
      showTapTooltip(flavour);
    }
    if (flavour === activeFlavour) return;
    playClick();
    setActiveFlavour(flavour);
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = FLAVOUR_ORDER[(idx + 1) % FLAVOUR_ORDER.length];
      handleSelect(next, false);
      setFocusedFlavour(next);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = FLAVOUR_ORDER[(idx - 1 + FLAVOUR_ORDER.length) % FLAVOUR_ORDER.length];
      handleSelect(prev, false);
      setFocusedFlavour(prev);
    }
  };

  const visibleTooltipFlavour = hoveredFlavour ?? focusedFlavour ?? tappedFlavour;

  return (
    <nav
      aria-label="Flavour selector"
      className="absolute bottom-[calc(max(76px,10.2vh)+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-25 w-[min(92vw,360px)] sm:w-auto md:bottom-[3.2vh]"
    >
      {/* Clean 4-column selector without heavy glass shelf clutter */}
      <div className="grid grid-cols-4 items-end gap-2 sm:gap-5 md:gap-7 px-1 sm:px-3">
        {FLAVOUR_ORDER.map((flavourId, idx) => {
          const item = PRODUCT_MAP[flavourId];
          const isSelected = activeFlavour === flavourId;
          const isTooltipOpen = visibleTooltipFlavour === flavourId;
          const tooltipId = `flavour-tooltip-${flavourId}`;
          const fullIngredients = item.botanicals.join(' · ');
          const accent = afterHoursActive ? item.night.liquidGlow : item.liquidHighlight;

          // Keep edge tooltips strictly inside 360px mobile viewports without clipping
          const positionClass =
            idx === 0
              ? 'left-0 sm:left-1/2 sm:-translate-x-1/2'
              : idx === FLAVOUR_ORDER.length - 1
                ? 'right-0 sm:left-1/2 sm:right-auto sm:-translate-x-1/2'
                : 'left-1/2 -translate-x-1/2';

          return (
            <div key={flavourId} className="relative flex flex-col items-center">
              <AnimatePresence>
                {isTooltipOpen && (
                  <motion.div
                    id={tooltipId}
                    role="tooltip"
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className={`pointer-events-none absolute bottom-[calc(100%+10px)] ${positionClass} z-40 whitespace-nowrap rounded-full px-3 py-1.5 shadow-lg`}
                    style={{
                      backgroundColor: 'rgba(18, 12, 18, 0.82)',
                      border: '1px solid rgba(255, 255, 255, 0.16)',
                      backdropFilter: 'blur(12px)',
                      WebkitBackdropFilter: 'blur(12px)',
                      boxShadow: '0 8px 24px rgba(8, 4, 10, 0.32)',
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-sans font-medium tracking-[0.01em] text-white/95">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: accent }}
                      />
                      <span>{fullIngredients}</span>
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="button"
                onClick={() => handleSelect(flavourId, true)}
                onMouseEnter={() => setHoveredFlavour(flavourId)}
                onMouseLeave={() =>
                  setHoveredFlavour((cur) => (cur === flavourId ? null : cur))
                }
                onFocus={() => setFocusedFlavour(flavourId)}
                onBlur={() =>
                  setFocusedFlavour((cur) => (cur === flavourId ? null : cur))
                }
                onKeyDown={(e) => handleKeyDown(e, idx)}
                aria-pressed={isSelected}
                aria-describedby={isTooltipOpen ? tooltipId : undefined}
                aria-label={`Switch to ${item.name} ${item.subtitle} (${fullIngredients})`}
                className={`group relative flex flex-col items-center justify-end min-w-[54px] sm:min-w-[64px] min-h-[48px] cursor-pointer transition-transform duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white rounded-lg ${
                  isSelected
                    ? '-translate-y-2 scale-[1.06]'
                    : 'opacity-85 hover:opacity-100 hover:-translate-y-1 hover:scale-[1.03]'
                }`}
              >
                <MiniCanArt
                  flavour={flavourId}
                  size="md"
                  showShadow
                  className="w-[34px] h-[68px] sm:w-[44px] sm:h-[88px] md:w-[48px] md:h-[96px] transition-transform duration-300"
                />

                <span
                  className="mt-1.5 font-mono text-[8.5px] sm:text-[10px] font-semibold uppercase tracking-[0.12em] leading-none transition-opacity duration-300"
                  style={{
                    color: '#FFFFFF',
                    opacity: isSelected ? 1 : 0.84,
                    textShadow: '0 1px 8px rgba(10, 6, 12, 0.72)',
                  }}
                >
                  {item.backgroundWord}
                </span>

                <span
                  aria-hidden="true"
                  className="mt-1.5 h-[3px] w-4 rounded-full transition-all duration-300"
                  style={{
                    opacity: isSelected ? 1 : 0,
                    transform: isSelected ? 'scaleX(1)' : 'scaleX(0.3)',
                    backgroundColor: '#FFFFFF',
                    boxShadow: '0 0 8px rgba(255,255,255,0.85)',
                  }}
                />
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
};
