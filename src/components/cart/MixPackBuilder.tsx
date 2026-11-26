import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shuffle, RotateCcw, Plus } from 'lucide-react';
import {
  CANS_PER_PACK,
  FLAVOUR_ORDER,
  MIXED_PACK_PRICE_CENTS,
  PRODUCT_MAP,
} from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { formatEur } from '../../lib/currency';
import { useCartStore } from '../../store/cartStore';
import type { FlavourId } from '../../types';
import { KRAFT_TRAY_IMAGE_URL } from '../experience/assetRegistry';
import { MiniCanArt } from '../interface/MiniCanArt';

interface MixPackBuilderProps {
  ink: string;
  inkMuted: string;
  accentHex: string;
}

export const MixPackBuilder: React.FC<MixPackBuilderProps> = ({
  ink,
  inkMuted,
  accentHex,
}) => {
  const mixSlots = useCartStore((s) => s.mixSlots);
  const addCanToMixSlot = useCartStore((s) => s.addCanToMixSlot);
  const removeCanFromMixSlot = useCartStore((s) => s.removeCanFromMixSlot);
  const fillMixSlotsRandomly = useCartStore((s) => s.fillMixSlotsRandomly);
  const emptyMixSlots = useCartStore((s) => s.emptyMixSlots);
  const addMixedPackFromSlots = useCartStore((s) => s.addMixedPackFromSlots);

  const { playClick, playCanDrop } = useAudio();

  const filledCount = mixSlots.filter((s) => s !== null).length;
  const isComplete = filledCount === CANS_PER_PACK;

  const handleSelectFlavour = (flavour: FlavourId) => {
    if (isComplete) return;
    const insertedIdx = addCanToMixSlot(flavour);
    if (insertedIdx !== -1) {
      playCanDrop();
    }
  };

  const handleRandomFill = () => {
    if (isComplete) return;
    fillMixSlotsRandomly();
    playCanDrop();
  };

  const handleEmpty = () => {
    if (filledCount === 0) return;
    emptyMixSlots();
    playClick();
  };

  const handleAddMixedPack = () => {
    if (!isComplete) return;
    const added = addMixedPackFromSlots();
    if (added) {
      playCanDrop();
    }
  };

  return (
    <section aria-label="Custom 12-pack carton builder" className="mt-5">
      {/* Header Row */}
      <div className="flex items-baseline justify-between gap-2 mb-2.5">
        <h3 className="font-display text-[20px] font-bold tracking-[-0.02em]" style={{ color: ink }}>
          Mix a 12-pack
        </h3>
        <span
          className="font-mono text-[12px] font-medium tabular-nums"
          style={{ color: inkMuted }}
        >
          {filledCount} / {CANS_PER_PACK} · {formatEur(MIXED_PACK_PRICE_CENTS, false)}
        </span>
      </div>

      {/* Studio-Photographed Moulded Recycled Kraft-Pulp 6×2 Tray */}
      <div
        className="relative w-full overflow-hidden rounded-[16px]"
        style={{
          aspectRatio: '16 / 9',
          backgroundColor: '#CBB18B',
          boxShadow:
            '0 10px 24px rgba(48, 32, 16, 0.14), inset 0 0 0 1px rgba(102, 72, 38, 0.22)',
        }}
      >
        <img
          src={KRAFT_TRAY_IMAGE_URL}
          alt=""
          draggable={false}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
        />

        {/* Subtle top-corner interaction hint */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[3.5%] right-[4.5%] z-10 font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[#5C4124]/75"
        >
          Tap can to remove
        </span>

        {/* 6 × 2 Interactive Pocket Grid aligned precisely to the moulded tray depressions */}
        <div
          className="absolute z-10 grid grid-cols-6 grid-rows-2 gap-x-[2.2%] gap-y-[6%]"
          style={{ inset: '10% 7.2% 10% 7.2%' }}
        >
          {mixSlots.map((slotFlavour, idx) => {
            const filledProduct = slotFlavour ? PRODUCT_MAP[slotFlavour] : null;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (slotFlavour) {
                    removeCanFromMixSlot(idx);
                    playClick();
                  }
                }}
                disabled={!slotFlavour}
                aria-label={
                  filledProduct
                    ? `Slot ${idx + 1}: ${filledProduct.name}. Click to remove.`
                    : `Slot ${idx + 1}: Empty`
                }
                className={`relative flex items-center justify-center rounded-[10px] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 ${
                  slotFlavour
                    ? 'cursor-pointer hover:scale-[1.06] active:scale-95'
                    : 'cursor-default'
                }`}
              >
                <AnimatePresence mode="popLayout">
                  {slotFlavour ? (
                    <motion.div
                      key={`${idx}-${slotFlavour}`}
                      initial={{ scale: 0.45, y: 18, opacity: 0 }}
                      animate={{ scale: 1, y: -2, opacity: 1 }}
                      exit={{ scale: 0.5, y: -10, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 380, damping: 23 }}
                      className="relative flex h-full w-full items-center justify-center"
                    >
                      {/* Recessed pocket ambient occlusion shadow */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-[3%] left-1/2 -translate-x-1/2 h-[14%] w-[68%] rounded-full"
                        style={{
                          background:
                            'radial-gradient(ellipse at center, rgba(44, 26, 10, 0.62) 0%, rgba(44, 26, 10, 0) 76%)',
                        }}
                      />
                      <MiniCanArt
                        flavour={slotFlavour}
                        size="sm"
                        fill
                        showShadow={false}
                        className="h-[92%] w-[92%]"
                      />
                    </motion.div>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="font-mono text-[9px] font-medium text-[#5C4124]/45 tabular-nums select-none"
                    >
                      {idx + 1}
                    </span>
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </div>
      </div>

      {/* Four Canonical 3D Miniature Flavour Selector Buttons */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {FLAVOUR_ORDER.map((flavourId) => {
          const item = PRODUCT_MAP[flavourId];
          return (
            <button
              key={flavourId}
              type="button"
              disabled={isComplete}
              onClick={() => handleSelectFlavour(flavourId)}
              aria-label={`Add one ${item.name} can to custom 12-pack`}
              className="group flex flex-col items-center rounded-xl py-2.5 px-1.5 cursor-pointer transition-all duration-150 disabled:opacity-45 disabled:cursor-not-allowed hover:-translate-y-0.5 active:scale-[0.97]"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.74)',
                border: `1px solid ${ink}14`,
              }}
            >
              <MiniCanArt
                flavour={flavourId}
                size="sm"
                showShadow
                className="transition-transform duration-150 group-hover:scale-105"
              />
              <span
                className="mt-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] truncate max-w-full"
                style={{ color: ink }}
              >
                {item.backgroundWord}
              </span>
            </button>
          );
        })}
      </div>

      {/* Utility Row: FILL THE REST AT RANDOM / EMPTY */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleRandomFill}
          disabled={isComplete}
          className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] py-2 px-2.5 rounded-lg cursor-pointer transition-opacity disabled:opacity-35 disabled:cursor-not-allowed hover:bg-black/5"
          style={{ color: ink }}
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Fill the rest at random</span>
        </button>

        <button
          type="button"
          onClick={handleEmpty}
          disabled={filledCount === 0}
          className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] py-2 px-2.5 rounded-lg cursor-pointer transition-opacity disabled:opacity-35 disabled:cursor-not-allowed hover:bg-black/5"
          style={{ color: inkMuted }}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Empty</span>
        </button>
      </div>

      {/* Add Mixed Pack Button (enabled only when all 12 slots are filled) */}
      <button
        type="button"
        disabled={!isComplete}
        onClick={handleAddMixedPack}
        className="mt-2.5 w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-semibold text-white cursor-pointer transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-105 active:scale-[0.98]"
        style={{
          backgroundColor: isComplete ? accentHex : `${ink}55`,
        }}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        <span>
          {isComplete
            ? `Add mixed 12-pack · ${formatEur(MIXED_PACK_PRICE_CENTS, false)}`
            : `Select ${CANS_PER_PACK - filledCount} more ${CANS_PER_PACK - filledCount === 1 ? 'can' : 'cans'} to complete`}
        </span>
      </button>
    </section>
  );
};
