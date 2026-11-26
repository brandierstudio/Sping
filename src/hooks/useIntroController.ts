import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { TabScreenBounds } from '../components/experience/CanLidRig';
import { preloadFlavourLabelArt } from '../components/experience/assetRegistry';
import { audioEngine } from './useAudio';
import { useReducedMotion } from './useReducedMotion';
import { useExperienceStore } from '../store/experienceStore';
import type { FlavourId } from '../types';

export interface IntroStageBridge {
  setPullProgress: (progress: number) => void;
  setLidAngles: (ringAngleRad: number, flapAngleRad: number) => void;
  setCameraReveal: (progress: number) => void;
  emitCrackFizz: () => void;
  selectIntroFlavour: (flavour: FlavourId) => void;
  commitFlavourAtomically: (flavour: FlavourId) => void;
  prepareHeroAboveWater: () => void;
  showHeroStage: () => void;
  startHeroEntryDrop: (callbacks: { onImpact: () => void; onSettled: () => void }) => void;
  cancelIntroAndRestoreIdle: () => void;
  resetLid: () => void;
  getTabScreenBounds: () => TabScreenBounds | null;
  isWebGLActive: () => boolean;
}

const SESSION_KEY = 'sprig:intro:v1';
const TAP_SLOP_PX = 6;
const DEG = Math.PI / 180;

function getPullThresholdPx(): number {
  if (typeof window === 'undefined') return 42;
  return Math.round(Math.min(44, Math.max(32, window.innerHeight * 0.052)));
}

function markIntroSessionDone() {
  try {
    window.sessionStorage.setItem(SESSION_KEY, 'done');
  } catch {
    // ignore private browsing storage errors
  }
}

interface UseIntroControllerOptions {
  introBridgeRef: React.MutableRefObject<IntroStageBridge | null>;
  heroHeadingRef: React.RefObject<HTMLHeadingElement | null>;
  overlayRef: React.RefObject<HTMLDivElement | null>;
  veilRef: React.RefObject<HTMLDivElement | null>;
  logoRef: React.RefObject<HTMLSpanElement | null>;
}

/**
 * Sprig V7.1 Interactive Can Opening & Quadrant-Flavour Controller:
 *  closed -> pulling -> opening -> pressureRelease -> heroReveal -> falling -> impact -> settling -> entered
 *
 * Guarantees:
 *  - Quadrant buttons select introSelectedFlavour without triggering hero flavour-switch animation
 *  - Pulling/tapping/activating the central lid or pull tab freezes selectedRef.current and commits
 *    THAT exact flavour atomically before hero reveal & single gravity drop into liquid
 *  - Synchronously unlocks AudioContext inside user gesture and plays preloaded commercial
 *    can-opening SFX synchronized precisely with pull-tab leverage & score fracture
 *  - Respects explicit SFX mute; independent of music ON/OFF toggle; zero autoplay
 */
