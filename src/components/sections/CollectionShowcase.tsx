import React from 'react';
import { motion } from 'motion/react';
import { ArrowDown } from 'lucide-react';
import collectionWideImg from '../../assets/images/sprig_collection_wide_v2_1795614214879.jpg';
import collectionPortraitImg from '../../assets/images/sprig_collection_portrait_1795614163831.jpg';
import { useAudio } from '../../hooks/useAudio';

/**
 * Cohesive 4-product campaign showcase directly below the interactive 3D hero.
 * Uses original Sprig studio photography arranged on staggered pastel geometric podiums
 * with responsive wide (desktop) and portrait (mobile) framing so all 4 cans stay visible.
 */
export const CollectionShowcase: React.FC = () => {
  const { playClick } = useAudio();

  const handleExploreCatalog = () => {
    playClick();
    const el = document.getElementById('catalog');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="collection"
      aria-labelledby="collection-heading"
      className="collection-section relative z-10 w-full py-16 sm:py-22 md:py-28 px-[4.2vw] md:px-[5vw]"
    >
      <div className="mx-auto max-w-[1320px]">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 sm:mb-10 md:mb-12"
        >
          <div className="max-w-[560px]">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#5c4850]">
              The Lineup — 330 ml Cold-Infused
            </p>
            <h2
              id="collection-heading"
              className="mt-2 font-display font-black tracking-[-0.03em] leading-[0.98] text-[#1f171b]"
              style={{ fontSize: 'clamp(34px, 4.8vw, 62px)' }}
            >
              Four ways to fizz.
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 md:gap-6">
            <p className="max-w-[360px] text-[14px] sm:text-[15px] leading-[1.6] text-[#4e3d44]">
              Small-batch sparkling botanicals crafted with pressed fruit, cold-steeped blossoms,
              and crisp mineral carbonation.
            </p>

            <button
              type="button"
              onClick={handleExploreCatalog}
              className="inline-flex items-center justify-center gap-2 self-start sm:self-auto min-h-[44px] px-5 py-2.5 rounded-full bg-[#1f171b] text-white text-[13.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#1f171b]"
            >
              <span>Explore flavours</span>
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </motion.div>

        <motion.figure
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-[24px] sm:rounded-[30px] border border-[#1f171b]/10 bg-[#f2ede9] shadow-[0_24px_64px_rgba(24,14,20,0.08)]"
        >
          <picture>
            <source media="(max-width: 640px)" srcSet={collectionPortraitImg} />
            <img
              src={collectionWideImg}
              alt="All four sprig. sparkling botanical soda cans — Rhubarb, Passionfruit, Butterfly Pea, and Cucumber — displayed together on staggered pastel geometric studio podiums"
              loading="lazy"
              className="block w-full h-auto object-cover aspect-[3/4] sm:aspect-[3/2]"
            />
          </picture>
        </motion.figure>
      </div>
    </section>
  );
};
