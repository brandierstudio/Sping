import React, { useState } from 'react';
import { motion } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';
import { MiniCanArt } from '../interface/MiniCanArt';

/**
 * Graceful non-WebGL fallback stage preserving flavour switching,
 * pointer tilt interaction, liquid ambiance, and full shopping functionality.
 */
export const WebGLFallback: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const product = PRODUCT_MAP[displayedFlavour];
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 18, ry: nx * 24 });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      className="fixed inset-0 z-10 flex flex-col items-center justify-center overflow-hidden"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      role="img"
      aria-label={`${product.name} ${product.subtitle} 330ml sparkling botanical soda can`}
    >
      {/* Interactive Hero Can */}
      <motion.div
        key={displayedFlavour}
        initial={{ y: -90, rotate: -14, opacity: 0.2 }}
        animate={{
          y: 0,
          rotate: 0,
          opacity: 1,
          rotateX: tilt.rx,
          rotateY: tilt.ry,
        }}
        transition={{ type: 'spring', stiffness: 120, damping: 16 }}
        className="relative z-20 mb-8"
        style={{ perspective: 900 }}
      >
        <MiniCanArt flavour={displayedFlavour} size="xl" showShadow />
      </motion.div>

      {/* Reflective liquid horizon & translucent underwater volume */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38vh] transition-colors duration-700"
        style={{
          background: `linear-gradient(180deg, ${product.liquidHighlight}99 0%, ${product.liquid}DF 14%, ${product.liquidDeep}F0 100%)`,
          borderTop: `2px solid ${product.liquidHighlight}`,
          boxShadow: `inset 0 24px 48px ${product.liquidHighlight}44`,
        }}
      />
    </div>
  );
};
