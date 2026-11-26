import React, { useCallback, useEffect, useRef } from 'react';
import { CartDrawer } from './components/cart/CartDrawer';
import { Experience } from './components/experience/Experience';
import { AddToCart } from './components/interface/AddToCart';
import { BackgroundTypography } from './components/interface/BackgroundTypography';
import { FlavorDial } from './components/interface/FlavorDial';
import { FlavourSelector } from './components/interface/FlavourSelector';
import { Navbar } from './components/interface/Navbar';
import { ProductDescription } from './components/interface/ProductDescription';
import { ProductHeading } from './components/interface/ProductHeading';
import { ProductSpecifications } from './components/interface/ProductSpecifications';
import { StockistsOverlay } from './components/interface/StockistsOverlay';
import { UtilityControls } from './components/interface/UtilityControls';
import { CanOpening, type IntroStageBridge } from './components/intro/CanOpening';
import { Footer } from './components/layout/Footer';
import { CollectionShowcase } from './components/sections/CollectionShowcase';
import { ProductCatalog } from './components/sections/ProductCatalog';
import { setTheme } from './data/flavorArt';
import { FLAVOUR_ORDER, PRODUCT_MAP } from './data/products';
import { audioEngine, useAudio } from './hooks/useAudio';
import { useCartStore } from './store/cartStore';
import { useExperienceStore } from './store/experienceStore';

export default function App() {
  const activeFlavour = useExperienceStore((s) => s.activeFlavour);
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const autoRotateFlavours = useExperienceStore((s) => s.autoRotateFlavours);
  const activePage = useExperienceStore((s) => s.activePage);
  const isDraggingCan = useExperienceStore((s) => s.isDraggingCan);
  const introVisible = useExperienceStore((s) => s.introVisible);
  const setActiveFlavour = useExperienceStore((s) => s.setActiveFlavour);
  const triggerIntroReplay = useExperienceStore((s) => s.triggerIntroReplay);
  const isCartOpen = useCartStore((s) => s.isOpen);

  const bagButtonRef = useRef<HTMLButtonElement | null>(null);
  const heroHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const introBridgeRef = useRef<IntroStageBridge | null>(null);
  const mainShellRef = useRef<HTMLDivElement | null>(null);
  const { playClick } = useAudio();

  const product = PRODUCT_MAP[displayedFlavour];
  const bgBase = afterHoursActive ? product.night.background : product.background;

  // Sync CSS custom properties + data-flavor / data-mode attributes on document root
  useEffect(() => {
    setTheme(document.documentElement, displayedFlavour, afterHoursActive);
  }, [displayedFlavour, afterHoursActive]);

  // Mark background content inert while V4.1 Crack-to-Enter intro overlay is active
  useEffect(() => {
    const el = mainShellRef.current as (HTMLDivElement & { inert: boolean }) | null;
    if (!el) return;
    el.inert = introVisible;
  }, [introVisible]);

  // Auto-Rotate mode: cycle sequentially through the 4 flavour variants every 15 seconds
  // Resets cleanly on manual flavour selection and pauses during intro, cart, stockists, drag, or hidden tab
  useEffect(() => {
    if (
      !autoRotateFlavours ||
      introVisible ||
      isCartOpen ||
      activePage !== 'experience' ||
      isDraggingCan
    ) {
      return;
    }

    const AUTO_ROTATE_INTERVAL_MS = 15_000;
    let timerId: number | null = null;

    const scheduleNext = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (document.visibilityState === 'hidden') return;

      timerId = window.setTimeout(() => {
        const state = useExperienceStore.getState();
        if (
          !state.autoRotateFlavours ||
          state.introVisible ||
          state.activePage !== 'experience' ||
          state.isDraggingCan ||
          useCartStore.getState().isOpen ||
          document.visibilityState === 'hidden'
        ) {
          return;
        }
        if (state.isTransitioning) {
          scheduleNext();
          return;
        }
        const currentIdx = FLAVOUR_ORDER.indexOf(state.activeFlavour);
        const nextFlavour = FLAVOUR_ORDER[(currentIdx + 1) % FLAVOUR_ORDER.length];
        setActiveFlavour(nextFlavour);
      }, AUTO_ROTATE_INTERVAL_MS);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
      } else {
        scheduleNext();
      }
    };

    scheduleNext();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    autoRotateFlavours,
    activeFlavour,
    introVisible,
    isCartOpen,
    activePage,
    isDraggingCan,
    setActiveFlavour,
  ]);

  // Global keyboard shortcuts (1-4 switch flavours when cart & intro are closed)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCartOpen || introVisible) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < FLAVOUR_ORDER.length) {
        const next = FLAVOUR_ORDER[idx];
        if (next !== useExperienceStore.getState().activeFlavour) {
          playClick();
          setActiveFlavour(next);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCartOpen, introVisible, playClick, setActiveFlavour]);

  const handleReplayOpener = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    if (useExperienceStore.getState().afterHoursActive) {
      audioEngine.stopAfterHours();
      useExperienceStore.getState().setAfterHoursActive(false);
    }
    introBridgeRef.current?.resetLid();
    triggerIntroReplay();
  }, [triggerIntroReplay]);

  return (
    <div className="relative min-h-screen w-full">
      {/* Main scrollable application shell (marked inert while V4.1 intro dialog is active) */}
      <div ref={mainShellRef} className="relative w-full">
        {/* Section 1: Interactive 100dvh 3D Hero Stage */}
        <section
          id="flavours"
          aria-label="Interactive Sprig botanical soda showcase"
          className="hero-shell transition-colors duration-1000 ease-out"
          style={{
            backgroundColor: bgBase,
            backgroundImage: afterHoursActive
              ? `radial-gradient(ellipse 56% 52% at 50% 42%, ${product.night.spotColor}2C 0%, ${product.night.surfaceTint} 44%, ${product.night.background} 82%)`
              : `radial-gradient(circle at 50% 34%, rgba(255,255,255,0.68) 0%, ${product.background} 62%)`,
          }}
        >
          {/* Layer 1: Giant oversized editorial flavour word behind 3D can and liquid */}
          <BackgroundTypography />

          {/* Layer 10: Single-renderer interactive 3D Three.js stage + optical liquid transition */}
          <Experience introBridgeRef={introBridgeRef} />

          {/* Layer 20-25: Clean editorial HUD inside hero stage */}
          <Navbar bagButtonRef={bagButtonRef} />
          <ProductHeading headingRef={heroHeadingRef} />
          <ProductSpecifications />
          <FlavorDial />
          <UtilityControls />
          <ProductDescription />
          <FlavourSelector />
          <AddToCart />
        </section>

        {/* Section 2: Cohesive 4-Product Campaign Showcase */}
        <CollectionShowcase />

        {/* Section 3: Split-Panel Photoshoot Product Catalog */}
        <ProductCatalog />

        {/* Section 4: Simple Neutral Brand Footer with optional Replay Opener */}
        <Footer onReplayOpener={handleReplayOpener} />

        {/* Overlays (preserved 100%) */}
        <StockistsOverlay />
        <CartDrawer returnFocusRef={bagButtonRef} />
      </div>

      {/* V4.1 Interactive Can Opening ("Crack to Enter") Overlay — replaces old LoadingScreen */}
      <CanOpening introBridgeRef={introBridgeRef} heroHeadingRef={heroHeadingRef} />
    </div>
  );
}
