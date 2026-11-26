import React from 'react';
import { motion } from 'motion/react';
import { RotateCw } from 'lucide-react';
import { PRODUCT_MAP } from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { useExperienceStore } from '../../store/experienceStore';

/**
 * Compact standalone 360° turntable spin toggle for the hero stage.
 * Auto-Rotate 15s, SFX, and After Hours music controls live cleanly in Navbar.tsx.
 */
export const UtilityControls: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const autoSpin = useExperienceStore((s) => s.autoSpin);
  const toggleAutoSpin = useExperienceStore((s) => s.toggleAutoSpin);
  const uiVisible = useExperienceStore((s) => s.uiVisible);
  const { playClick } = useAudio();

  const product = PRODUCT_MAP[displayedFlavour];
  const ink = afterHoursActive ? product.night.ink : product.ink;
  const accent = afterHoursActive ? product.night.liquidGlow : product.liquid;

  const handleToggleSpin = () => {
    playClick();
    toggleAutoSpin();
  };

  return (
    <motion.div
      animate={{
        opacity: uiVisible ? 1 : 0,
        y: uiVisible ? 0 : 10,
      }}
      transition={{ duration: 0.36, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
      className={`utility-cluster flex flex-col items-end ${
        uiVisible ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <button
        type="button"
        onClick={handleToggleSpin}
        aria-pressed={autoSpin}
        aria-label={autoSpin ? 'Pause 360 degree can rotation' : 'Rotate can 360 degrees'}
        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full text-[11px] font-mono font-semibold uppercase tracking-[0.12em] whitespace-nowrap cursor-pointer transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-3"
        style={{
          backgroundColor: autoSpin
            ? accent
            : afterHoursActive
              ? 'rgba(20, 14, 18, 0.62)'
              : 'rgba(255, 255, 255, 0.64)',
          color: autoSpin ? '#FFFFFF' : ink,
          border: `1px solid ${
            autoSpin
              ? accent
              : afterHoursActive
                ? 'rgba(255, 255, 255, 0.18)'
                : `${product.ink}1A`
          }`,
          backdropFilter: 'blur(10px)',
          boxShadow: autoSpin
            ? `0 8px 22px ${accent}44`
            : '0 4px 14px rgba(18, 10, 16, 0.06)',
        }}
      >
        <RotateCw
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-500 ${
            autoSpin ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: '5s' }}
          aria-hidden="true"
        />
        <span>360°</span>
      </button>
    </motion.div>
  );
};
