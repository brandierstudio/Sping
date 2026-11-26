import React from 'react';
import { motion } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { ProductSpecifications } from './ProductSpecifications';
import { useExperienceStore } from '../../store/experienceStore';

interface ProductHeadingProps {
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
}

export const ProductHeading: React.FC<ProductHeadingProps> = ({ headingRef }) => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const uiVisible = useExperienceStore((s) => s.uiVisible);
  const product = PRODUCT_MAP[displayedFlavour];

  const ink = afterHoursActive ? product.night.ink : product.ink;
  const inkMuted = afterHoursActive ? product.night.inkMuted : product.inkMuted;
  const subtitleColor = afterHoursActive ? product.night.liquidGlow : product.liquidDeep;

  return (
    <motion.section
      aria-live="polite"
      animate={{
        opacity: uiVisible ? 1 : 0,
        y: uiVisible ? 0 : 12,
      }}
      transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none absolute top-[calc(64px+env(safe-area-inset-top))] left-[4.2vw] z-20 w-[56vw] sm:w-[46vw] md:top-[12.2vh] md:left-[3.3vw] md:w-[34vw]"
      style={{ color: ink }}
    >
      <p
        className="font-mono text-[9px] md:text-[11px] font-medium uppercase tracking-[0.16em] transition-colors duration-700"
        style={{ color: inkMuted }}
      >
        N°0{product.index} / 04 — Botanical Soda
      </p>

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-1 font-display font-black tracking-[-0.03em] leading-[0.94] text-balance transition-colors duration-700 focus:outline-none"
        style={{
          fontSize: 'clamp(26px, 5vw, 84px)',
          color: ink,
        }}
      >
        {product.name}
      </h1>

      <p
        className="mt-1 font-display italic font-medium tracking-[-0.01em] leading-[1.08] transition-colors duration-700"
        style={{
          fontSize: 'clamp(15px, 2.3vw, 38px)',
          color: subtitleColor,
        }}
      >
        {product.subtitle}
      </p>
      <ProductSpecifications />
    </motion.section>
  );
};
