import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import ingRhubarbImg from '../../assets/images/catalog_ing_rhubarb_1795614165317.jpg';
import ingPassionImg from '../../assets/images/catalog_ing_passion_1795614166138.jpg';
import ingIndigoImg from '../../assets/images/catalog_ing_indigo_1795614170518.jpg';
import ingCucumberImg from '../../assets/images/catalog_ing_cucumber_1795614174675.jpg';
import { flavorArt } from '../../data/flavorArt';
import { FLAVOUR_ORDER, PRODUCT_MAP } from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { formatEur } from '../../lib/currency';
import { useExperienceStore } from '../../store/experienceStore';
import type { FlavourId } from '../../types';
import { MiniCanArt } from '../interface/MiniCanArt';

const INGREDIENT_PHOTOS: Record<FlavourId, { src: string; alt: string }> = {
  rhubarb: {
    src: ingRhubarbImg,
    alt: 'Fresh pink rhubarb stalks, ruby grapefruit slices, and crushed pink peppercorns floating in bright pastel pink studio lighting',
  },
  passion: {
    src: ingPassionImg,
    alt: 'Halved ripe passionfruit, glossy kaffir lime leaves, and fresh lime slices arranged on a warm pastel gold studio field',
  },
  indigo: {
    src: ingIndigoImg,
    alt: 'Vibrant blue butterfly pea blossoms, lemon slices, and lemon verbena leaves arranged on a soft lavender studio backdrop',
  },
  cucumber: {
    src: ingCucumberImg,
    alt: 'Crisp chilled cucumber slices, delicate white elderflower sprigs, and sea salt crystals on a pale pastel mint studio field',
  },
};

/**
 * V4 Split-Panel Photoshoot Product Catalog.
 * Each flavour card preserves a crisp 50/50 vertical seam on both desktop and mobile:
 *   - Left panel: complementary pastel color field with the canonical 3D rendered Sprig can
 *     centered precisely across the vertical center seam (`right: 0; transform: translate(50%, -50%)`).
 *   - Right panel: bespoke studio botanical ingredient photography.
 */
export const ProductCatalog: React.FC = () => {
  const canThumbnails = useExperienceStore((s) => s.canThumbnails);
  const setActiveFlavour = useExperienceStore((s) => s.setActiveFlavour);
  const setActivePage = useExperienceStore((s) => s.setActivePage);
  const { playClick } = useAudio();

  const handleSelectFlavour = (flavour: FlavourId) => {
    playClick();
    setActivePage('experience');
    setActiveFlavour(flavour);
    const heroEl = document.getElementById('flavours');
    if (heroEl) {
      heroEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="catalog"
      aria-labelledby="catalog-heading"
      className="catalog-section relative z-10 w-full py-16 sm:py-22 md:py-28 px-[4.2vw] md:px-[5vw]"
    >
      <div className="mx-auto max-w-[1320px]">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="mb-10 sm:mb-12 md:mb-14 max-w-[600px]"
        >
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#5c4850]">
            Botanical Archive
          </p>
          <h2
            id="catalog-heading"
            className="mt-2 font-display font-black tracking-[-0.03em] leading-[0.98] text-[#1f171b]"
            style={{ fontSize: 'clamp(32px, 4.4vw, 56px)' }}
          >
            Pressed fruit, crisp fizz.
          </h2>
          <p className="mt-3 text-[14.5px] sm:text-[15.5px] leading-[1.6] text-[#4e3d44]">
            Select any flavour below to bring it straight back onto the interactive hero stage.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-10">
          {FLAVOUR_ORDER.map((flavourId, idx) => {
            const product = PRODUCT_MAP[flavourId];
            const art = flavorArt[flavourId];
            const ingredientPhoto = INGREDIENT_PHOTOS[flavourId];
            const canonicalCanPng = canThumbnails[flavourId];

            return (
              <motion.article
                key={flavourId}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.55,
                  delay: (idx % 2) * 0.08,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex flex-col"
              >
                {/* Exact 50/50 split photoshoot panel on all viewport sizes */}
                <div
                  className="split-shot cursor-pointer"
                  onClick={() => handleSelectFlavour(flavourId)}
                  role="button"
                  tabIndex={0}
                  aria-label={`Explore ${product.name} ${product.subtitle} on the interactive stage`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectFlavour(flavourId);
                    }
                  }}
                >
                  {/* Left half: complementary pastel studio color field + overlapping 3D Sprig can */}
                  <div
                    className="split-shot__left"
                    style={{
                      backgroundColor: art.catalogLeft,
                      backgroundImage: `radial-gradient(circle at 26% 24%, ${art.background} 0%, ${art.catalogLeft} 74%)`,
                    }}
                  >
                    <span
                      className="absolute top-4 left-4 font-mono text-[10px] font-semibold uppercase tracking-[0.16em]"
                      style={{ color: art.ink, opacity: 0.72 }}
                    >
                      N°0{product.index}
                    </span>

                    <span
                      className="absolute bottom-4 left-4 font-mono text-[10px] uppercase tracking-[0.14em]"
                      style={{ color: art.ink, opacity: 0.76 }}
                    >
                      {product.calories} kcal · {product.fizz}
                    </span>

                    {canonicalCanPng ? (
                      <img
                        src={canonicalCanPng}
                        alt={`sprig. ${product.name} ${product.subtitle} 330ml can`}
                        className="split-shot__can"
                        loading="lazy"
                      />
                    ) : (
                      <div className="split-shot__can flex items-center justify-center">
                        <MiniCanArt
                          flavour={flavourId}
                          size="lg"
                          showShadow={false}
                          className="w-[120px] h-[240px] sm:w-[148px] sm:h-[296px]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Right half: bespoke botanical ingredient studio photo */}
                  <div
                    className="split-shot__right"
                    style={{ backgroundColor: art.catalogRight }}
                  >
                    <img
                      src={ingredientPhoto.src}
                      alt={ingredientPhoto.alt}
                      loading="lazy"
                      className="split-shot__ingredient"
                    />
                  </div>
                </div>

                {/* Editorial metadata & Explore CTA beneath split shot */}
                <div className="mt-4 flex items-start justify-between gap-4 px-1">
                  <div className="min-w-0">
                    <h3 className="font-display text-[22px] sm:text-[26px] font-black tracking-[-0.025em] leading-[1.06] text-[#1f171b]">
                      {product.name}{' '}
                      <span
                        className="font-medium italic"
                        style={{ color: product.liquidDeep }}
                      >
                        {product.subtitle}
                      </span>
                    </h3>
                    <p className="mt-1.5 text-[13.5px] sm:text-[14px] leading-[1.55] text-[#55444b] max-w-[420px]">
                      {product.botanicals.join(' · ')} — {product.sugar}g sugar, {product.volume} ml
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-[#55444b]">
                      {formatEur(product.priceCents, false)} / 12
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectFlavour(flavourId)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full text-[13px] font-semibold cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-3"
                      style={{
                        backgroundColor: art.background,
                        color: art.ink,
                        border: `1px solid ${art.ink}18`,
                      }}
                    >
                      <span>Explore</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
