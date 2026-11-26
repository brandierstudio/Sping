import React from 'react';
import { Repeat, Volume2, VolumeX } from 'lucide-react';
import { flavorArt } from '../../data/flavorArt';
import { PRODUCT_MAP } from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { calculateCartTotals } from '../../lib/currency';
import { useCartStore } from '../../store/cartStore';
import { useExperienceStore } from '../../store/experienceStore';

interface NavbarProps {
  bagButtonRef: React.RefObject<HTMLButtonElement | null>;
}

export const Navbar: React.FC<NavbarProps> = ({ bagButtonRef }) => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const soundEnabled = useExperienceStore((s) => s.soundEnabled);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const afterHoursPending = useExperienceStore((s) => s.afterHoursPending);
  const afterHoursError = useExperienceStore((s) => s.afterHoursError);
  const autoRotateFlavours = useExperienceStore((s) => s.autoRotateFlavours);
  const toggleAutoRotateFlavours = useExperienceStore((s) => s.toggleAutoRotateFlavours);
  const activePage = useExperienceStore((s) => s.activePage);
  const setActivePage = useExperienceStore((s) => s.setActivePage);
  const items = useCartStore((s) => s.items);
  const openCart = useCartStore((s) => s.openCart);
  const { toggleSound, toggleAfterHours, playClick } = useAudio();

  const product = PRODUCT_MAP[displayedFlavour];
  const art = flavorArt[displayedFlavour];
  const ink = afterHoursActive ? product.night.ink : product.ink;
  const accentBadge = afterHoursActive ? product.night.liquidGlow : product.liquid;
  const { totalPacks } = calculateCartTotals(items);

  const scrollToSection = (sectionId: string) => {
    playClick();
    setActivePage('experience');
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header
      className="absolute inset-x-0 top-0 z-25 flex items-center justify-between gap-1.5 sm:gap-4 px-[3vw] sm:px-[4.2vw] pt-[max(10px,env(safe-area-inset-top))] md:px-[3.3vw] md:pt-[2.8vh] transition-colors duration-700"
      style={{ color: ink }}
    >
      {/* Left: Brand + Primary Navigation */}
      <div className="flex items-center gap-2 sm:gap-6 md:gap-8 min-w-0">
        <a
          href="#flavours"
          onClick={(e) => {
            e.preventDefault();
            scrollToSection('flavours');
          }}
          className="font-display text-[19px] sm:text-[24px] md:text-[28px] font-black tracking-[-0.03em] leading-none whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 rounded transition-colors duration-700"
          style={{ color: ink }}
          aria-label="sprig. home"
        >
          sprig.
        </a>

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-5 md:gap-6">
          <button
            type="button"
            onClick={() => scrollToSection('flavours')}
            className="hidden min-[440px]:inline-flex items-center text-[12px] sm:text-[13px] md:text-[14px] font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] py-2 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-4 rounded"
            style={{
              opacity: activePage === 'experience' ? 1 : 0.72,
              textDecoration: activePage === 'experience' ? 'underline' : 'none',
              textUnderlineOffset: '5px',
            }}
          >
            Flavours
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('collection')}
            className="hidden sm:inline-flex items-center text-[13px] md:text-[14px] font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] py-2 opacity-75 hover:opacity-100 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-4 rounded"
          >
            Collection
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('catalog')}
            className="hidden md:inline-flex items-center text-[14px] font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] py-2 opacity-75 hover:opacity-100 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-4 rounded"
          >
            Catalog
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              setActivePage(activePage === 'stockists' ? 'experience' : 'stockists');
            }}
            className="text-[11.5px] sm:text-[13px] md:text-[14px] font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] py-2 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-4 rounded"
            style={{
              opacity: activePage === 'stockists' ? 1 : 0.72,
              textDecoration: activePage === 'stockists' ? 'underline' : 'none',
              textUnderlineOffset: '5px',
            }}
          >
            Stockists
          </button>
        </nav>
      </div>

      {/* Right: Icon-Only Auto-Rotate 15s Toggle, SFX Speaker, Tactile ON/OFF Music Switch, and Bag */}
      <div className="relative flex items-center gap-1 sm:gap-2.5 md:gap-3 shrink-0">
        {/* 1. Compact icon-only 15-second flavour Auto-Rotate toggle */}
        <button
          type="button"
          className="nav-sfx"
          aria-pressed={autoRotateFlavours}
          aria-label={
            autoRotateFlavours
              ? 'Disable 15-second flavour auto-rotate'
              : 'Enable 15-second flavour auto-rotate'
          }
          title={
            autoRotateFlavours
              ? 'Auto-rotate on (15s cycle)'
              : 'Auto-rotate flavours every 15s'
          }
          onClick={() => {
            playClick();
            toggleAutoRotateFlavours();
          }}
          style={{
            color: autoRotateFlavours ? '#FFFFFF' : ink,
            backgroundColor: autoRotateFlavours
              ? accentBadge
              : afterHoursActive
                ? 'rgba(28, 22, 26, 0.74)'
                : 'rgba(255, 255, 255, 0.76)',
            borderColor: autoRotateFlavours
              ? accentBadge
              : afterHoursActive
                ? 'rgba(255,255,255,0.22)'
                : `${product.ink}1C`,
            boxShadow: autoRotateFlavours
              ? `0 6px 18px ${accentBadge}4D`
              : '0 4px 14px rgba(18, 10, 16, 0.06)',
          }}
        >
          <Repeat
            className={`h-[16px] w-[16px] sm:h-[17px] sm:w-[17px] shrink-0 ${
              autoRotateFlavours ? 'animate-pulse' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {/* 2. Compact circular interaction SFX speaker/mute button */}
        <button
          type="button"
          className="nav-sfx"
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Mute interaction sounds' : 'Enable interaction sounds'}
          title={soundEnabled ? 'Sound effects on' : 'Sound effects muted'}
          onClick={toggleSound}
          style={{
            color: ink,
            backgroundColor: afterHoursActive
              ? 'rgba(28, 22, 26, 0.74)'
              : 'rgba(255, 255, 255, 0.76)',
            borderColor: afterHoursActive ? 'rgba(255,255,255,0.22)' : `${product.ink}1C`,
          }}
        >
          {soundEnabled ? (
            <Volume2 className="h-[16px] w-[16px] sm:h-[17px] sm:w-[17px] shrink-0" aria-hidden="true" />
          ) : (
            <VolumeX className="h-[16px] w-[16px] sm:h-[17px] sm:w-[17px] shrink-0 opacity-65" aria-hidden="true" />
          )}
        </button>

        {/* 3. Distinct compact tactile translucent ON/OFF music switch */}
        <button
          type="button"
          role="switch"
          aria-checked={afterHoursActive}
          aria-busy={afterHoursPending}
          disabled={afterHoursPending}
          data-on={afterHoursActive ? 'true' : 'false'}
          className="nav-music-switch"
          aria-label={
            afterHoursActive
              ? `Flavour music on (${art.bpm} BPM ${art.genre}). Switch off`
              : 'Flavour music off. Switch on'
          }
          title={afterHoursActive ? `${art.bpm} BPM · ${art.genre}` : 'Flavour music ON/OFF'}
          onClick={() => void toggleAfterHours()}
          style={
            {
              '--switch-accent': accentBadge,
              '--switch-ink': ink,
              '--switch-bg': afterHoursActive
                ? 'rgba(26, 20, 26, 0.82)'
                : 'rgba(255, 255, 255, 0.74)',
              '--switch-border': afterHoursActive
                ? 'rgba(255, 255, 255, 0.24)'
                : `${product.ink}22`,
            } as React.CSSProperties
          }
        >
          <span className="nav-music-switch__track" aria-hidden="true">
            <span className="nav-music-switch__label">
              {afterHoursActive ? 'ON' : 'OFF'}
            </span>
            <span className="nav-music-switch__thumb" />
          </span>
        </button>

        {/* 4. Bag / Fridge Drawer Trigger */}
        <button
          ref={bagButtonRef}
          type="button"
          onClick={() => {
            playClick();
            openCart();
          }}
          aria-label={`Open your fridge bag, ${totalPacks} ${totalPacks === 1 ? 'pack' : 'packs'} in bag`}
          className="inline-flex items-center gap-1 sm:gap-2 min-h-[44px] px-2 sm:px-3.5 py-2 rounded-full text-[11.5px] sm:text-[13px] md:text-[14px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4"
          style={{
            backgroundColor: afterHoursActive
              ? 'rgba(28, 22, 26, 0.78)'
              : 'rgba(255, 255, 255, 0.8)',
            border: `1px solid ${afterHoursActive ? 'rgba(255,255,255,0.22)' : `${product.ink}1C`}`,
            color: ink,
            backdropFilter: 'blur(10px)',
          }}
        >
          <span>Bag</span>
          <span
            className="inline-flex items-center justify-center min-w-[21px] h-[21px] px-1.5 rounded-full text-[11px] font-mono font-semibold tabular-nums text-white transition-colors duration-500"
            style={{ backgroundColor: accentBadge }}
          >
            {totalPacks}
          </span>
        </button>

        {afterHoursError && (
          <span
            role="status"
            className="absolute right-0 top-[calc(100%+6px)] z-30 max-w-[210px] rounded-lg px-2.5 py-1 text-right text-[10px] font-mono leading-snug shadow-lg"
            style={{
              backgroundColor: 'rgba(20, 14, 18, 0.88)',
              color: '#FFE5EC',
            }}
          >
            {afterHoursError}
          </span>
        )}
      </div>
    </header>
  );
};
