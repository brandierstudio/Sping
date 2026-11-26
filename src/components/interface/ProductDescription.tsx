import React from 'react';
import { motion } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';

export const ProductDescription: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const uiVisible = useExperienceStore((s) => s.uiVisible);
  const product = PRODUCT_MAP[displayedFlavour];

  return (
    <motion.div
      animate={{
        opacity: uiVisible ? 1 : 0,
        y: uiVisible ? 0 : 12,
      }}
      transition={{ duration: 0.4, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none hidden md:block absolute bottom-[8.2vh] left-[3.3vw] z-20 max-w-[300px]"
    >
      <p
        className="text-[14px] leading-[1.55] font-normal"
        style={{
          color: '#FFFFFF',
          textShadow: '0 1px 10px rgba(15, 8, 14, 0.32)',
        }}
      >
        {product.description}
      </p>
      <p
        className="mt-2.5 font-mono text-[10px] uppercase tracking-[0.18em]"
        style={{
          color: 'rgba(255, 255, 255, 0.78)',
          textShadow: '0 1px 6px rgba(15, 8, 14, 0.3)',
        }}
      >
        Drag can to tilt · Demo nutritional data
      </p>
    </motion.div>
  );
};
