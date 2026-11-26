import React from 'react';
import { motion } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';

export const ProductSpecifications: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const uiVisible = useExperienceStore((s) => s.uiVisible);
  const product = PRODUCT_MAP[displayedFlavour];

  const ink = afterHoursActive ? product.night.ink : product.ink;
  const inkMuted = afterHoursActive ? product.night.inkMuted : product.inkMuted;
  const borderHairline = afterHoursActive ? 'rgba(255, 255, 255, 0.14)' : `${product.ink}16`;

  return (
    <motion.aside
      aria-label="Product specifications"
      animate={{
        opacity: uiVisible ? 1 : 0,
        y: uiVisible ? 0 : 14,
      }}
      transition={{ duration: 0.4, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-auto hidden md:block absolute top-[35vh] left-[3.3vw] z-20 w-[clamp(260px,27vw,352px)] rounded-[14px] px-4 py-3.5 transition-colors duration-700"
      style={{
        backgroundColor: afterHoursActive
          ? 'rgba(22, 16, 20, 0.68)'
          : 'rgba(255, 255, 255, 0.68)',
        border: `1px solid ${afterHoursActive ? 'rgba(255, 255, 255, 0.16)' : `${product.ink}18`}`,
        boxShadow: afterHoursActive
          ? '0 12px 32px rgba(0, 0, 0, 0.36)'
          : '0 8px 28px rgba(24, 14, 20, 0.05)',
        backdropFilter: 'blur(12px)',
        color: ink,
      }}
    >
      {/* Row 1: Botanicals */}
      <div
        className="flex items-baseline justify-between gap-4 pb-2.5 border-b"
        style={{ borderColor: borderHairline }}
      >
        <span
          className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] shrink-0"
          style={{ color: inkMuted }}
        >
          Botanicals
        </span>
        <span className="text-[13px] font-medium text-right leading-snug">
          {product.botanicals.join(', ')}
        </span>
      </div>

      {/* Row 2: Sugar & Volume */}
      <div
        className="grid grid-cols-2 gap-3 py-2.5 border-b"
        style={{ borderColor: borderHairline }}
      >
        <div
          className="flex items-baseline justify-between gap-2 pr-2 border-r"
          style={{ borderColor: borderHairline }}
        >
          <span
            className="font-mono text-[10px] font-medium uppercase tracking-[0.16em]"
            style={{ color: inkMuted }}
          >
            Sugar
          </span>
          <span className="text-[13px] font-semibold tabular-nums">{product.sugar}g</span>
        </div>
        <div className="flex items-baseline justify-between gap-2 pl-1">
          <span
            className="font-mono text-[10px] font-medium uppercase tracking-[0.16em]"
            style={{ color: inkMuted }}
          >
            Per Can
          </span>
          <span className="text-[13px] font-semibold tabular-nums">{product.volume}ml</span>
        </div>
      </div>

      {/* Row 3: Batch & Fizz */}
      <div className="grid grid-cols-2 gap-3 pt-2.5">
        <div
          className="flex items-baseline justify-between gap-2 pr-2 border-r"
          style={{ borderColor: borderHairline }}
        >
          <span
            className="font-mono text-[10px] font-medium uppercase tracking-[0.16em]"
            style={{ color: inkMuted }}
          >
            Batch
          </span>
          <span className="font-mono text-[12px] font-medium tabular-nums">No.{product.batch}</span>
        </div>
        <div className="flex items-baseline justify-between gap-2 pl-1">
          <span
            className="font-mono text-[10px] font-medium uppercase tracking-[0.16em]"
            style={{ color: inkMuted }}
          >
            Fizz
          </span>
          <span className="text-[13px] font-semibold">{product.fizz}</span>
        </div>
      </div>
    </motion.aside>
  );
};
