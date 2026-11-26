import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';

/**
 * Giant editorial serif flavour word positioned centered behind the 3D can and translucent liquid.
 */
export const BackgroundTypography: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const product = PRODUCT_MAP[displayedFlavour];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-1 flex items-center justify-center overflow-hidden select-none"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={product.id}
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 1.03 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="w-[92vw] text-center -translate-y-[6vh] md:-translate-y-[4vh]"
        >
          <span
            className="block font-display font-black tracking-[-0.04em] leading-[0.88] transition-all duration-1000"
            style={{
              fontSize: 'clamp(70px, 20.5vw, 350px)',
              color: afterHoursActive ? product.night.liquidGlow : product.liquid,
              opacity: afterHoursActive ? 0.13 : 0.16,
            }}
          >
            {product.backgroundWord}
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