export function useIntroController({
  introBridgeRef,
  heroHeadingRef,
  overlayRef,
  veilRef,
  logoRef,
}: UseIntroControllerOptions) {
  const introVisible = useExperienceStore((s) => s.introVisible);
  const introPhase = useExperienceStore((s) => s.introPhase);
  const introSelectedFlavour = useExperienceStore((s) => s.introSelectedFlavour);
  const introReplayToken = useExperienceStore((s) => s.introReplayToken);
  const setIntroPhase = useExperienceStore((s) => s.setIntroPhase);
  const setIntroVisible = useExperienceStore((s) => s.setIntroVisible);
  const setIntroSelectedFlavour = useExperienceStore((s) => s.setIntroSelectedFlavour);
  const setUiVisible = useExperienceStore((s) => s.setUiVisible);
  const reducedMotion = useReducedMotion();

  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const springRef = useRef<gsap.core.Tween | null>(null);
  const watchdogRef = useRef<number | null>(null);
  const committedRef = useRef(false);
  const finishedRef = useRef(false);
  const selectedRef = useRef<FlavourId>(useExperienceStore.getState().introSelectedFlavour);

  const dragRef = useRef<{
    id: number;
    x: number;
    y: number;
    maxMove: number;
    maxPull: number;
  } | null>(null);

  const animRef = useRef({
    ringRad: 0,
    flapRad: 0,
    cameraReveal: 0,
    veilOpacity: 0,
    logoOpacity: 1,
  });

  const [tabBounds, setTabBounds] = useState<TabScreenBounds | null>(null);

  // Preload offline can-opening commercial sound buffer silently on mount (no playback)
  useEffect(() => {
    audioEngine.preloadOpeningAssets();
  }, []);

  // Keep selectedRef synced with store when intro opens or replays
  useEffect(() => {
    if (!committedRef.current) {
      selectedRef.current = introSelectedFlavour;
    }
  }, [introSelectedFlavour]);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const syncImperativeVisuals = useCallback(() => {
    const a = animRef.current;
    const bridge = introBridgeRef.current;
    bridge?.setLidAngles(a.ringRad, a.flapRad);
    bridge?.setCameraReveal(a.cameraReveal);
    if (veilRef.current) {
      veilRef.current.style.opacity = String(a.veilOpacity);
    }
    if (logoRef.current) {
      logoRef.current.style.opacity = String(a.logoOpacity);
    }
  }, [introBridgeRef, logoRef, veilRef]);

  const selectIntroFlavour = useCallback(
    (flavour: FlavourId) => {
      if (committedRef.current) return;
      audioEngine.unlock();
      if (useExperienceStore.getState().soundEnabled) {
        audioEngine.playClick();
      }
      selectedRef.current = flavour;
      setIntroSelectedFlavour(flavour);
      introBridgeRef.current?.selectIntroFlavour(flavour);
      void preloadFlavourLabelArt(flavour);
    },
    [introBridgeRef, setIntroSelectedFlavour],
  );

  const finishIntro = useCallback(
    (wasSkipped: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;

      timelineRef.current?.kill();
      timelineRef.current = null;
      springRef.current?.kill();
      springRef.current = null;
      clearWatchdog();

      markIntroSessionDone();
      if (wasSkipped) {
        audioEngine.cancelActiveSfx();
        introBridgeRef.current?.commitFlavourAtomically(selectedRef.current);
        introBridgeRef.current?.cancelIntroAndRestoreIdle();
      }

      if (veilRef.current) veilRef.current.style.opacity = '0';
      if (overlayRef.current) overlayRef.current.style.opacity = '0';

      setIntroPhase('entered');
      setIntroVisible(false);
      setUiVisible(true);

      window.setTimeout(() => {
        heroHeadingRef.current?.focus({ preventScroll: true });
      }, 45);
    },
    [
      clearWatchdog,
      heroHeadingRef,
      introBridgeRef,
      overlayRef,
      setIntroPhase,
      setIntroVisible,
      setUiVisible,
      veilRef,
    ],
  );

  // Automatic bypass for prefers-reduced-motion if active when intro mounts/replays
  useEffect(() => {
    if (!introVisible) return;
    if (reducedMotion) {
      finishIntro(true);
    }
  }, [introVisible, reducedMotion, finishIntro]);

  // Initialize / reset lid pose & project real world-space pull tab bounds on mount & resize
  useEffect(() => {
    if (!introVisible || reducedMotion) return;

    committedRef.current = false;
    finishedRef.current = false;
    dragRef.current = null;
    selectedRef.current = useExperienceStore.getState().introSelectedFlavour;
    animRef.current = {
      ringRad: 0,
      flapRad: 0,
      cameraReveal: 0,
      veilOpacity: 0,
      logoOpacity: 1,
    };

    if (overlayRef.current) { overlayRef.current.style.opacity = '1'; overlayRef.current.style.visibility = 'visible'; }
    if (veilRef.current) { veilRef.current.style.opacity = '0'; veilRef.current.style.visibility = 'visible'; }
    if (logoRef.current) logoRef.current.style.opacity = '1';

    introBridgeRef.current?.resetLid();
    introBridgeRef.current?.selectIntroFlavour(selectedRef.current);

    const updateTabProjection = () => {
      const bridge = introBridgeRef.current;
      if (!bridge || !useExperienceStore.getState().isSceneReady) return;
      if (!bridge.isWebGLActive()) {
        finishIntro(true);
        return;
      }
      const rect = bridge.getTabScreenBounds();
      if (rect) {
        setTabBounds(rect);
      }
    };

    const unsubscribeReady = useExperienceStore.subscribe((state, previous) => {
      if (state.isSceneReady && !previous.isSceneReady) updateTabProjection();
    });
    const raf1 = requestAnimationFrame(updateTabProjection);
    const t1 = window.setTimeout(updateTabProjection, 160);
    window.addEventListener('resize', updateTabProjection);

    return () => {
      unsubscribeReady();
      cancelAnimationFrame(raf1);
      window.clearTimeout(t1);
      window.removeEventListener('resize', updateTabProjection);
    };
  }, [
    introVisible,
    introReplayToken,
    reducedMotion,
    introBridgeRef,
    finishIntro,
    logoRef,
    overlayRef,
    veilRef,
  ]);

  // Lock page scroll while intro is active & restore cleanly on exit
  useEffect(() => {
    if (!introVisible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [introVisible]);

  // Escape keyboard shortcut always bypasses immediately to canonical idle shop in the selected flavour
  useEffect(() => {
    if (!introVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishIntro(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [introVisible, finishIntro]);

  // Clean up GSAP / timers on unmount
  useEffect(() => {
    return () => {
      timelineRef.current?.kill();
      springRef.current?.kill();
      clearWatchdog();
    };
  }, [clearWatchdog]);

  const springBack = useCallback(() => {
    if (committedRef.current) return;
    springRef.current?.kill();
    setIntroPhase('closed');
    springRef.current = gsap.to(animRef.current, {
      ringRad: 0,
      flapRad: 0,
      duration: 0.3,
      ease: 'elastic.out(0.85, 0.55)',
      onUpdate: () => {
        introBridgeRef.current?.setLidAngles(animRef.current.ringRad, animRef.current.flapRad);
      },
    });
  }, [introBridgeRef, setIntroPhase]);

  const startOpening = useCallback(() => {
    if (committedRef.current) return;
    committedRef.current = true;

    // Freeze chosen quadrant flavour immediately so no subsequent tap can change it mid-entry
    const chosenFlavour = selectedRef.current;

    // Unlock AudioContext synchronously inside user gesture & schedule commercial can-opening sound
    // with sample-accurate synchronization (0.11s -> metallic click, 0.165s -> seal crack, 0.176s -> short fizz)
    audioEngine.unlock();
    if (useExperienceStore.getState().soundEnabled) {
      audioEngine.playCanOpen(0.11);
    }

    // Kill any conflicting spring-back before starting the single authoritative opening timeline
    springRef.current?.kill();
    springRef.current = null;
    timelineRef.current?.kill();
    timelineRef.current = null;

    clearWatchdog();
    watchdogRef.current = window.setTimeout(() => {
      // A missed animation callback must never leave the product poised above water.
      finishIntro(true);
    }, 5500);

    if (reducedMotion) {
      finishIntro(true);
      return;
    }

    // Commit chosen flavour atomically right away so lid fizz, hero stage, can label, liquid,
    // ice, botanicals, and lighting are 100% locked to the selected quadrant with zero flash
    introBridgeRef.current?.commitFlavourAtomically(chosenFlavour);

    const a = animRef.current;
    setIntroPhase('opening');

    const tl = gsap.timeline();
    timelineRef.current = tl;

    // 0.00 - 0.20s: Pull ring lifts around actual rivet stud (~68°), opposite nose presses scored panel
    tl.to(
      a,
      {
        ringRad: 68 * DEG,
        duration: 0.2,
        ease: 'power2.out',
        onUpdate: syncImperativeVisuals,
      },
      0,
    );

    // 0.14 - 0.32s: Scored teardrop flap breaks and folds INWARD into the dark cavity (~84°)
    tl.to(
      a,
      {
        flapRad: 84 * DEG,
        duration: 0.18,
        ease: 'power2.inOut',
        onUpdate: syncImperativeVisuals,
      },
      0.14,
    );

    // 0.20 - 0.52s: Synchronized carbonation mist burst; pull ring relaxes naturally toward lid
    tl.call(
      () => {
        setIntroPhase('pressureRelease');
        introBridgeRef.current?.emitCrackFizz();
      },
      undefined,
      0.2,
    );

    tl.to(
      a,
      {
        ringRad: 14 * DEG,
        duration: 0.24,
        ease: 'power2.inOut',
        onUpdate: syncImperativeVisuals,
      },
      0.28,
    );

    // 0.45s: Stage opened chosen-flavour hero can cleanly ABOVE water BEFORE revealing hero frame
    tl.call(
      () => {
        introBridgeRef.current?.prepareHeroAboveWater();
      },
      undefined,
      0.45,
    );

    // 0.50 - 0.92s: Matched quaternion pullback/tilt + soft optical mist dissolve reveals hero stage
    tl.to(
      a,
      {
        cameraReveal: 1,
        logoOpacity: 0,
        duration: 0.42,
        ease: 'power2.inOut',
        onStart: () => {
          setIntroPhase('heroReveal');
        },
        onUpdate: syncImperativeVisuals,
      },
      0.5,
    );

    tl.to(
      a,
      {
        veilOpacity: 0.94,
        duration: 0.24,
        ease: 'power2.in',
        onUpdate: syncImperativeVisuals,
      },
      0.62,
    );

    // 0.86s: Switch renderer cleanly to hero environment (chosen opened can poised ABOVE water)
    tl.call(
      () => {
        introBridgeRef.current?.showHeroStage();
      },
      undefined,
      0.86,
    );

    // 0.87 - 1.07s: Mist dissolves swiftly so visitor watches the chosen can drop downward once
    tl.to(
      a,
      {
        veilOpacity: 0,
        duration: 0.2,
        ease: 'power2.out',
        onUpdate: syncImperativeVisuals,
      },
      0.87,
    );

    // 0.95s: Release physical gravity downward drop; water splash syncs to actual rim-water impact
    tl.call(
      () => {
        setIntroPhase('falling');
        introBridgeRef.current?.startHeroEntryDrop({
          onImpact: () => {
            setIntroPhase('impact');
            window.setTimeout(() => {
              if (!finishedRef.current) {
                setIntroPhase('settling');
                setUiVisible(true);
              }
            }, 120);
          },
          onSettled: () => {
            finishIntro(false);
          },
        });
      },
      undefined,
      0.95,
    );
  }, [clearWatchdog, finishIntro, introBridgeRef, reducedMotion, setIntroPhase, setUiVisible, syncImperativeVisuals]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (committedRef.current || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) {
        return;
      }
      // Unlock AudioContext immediately on pointerdown for lowest latency on iOS/Android
      audioEngine.unlock();
      springRef.current?.kill();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      dragRef.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        maxMove: 0,
        maxPull: 0,
      };
      setIntroPhase('pulling');
    },
    [setIntroPhase],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (!d || d.id !== e.pointerId || committedRef.current) return;

      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.maxMove = Math.max(d.maxMove, Math.hypot(dx, dy));
      d.maxPull = Math.max(d.maxPull, -dy);

      const threshold = getPullThresholdPx();
      const pullProgress = Math.max(0, Math.min(1, -dy / (threshold * 1.15))) * 0.8;
      animRef.current.ringRad = 68 * DEG * pullProgress;
      animRef.current.flapRad =
        pullProgress > 0.66 ? 34 * DEG * ((pullProgress - 0.66) / 0.34) : 0;
      introBridgeRef.current?.setPullProgress(pullProgress);

      if (d.maxPull >= threshold) {
        dragRef.current = null;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
        startOpening();
      }
    },
    [introBridgeRef, startOpening],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (!d || d.id !== e.pointerId) return;
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
      if (committedRef.current) return;

      const threshold = getPullThresholdPx();
      if (d.maxPull >= threshold || d.maxMove < TAP_SLOP_PX) {
        startOpening();
      } else {
        springBack();
      }
    },
    [springBack, startOpening],
  );

  const handlePointerCancel = useCallback(() => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (!committedRef.current) {
      springBack();
    }
  }, [springBack]);

  // Keyboard Enter/Space activation only (pointer taps already commit via pointerUp — never double-trigger)
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (e.detail === 0) {
        startOpening();
      }
    },
    [startOpening],
  );

  // Tapping anywhere on the central circular aluminum lid guard also opens the chosen can cleanly
  const handleLidGuardClick = useCallback(() => {
    if (committedRef.current || dragRef.current) return;
    startOpening();
  }, [startOpening]);

  return {
    introVisible,
    introPhase,
    introSelectedFlavour,
    tabBounds,
    selectIntroFlavour,
    skipIntro: () => finishIntro(true),
    lidGuardClick: handleLidGuardClick,
    pullButtonHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancel,
      onLostPointerCapture: handlePointerCancel,
      onClick: handleClick,
    },
  };
}
