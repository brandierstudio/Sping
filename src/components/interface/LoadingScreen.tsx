import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';

export const LoadingScreen: React.FC = () => {
  const isSceneReady = useExperienceStore((s) => s.isSceneReady);
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const product = PRODUCT_MAP[displayedFlavour];

  return (
    <AnimatePresence>
      {!isSceneReady && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center select-none"
          style={{
            backgroundColor: product.background,
            color: product.ink,
          }}
          role="status"
          aria-live="polite"
        >
          <span className="font-display text-[48px] font-black tracking-[-0.04em] leading-none">
            sprig.
          </span>
          <span
            className="mt-3 font-mono text-[10px] uppercase tracking-[0.22em]"
            style={{ color: product.inkMuted }}
          >
            Chilling botanical studio…
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
