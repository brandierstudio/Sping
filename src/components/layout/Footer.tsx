import React from 'react';
import { RotateCcw } from 'lucide-react';
import { useAudio } from '../../hooks/useAudio';
import { useCartStore } from '../../store/cartStore';
import { useExperienceStore } from '../../store/experienceStore';

interface FooterProps {
  onReplayOpener: () => void;
}

/**
 * Simple, restrained, neutral brand footer matching V4 Section 9.
 * Includes in-page section links, Stockists/Bag triggers, an optional on-demand
 * 'Replay opener' control, and the explicit concept disclosure.
 */
export const Footer: React.FC<FooterProps> = ({ onReplayOpener }) => {
  const setActivePage = useExperienceStore((s) => s.setActivePage);
  const openCart = useCartStore((s) => s.openCart);
  const { playClick } = useAudio();

  const scrollTo = (id: string) => {
    playClick();
    setActivePage('experience');
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <footer className="relative z-10 w-full border-t border-[#1f171b]/10 bg-[#f6f3f0] text-[#1f171b] px-[4.2vw] md:px-[5vw] py-12 sm:py-16">
      <div className="mx-auto max-w-[1320px] flex flex-col gap-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <span className="font-display text-[28px] font-black tracking-[-0.03em] leading-none">
              sprig.
            </span>
            <p className="mt-2 text-[14px] text-[#55444b]">
              Sparkling botanical soda — concept experience
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px] font-medium text-[#3b2c32]"
          >
            <button
              type="button"
              onClick={() => scrollTo('flavours')}
              className="min-h-[44px] py-2 cursor-pointer hover:underline underline-offset-4"
            >
              Flavours
            </button>
            <button
              type="button"
              onClick={() => scrollTo('collection')}
              className="min-h-[44px] py-2 cursor-pointer hover:underline underline-offset-4"
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => scrollTo('catalog')}
              className="min-h-[44px] py-2 cursor-pointer hover:underline underline-offset-4"
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => {
                playClick();
                setActivePage('stockists');
              }}
              className="min-h-[44px] py-2 cursor-pointer hover:underline underline-offset-4"
            >
              Stockists
            </button>
            <button
              type="button"
              onClick={() => {
                playClick();
                openCart();
              }}
              className="min-h-[44px] py-2 cursor-pointer hover:underline underline-offset-4"
            >
              Bag
            </button>
            <button
              type="button"
              onClick={() => {
                playClick();
                onReplayOpener();
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-full text-[12.5px] font-mono uppercase tracking-[0.1em] border border-[#1f171b]/18 hover:bg-[#1f171b]/5 cursor-pointer transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Replay opener</span>
            </button>
          </nav>
        </div>

        <div className="pt-6 border-t border-[#1f171b]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-[#6a575f]">
          <p>Unofficial website redesign concept • Brandier Studio</p>
          <p className="font-mono text-[11px] tracking-[0.04em]">
            Interactive demo · Synthesized studio audio · Real-time WebGL optics
          </p>
        </div>
      </div>
    </footer>
  );
};
