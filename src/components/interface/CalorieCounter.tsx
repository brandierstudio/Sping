import React from 'react';
import { motion } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';

export const CalorieCounter: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const uiVisible = useExperienceStore((s) => s.uiVisible);
  const product = PRODUCT_MAP[displayedFlavour];

  const ink = afterHoursActive ? product.night.ink : product.ink;
  const inkMuted = afterHoursActive ? product.night.inkMuted : product.inkMuted;
  const kcalUnitColor = afterHoursActive ? product.night.liquidGlow : product.liquidDeep;

  return (
    <motion.div
      aria-label={`${product.calories} kilocalories per 330ml can`}
      animate={{
        opacity: uiVisible ? 1 : 0,
        y: uiVisible ? 0 : 12,
      }}
      transition={{ duration: 0.38, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none fixed top-[calc(64px+env(safe-area-inset-top))] right-[4.2vw] z-20 text-right transition-colors duration-700 md:top-[16.2vh] md:right-[3.3vw]"
      style={{ color: ink }}
    >
      <div
        className="font-mono text-[9px] md:text-[10px] font-medium uppercase tracking-[0.16em]"
        style={{ color: inkMuted }}
      >
        Per Can
      </div>
      <div className="mt-0.5 flex items-baseline justify-end gap-1 leading-none">
        <span
          className="font-display font-black tabular-nums tracking-[-0.04em]"
          style={{ fontSize: 'clamp(28px, 5.4vw, 88px)' }}
        >
          {product.calories}
        </span>
        <span
          className="font-display italic font-medium"
          style={{
            fontSize: 'clamp(13px, 1.8vw, 28px)',
            color: kcalUnitColor,
          }}
        >
          kcal
        </span>
      </div>

      {/* Compact mobile-only sugar detail (carbonation dial sits directly below) */}
      <div
        className="mt-0.5 md:hidden font-mono text-[8.5px] uppercase tracking-[0.1em] tabular-nums"
        style={{ color: inkMuted }}
      >
        {product.sugar}g sugar · {product.volume}ml
      </div>
    </motion.div>
  );
};
