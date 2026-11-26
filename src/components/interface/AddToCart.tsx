import React, { useState } from 'react';
import { Plus, Check } from 'lucide-react';
import { PRODUCT_MAP } from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { formatEur } from '../../lib/currency';
import { useCartStore } from '../../store/cartStore';
import { useExperienceStore } from '../../store/experienceStore';

export const AddToCart: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const addSinglePack = useCartStore((s) => s.addSinglePack);
  const openCart = useCartStore((s) => s.openCart);
  const { playCanDrop } = useAudio();

  const [justAdded, setJustAdded] = useState(false);
  const product = PRODUCT_MAP[displayedFlavour];
  const badgeColor = afterHoursActive ? product.night.liquidGlow : product.liquid;

  const handleAdd = () => {
    addSinglePack(product.id);
    playCanDrop();
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 650);
    openCart();
  };

  return (
    <div className="absolute bottom-[calc(max(12px,1.6vh)+env(safe-area-inset-bottom))] inset-x-[4.2vw] z-25 flex items-center justify-between md:inset-x-auto md:bottom-[3.6vh] md:right-[3.3vw] md:flex-col md:items-end gap-2">
      <div
        className="flex flex-col items-start md:items-end leading-tight"
        style={{
          color: '#FFFFFF',
          textShadow: '0 1px 10px rgba(10, 6, 12, 0.48)',
        }}
      >
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] opacity-90">
          12 × {product.volume} ML
        </span>
        <span className="font-display text-[22px] md:text-[28px] font-black tabular-nums leading-none mt-0.5">
          {formatEur(product.priceCents, false)}
        </span>
      </div>

      <button
        type="button"
        onClick={handleAdd}
        className="group inline-flex items-center gap-3 min-h-[48px] pl-5 pr-2 py-2 rounded-full bg-white text-[14px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        style={{
          color: product.ink,
          boxShadow: afterHoursActive
            ? `0 12px 30px rgba(0, 0, 0, 0.45), 0 0 0 1px ${badgeColor}44`
            : '0 10px 28px rgba(16, 8, 14, 0.22)',
        }}
      >
        <span>{justAdded ? 'Added to fridge' : 'Add a 12-pack'}</span>
        <span
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white transition-all duration-300 group-hover:rotate-90"
          style={{ backgroundColor: badgeColor }}
          aria-hidden="true"
        >
          {justAdded ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        </span>
      </button>
    </div>
  );
};
