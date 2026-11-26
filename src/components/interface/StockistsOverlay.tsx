import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { PRODUCTS, PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';
import { MiniCanArt } from './MiniCanArt';

export const StockistsOverlay: React.FC = () => {
  const activePage = useExperienceStore((s) => s.activePage);
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const setActivePage = useExperienceStore((s) => s.setActivePage);
  const setActiveFlavour = useExperienceStore((s) => s.setActiveFlavour);

  const product = PRODUCT_MAP[displayedFlavour];

  return (
    <AnimatePresence>
      {activePage === 'stockists' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          className="fixed inset-0 z-35 flex items-center justify-center p-4 sm:p-8"
          style={{ backgroundColor: `${product.background}F4` }}
          role="dialog"
          aria-modal="true"
          aria-label="Stockists and availability information"
        >
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-2xl rounded-2xl p-6 sm:p-9 max-h-[86dvh] overflow-y-auto"
            style={{
              backgroundColor: '#FFFFFF',
              border: `1px solid ${product.ink}18`,
              boxShadow: '0 24px 60px rgba(20, 12, 18, 0.1)',
              color: product.ink,
            }}
          >
            <button
              type="button"
              onClick={() => setActivePage('experience')}
              className="inline-flex items-center gap-2 text-[13px] font-medium cursor-pointer opacity-75 hover:opacity-100 transition-opacity mb-6 min-h-[40px]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to 3D experience</span>
            </button>

            <p
              className="font-mono text-[11px] uppercase tracking-[0.18em]"
              style={{ color: product.inkMuted }}
            >
              Interactive Concept Storefront
            </p>
            <h2 className="mt-2 font-display text-[32px] sm:text-[42px] font-black tracking-[-0.03em] leading-[1.02]">
              Availability & Demo Catalog
            </h2>
            <p
              className="mt-3 text-[15px] leading-relaxed"
              style={{ color: product.inkMuted }}
            >
              This interactive 3D showcase demonstrates Sprig sparkling botanical sodas using
              configurable demo product data, real-time WebGL liquid physics, and a server-validated
              demo checkout. No physical retail stockist addresses or real commercial orders are
              processed here.
            </p>

            <div className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PRODUCTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveFlavour(item.id);
                    setActivePage('experience');
                  }}
                  className="flex flex-col items-center rounded-xl p-3.5 text-center cursor-pointer transition-transform hover:-translate-y-1"
                  style={{
                    backgroundColor: item.background,
                    border: `1px solid ${item.ink}14`,
                  }}
                >
                  <MiniCanArt flavour={item.id} size="sm" showShadow />
                  <span className="mt-2.5 font-display text-[15px] font-bold leading-tight">
                    {item.name}
                  </span>
                  <span
                    className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em]"
                    style={{ color: item.inkMuted }}
                  >
                    Batch {item.batch}
                  </span>
                </button>
              ))}
            </div>

            <div
              className="mt-7 flex items-start gap-3 rounded-xl p-4 text-[13px] leading-relaxed"
              style={{
                backgroundColor: product.surfaceTint,
                border: `1px solid ${product.ink}12`,
                color: product.inkMuted,
              }}
            >
              <Sparkles className="h-4 w-4 shrink-0 mt-0.5" style={{ color: product.liquid }} />
              <span>
                Want to build a custom 12-can tasting box? Open <strong>Bag</strong> in the top
                navigation bar to stock the interactive miniature refrigerator and mix all four
                botanical infusions.
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
