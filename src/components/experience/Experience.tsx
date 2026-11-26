import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import * as THREE from 'three';
import { flavorArt } from '../../data/flavorArt';
import { FLAVOUR_ORDER, PRODUCT_MAP } from '../../data/products';
import { audioEngine, createEmptyMusicBands } from '../../hooks/useAudio';
import { detectDevicePerformance } from '../../hooks/useDevicePerformance';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { CAN_PHYSICS_DEFAULTS } from '../../lib/animation';
import { disposeScene } from '../../lib/disposeScene';
import { useCartStore } from '../../store/cartStore';
import { useExperienceStore } from '../../store/experienceStore';
import type { FlavourId } from '../../types';
import type { IntroStageBridge } from '../../hooks/useIntroController';
import { INTRO_BOTANICAL_CUTOUT_URLS, preloadAllLabelArt, preloadFlavourLabelArt } from './assetRegistry';
import { CAN_BODY_RADIUS, CAN_LID_DECK_Y_OFFSET, createCanLidRig, type CanLidRig } from './CanLidRig';
import { bakeCanonicalCanThumbnails } from './canonicalCanThumbnails';
import { loadPackshots, savePackshot } from './packshotCache';
import {
  createCanPhysicsState,
  detectEntryImpact,
  prepareEntryAboveWater,
  releaseEntryDrop,
  REST_CAN_Y,
  restoreCanonicalIdlePose,
  stepCanPhysics,
} from './CanPhysics';
import { createFloatingBotanicals, type FloatingBotanicalsSystem } from './FloatingBotanicals';
import { createIceCubes, type IceCubesSystem } from './IceCubes';
import { createLiquidSystem, type LiquidSystem } from './LiquidSurface';
import { LiquidTransition, type LiquidCurtainController } from './LiquidTransition';
import { invalidateLabelTextureCache } from './proceduralTextures';
import { createSceneLighting, type SceneLightingRig } from './SceneLighting';
import { createSodaCan, type SodaCanRig } from './SodaCan';
import { createSplashParticles, type SplashParticleSystem } from './SplashParticles';
import { createUnderwaterBubbles, type UnderwaterBubblesSystem } from './UnderwaterBubbles';
import { WebGLFallback } from './WebGLFallback';

const _contactPt = new THREE.Vector3();

function createIntroEnvironmentFade(groups: THREE.Group[]) {
  const uniform = { value: 1 };
  const materials = new Map<THREE.Material, { opacity: number; transparent: boolean; depthWrite: boolean; shader: boolean }>();
  for (const group of groups) group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.material) return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (materials.has(mat)) continue;
      const shader = mat instanceof THREE.ShaderMaterial && mat.fragmentShader.includes('gl_FragColor');
      materials.set(mat, { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite, shader });
      if (shader && mat instanceof THREE.ShaderMaterial) {
        mat.uniforms.uSprigEntryFade = uniform;
        const end = mat.fragmentShader.lastIndexOf('}');
        mat.fragmentShader = 'uniform float uSprigEntryFade;\n' + mat.fragmentShader.slice(0, end) +
          '\n gl_FragColor.a *= uSprigEntryFade;\n' + mat.fragmentShader.slice(end);
        mat.needsUpdate = true;
      }
    }
  });
  let previous = -1;
  return (value: number) => {
    const alpha = THREE.MathUtils.clamp(value, 0, 1);
    if (Math.abs(previous - alpha) < 0.0001) return;
    previous = alpha;
    uniform.value = alpha;
    for (const group of groups) group.visible = alpha > 0.001;
    for (const [mat, original] of materials) {
      if (original.shader) continue;
      mat.opacity = original.opacity * alpha;
      const transparent = original.transparent || alpha < 0.9999;
      if (mat.transparent !== transparent) { mat.transparent = transparent; mat.needsUpdate = true; }
      mat.depthWrite = original.depthWrite && alpha >= 0.9999;
    }
  };
}

function shortestAngleTo(current: number, target: number): number {
  const twoPi = Math.PI * 2;
  let diff = ((target - current) % twoPi + twoPi) % twoPi;
  if (diff > Math.PI) diff -= twoPi;
  return current + diff;
}

interface ExperienceProps {
  introBridgeRef: React.MutableRefObject<IntroStageBridge | null>;
}

export const Experience: React.FC<ExperienceProps> = ({ introBridgeRef }) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const introBackdropRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState<boolean>(false);
  const [showingLidCanvas, setShowingLidCanvas] = useState<boolean>(
    () => useExperienceStore.getState().introVisible,
  );

  const activeFlavour = useExperienceStore((s) => s.activeFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const inspectBack = useExperienceStore((s) => s.inspectBack);
  const autoSpin = useExperienceStore((s) => s.autoSpin);
  const isCartOpen = useCartStore((s) => s.isOpen);
  const reducedMotion = useReducedMotion();

  const curtainRef = useRef<LiquidCurtainController>({
    progress: 0,
    flavour: activeFlavour,
    active: false,
  });

  // Mutable engine refs to keep React state completely decoupled from the 60fps loop
  const engineRef = useRef<{
    canRig: SodaCanRig | null;
    lidRig: CanLidRig | null;
    liquid: LiquidSystem | null;
    splash: SplashParticleSystem | null;
    bubbles: UnderwaterBubblesSystem | null;
    botanicals: FloatingBotanicalsSystem | null;
    iceCubes: IceCubesSystem | null;
    lighting: SceneLightingRig | null;
    physics: ReturnType<typeof createCanPhysicsState>;
    waterLevel: number;
    maxAnisotropy: number;
    timeline: gsap.core.Timeline | null;
    nightTween: gsap.core.Tween | null;
    nightMood: { value: number };
    queuedFlavour: FlavourId | null;
    currentRenderedFlavour: FlavourId;
    reducedMotion: boolean;
    isCartOpen: boolean;
    afterHoursActive: boolean;
    inspectBack: boolean;
    autoSpin: boolean;
    plungeArmed: boolean;
    prevBottomDelta: number;
    lidShowMode: boolean;
    introRevealProgress: number;
    heroCamera: THREE.PerspectiveCamera | null;
    entryCallbacks: { onImpact: () => void; onSettled: () => void } | null;
    viewW: number;
    viewH: number;
    webglReady: boolean;
  }>({
    canRig: null,
    lidRig: null,
    liquid: null,
    splash: null,
    bubbles: null,
    botanicals: null,
    iceCubes: null,
    lighting: null,
    physics: createCanPhysicsState(),
    waterLevel: -0.42,
    maxAnisotropy: 8,
    timeline: null,
    nightTween: null,
    nightMood: { value: 0 },
    queuedFlavour: null,
    currentRenderedFlavour: activeFlavour,
    reducedMotion,
    isCartOpen,
    afterHoursActive,
    inspectBack,
    autoSpin,
    plungeArmed: false,
    prevBottomDelta: 2.0,
    lidShowMode: useExperienceStore.getState().introVisible,
    introRevealProgress: useExperienceStore.getState().introVisible ? 0 : 1,
    heroCamera: null,
    entryCallbacks: null,
    viewW: typeof window !== 'undefined' ? window.innerWidth : 1280,
    viewH: typeof window !== 'undefined' ? window.innerHeight : 800,
    webglReady: false,
  });

  useEffect(() => {
    engineRef.current.reducedMotion = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    engineRef.current.isCartOpen = isCartOpen;
    audioEngine.setCartDucking(isCartOpen);
  }, [isCartOpen]);

  useEffect(() => {
    engineRef.current.inspectBack = inspectBack;
  }, [inspectBack]);

  useEffect(() => {
    engineRef.current.autoSpin = autoSpin;
  }, [autoSpin]);

  // Smooth 1.1s GSAP atmosphere transition between daylight studio & per-flavour After Hours bar lighting
  useEffect(() => {
    const eng = engineRef.current;
    eng.afterHoursActive = afterHoursActive;
    eng.nightTween?.kill();
    eng.nightTween = gsap.to(eng.nightMood, {
      value: afterHoursActive ? 1 : 0,
      duration: eng.reducedMotion ? 0.25 : 1.1,
      ease: 'power2.inOut',
    });
  }, [afterHoursActive]);

  const firePlungeImpact = useCallback(
    (impactX: number, impactZ: number, tiltZ: number, speedScale = 1) => {
      const eng = engineRef.current;
      const soundOn = useExperienceStore.getState().soundEnabled;
      const s = THREE.MathUtils.clamp(speedScale, 0.72, 1.35);
      useExperienceStore.getState().setTransitionStage('impact');

      const biasX = tiltZ < 0 ? 0.92 : -0.92;
      eng.liquid?.triggerImpact(impactX, impactZ, 1.42 * s);
      eng.splash?.spawnSplash(impactX, eng.waterLevel + 0.04, impactZ, 1.28 * s, biasX, 0.35);
      eng.bubbles?.setIntensity(1.12);
      eng.botanicals?.triggerScatter(1.06 * s);
      eng.iceCubes?.triggerScatter(1.1 * s);
      if (soundOn) {
        audioEngine.playSplash(1.02 * s);
        window.setTimeout(() => {
          if (useExperienceStore.getState().soundEnabled) {
            audioEngine.playIceClink(0.68);
          }
        }, 90);
      }
    },
    [],
  );

  // Expose V5 single-renderer interactive can opener handoff methods via introBridgeRef
  useEffect(() => {
    const syncCanTransformFromPhysics = () => {
      const eng = engineRef.current;
      if (!eng.canRig) return;
      const p = eng.physics;
      eng.canRig.group.position.set(p.posX, p.posY, p.posZ);
      eng.canRig.group.rotation.set(p.rotX, p.rotY, p.rotZ);
      eng.canRig.danceOffsetGroup.position.set(0, 0, 0);
      eng.canRig.danceOffsetGroup.rotation.set(0, 0, 0);
      eng.canRig.spinGroup.rotation.y = 0;
      eng.canRig.group.updateMatrixWorld(true);
    };

    const bridge: IntroStageBridge = {
      setPullProgress: (progress) => {
        engineRef.current.lidRig?.setPullProgress(progress);
      },
      setLidAngles: (ringAngleRad, flapAngleRad) => {
        engineRef.current.lidRig?.setAngles(ringAngleRad, flapAngleRad);
      },
      setCameraReveal: (progress) => {
        engineRef.current.introRevealProgress = progress;
        engineRef.current.lidRig?.setCameraReveal(progress);
        if (introBackdropRef.current) {
          introBackdropRef.current.style.opacity = String(1 - THREE.MathUtils.smoothstep(progress, 0, 1));
        }
      },
      emitCrackFizz: () => {
        const eng = engineRef.current;
        const prod = PRODUCT_MAP[eng.currentRenderedFlavour];
        eng.lidRig?.emitShortFizz(prod.liquid);
      },
      selectIntroFlavour: (flavour) => {
        const eng = engineRef.current;
        eng.canRig?.setFlavour(flavour, eng.maxAnisotropy);
        eng.lidRig?.setFlavour(flavour, eng.maxAnisotropy);
        eng.lidRig?.setSelectedQuadrant(flavour);
      },
      commitFlavourAtomically: (flavour) => {
        const eng = engineRef.current;
        // Set currentRenderedFlavour FIRST so the activeFlavour useEffect never triggers runFlavourTransition
        eng.currentRenderedFlavour = flavour;
        eng.canRig?.setFlavour(flavour, eng.maxAnisotropy);
        eng.lidRig?.setFlavour(flavour, eng.maxAnisotropy);
        eng.lidRig?.setSelectedQuadrant(flavour);
        eng.liquid?.setTargetFlavour(flavour, true);
        eng.splash?.setFlavour(flavour);
        eng.bubbles?.setTargetFlavour(flavour);
        eng.botanicals?.setFlavour(flavour);
        eng.iceCubes?.setTargetFlavour(flavour);
        eng.lighting?.setTargetFlavour(flavour);

        const store = useExperienceStore.getState();
        store.setIntroSelectedFlavour(flavour);
        store.setActiveFlavour(flavour);
        store.setDisplayedFlavour(flavour);
      },
      prepareHeroAboveWater: () => {
        const eng = engineRef.current;
        // Physics is poised; the visible shared can stays on its continuous camera path.
        prepareEntryAboveWater(eng.physics);
        if (!eng.lidShowMode) syncCanTransformFromPhysics();
      },
      showHeroStage: () => {
        const eng = engineRef.current;
        eng.lidShowMode = false;
        setShowingLidCanvas(false);
      },
      startHeroEntryDrop: (callbacks) => {
        const eng = engineRef.current;
        eng.introRevealProgress = 1;
        eng.lidRig?.setCameraReveal(1);
        eng.liquid?.invalidateOptics();
        eng.lidShowMode = false;
        setShowingLidCanvas(false);

        if (eng.reducedMotion) {
          eng.entryCallbacks = null;
          restoreCanonicalIdlePose(eng.physics);
          eng.canRig?.setLidOpened(true);
          syncCanTransformFromPhysics();
          useExperienceStore.getState().setUiVisible(true);
          callbacks.onSettled();
          return;
        }

        // Ensure can starts cleanly above water with accurate initial bottom-rim clearance
        if (eng.physics.entryPhase !== 'poised') {
          eng.canRig?.setLidOpened(true);
          prepareEntryAboveWater(eng.physics);
        }
        syncCanTransformFromPhysics();

        let initialDist = 1.6;
        if (eng.canRig) {
          eng.canRig.getLowestRimWorldPoint(_contactPt);
          initialDist = Math.max(0.15, _contactPt.y - eng.waterLevel);
        }
        eng.entryCallbacks = callbacks;
        releaseEntryDrop(eng.physics, initialDist);
      },
      cancelIntroAndRestoreIdle: () => {
        const eng = engineRef.current;
        eng.introRevealProgress = 1;
        eng.lidRig?.setCameraReveal(1);
        eng.entryCallbacks = null;
        eng.lidShowMode = false;
        setShowingLidCanvas(false);
        eng.plungeArmed = false;
        restoreCanonicalIdlePose(eng.physics);
        eng.canRig?.setLidOpened(false);
        syncCanTransformFromPhysics();
      },
      resetLid: () => {
        const eng = engineRef.current;
        eng.timeline?.kill();
        eng.timeline = null;
        eng.queuedFlavour = null;
        eng.plungeArmed = false;
        curtainRef.current.active = false;
        curtainRef.current.progress = 0;
        const st = useExperienceStore.getState();
        st.setPendingFlavour(null);
        st.setTransitionStage('idle');
        st.setIsTransitioning(false);
        eng.entryCallbacks = null;
        eng.plungeArmed = false;
        eng.lidRig?.setFlavour(eng.currentRenderedFlavour, eng.maxAnisotropy);
        eng.lidRig?.reset();
        eng.introRevealProgress = 0;
        eng.liquid?.invalidateOptics();
        curtainRef.current.sceneFrame = undefined;
        eng.lidShowMode = true;
        setShowingLidCanvas(true);
        if (introBackdropRef.current) {
          introBackdropRef.current.style.opacity = '1';
        }
        prepareEntryAboveWater(eng.physics);
        syncCanTransformFromPhysics();
      },
      getTabScreenBounds: () => {
        const eng = engineRef.current;
        if (!eng.lidRig || !eng.webglReady) return null;
        return eng.lidRig.projectTabBounds(eng.viewW, eng.viewH, eng.heroCamera ?? undefined);
      },
      isWebGLActive: () => engineRef.current.webglReady,
    };

    introBridgeRef.current = bridge;
    return () => {
      if (introBridgeRef.current === bridge) {
        introBridgeRef.current = null;
      }
    };
  }, [introBridgeRef]);

  // Interrupt-safe GSAP Flavour Transition State Machine
  const runFlavourTransition = useCallback(
    (targetFlavour: FlavourId) => {
      const eng = engineRef.current;
      const store = useExperienceStore.getState();

      if (store.introVisible) return;
      if (targetFlavour === eng.currentRenderedFlavour && !store.isTransitioning) {
        return;
      }

      if (eng.timeline || eng.entryCallbacks) {
        eng.queuedFlavour = targetFlavour;
        store.setPendingFlavour(targetFlavour);
        return;
      }

      // Reduced-motion direct transition without heavy plunge
      if (eng.reducedMotion || !eng.webglReady) {
        restoreCanonicalIdlePose(eng.physics);
        eng.currentRenderedFlavour = targetFlavour;
        eng.canRig?.setFlavour(targetFlavour, eng.maxAnisotropy);
        eng.canRig?.setLidOpened(false);
        eng.lidRig?.setFlavour(targetFlavour, eng.maxAnisotropy);
        eng.liquid?.setTargetFlavour(targetFlavour);
        eng.splash?.setFlavour(targetFlavour);
        eng.bubbles?.setTargetFlavour(targetFlavour);
        eng.botanicals?.setFlavour(targetFlavour);
        eng.iceCubes?.setTargetFlavour(targetFlavour);
        eng.lighting?.setTargetFlavour(targetFlavour);
        store.setDisplayedFlavour(targetFlavour);
        store.setTransitionStage('idle');
        store.setIsTransitioning(false);
        store.setUiVisible(true);
        // Crossfade After Hours track ONLY if After Hours is active
        void audioEngine.switchAfterHoursFlavour(targetFlavour);
        return;
      }

      store.setIsTransitioning(true);
      store.setTransitionStage('submergeOldProduct');
      store.setUiVisible(false);

      const soundOn = () => useExperienceStore.getState().soundEnabled;

      curtainRef.current.flavour = targetFlavour;
      curtainRef.current.active = true;
      curtainRef.current.progress = 0;

      restoreCanonicalIdlePose(eng.physics);
      store.setIsDraggingCan(false);
      eng.physics.transitionActive = true;
      eng.physics.transitionY = 0;
      eng.physics.transitionRotZ = 0;
      eng.physics.transitionRotX = 0;
      eng.physics.transitionRotY = 0;
      eng.plungeArmed = false;
      eng.prevBottomDelta = 2.0;

      // The curtain owns only the outgoing pose and overlay. The incoming product uses
      // the exact same gravity / contact / buoyancy controller as the intro.
      const tl = gsap.timeline({ paused: true });
      eng.timeline = tl;
      const finish = (recover = false) => {
        if (eng.timeline !== tl) return;
        eng.timeline = null;
        tl.kill();
        eng.entryCallbacks = null;
        eng.plungeArmed = false;
        curtainRef.current.active = false;
        curtainRef.current.progress = 0;
        eng.bubbles?.setIntensity(0);
        if (recover || eng.physics.entryPhase !== 'none') restoreCanonicalIdlePose(eng.physics);
        eng.physics.transitionActive = false;
        eng.physics.transitionY = 0;
        eng.physics.transitionRotX = 0;
        eng.physics.transitionRotY = 0;
        eng.physics.transitionRotZ = 0;
        const st = useExperienceStore.getState();
        eng.queuedFlavour = null;
        st.setPendingFlavour(null);
        st.setTransitionStage('idle');
        st.setIsTransitioning(false);
        st.setUiVisible(true);
        if (!st.introVisible && st.activeFlavour !== eng.currentRenderedFlavour) {
          runFlavourTransition(st.activeFlavour);
        }
      };

      // Sink the outgoing can, then rise into a fully occluding, refractive liquid cover.
      tl.to(eng.physics, {
        transitionY: -1.75, transitionRotZ: 0.16, duration: 0.26, ease: 'power2.in',
        onStart: () => {
          eng.liquid?.triggerImpact(0, 0, 0.58);
          eng.bubbles?.setIntensity(0.8);
          if (soundOn()) audioEngine.playBubbles(0.65);
        },
      }, 0);
      tl.to(curtainRef.current, {
        progress: 1, duration: 0.62, ease: 'power2.inOut',
        onStart: () => {
          useExperienceStore.getState().setTransitionStage('liquidCover');
          if (soundOn()) audioEngine.playLiquidCover();
        },
      }, 0.12);

      // Commit only under complete cover; set the incoming pose before revealing it.
      tl.call(() => {
        if (eng.timeline !== tl) return;
        useExperienceStore.getState().setTransitionStage('switchTheme');
        eng.currentRenderedFlavour = targetFlavour;
        eng.canRig?.setFlavour(targetFlavour, eng.maxAnisotropy);
        eng.canRig?.setLidOpened(false);
        eng.lidRig?.setFlavour(targetFlavour, eng.maxAnisotropy);
        eng.liquid?.setTargetFlavour(targetFlavour);
        eng.splash?.setFlavour(targetFlavour);
        eng.bubbles?.setTargetFlavour(targetFlavour);
        eng.botanicals?.setFlavour(targetFlavour);
        eng.iceCubes?.setTargetFlavour(targetFlavour);
        eng.lighting?.setTargetFlavour(targetFlavour);
        useExperienceStore.getState().setDisplayedFlavour(targetFlavour);
        void audioEngine.switchAfterHoursFlavour(targetFlavour);
        prepareEntryAboveWater(eng.physics);
        eng.physics.rotZ = -0.32;
        eng.physics.rotY = -0.42;
        eng.plungeArmed = false;
        if (eng.canRig) {
          const p = eng.physics;
          eng.canRig.group.position.set(p.posX, p.posY, p.posZ);
          eng.canRig.group.rotation.set(p.rotX, p.rotY, p.rotZ);
          eng.canRig.group.updateMatrixWorld(true);
        }
      }, undefined, 0.79);
      tl.to(curtainRef.current, {
        progress: 0, duration: 0.64, ease: 'power2.inOut',
        onStart: () => useExperienceStore.getState().setTransitionStage('revealNewProduct'),
      }, 0.90);
      tl.call(() => {
        if (eng.timeline !== tl) return;
        curtainRef.current.active = false;
        let clearance = 1.35;
        if (eng.canRig) {
          eng.canRig.getLowestRimWorldPoint(_contactPt);
          clearance = Math.max(0.05, _contactPt.y - eng.waterLevel);
        }
        eng.entryCallbacks = {
          onImpact: () => {
            if (eng.timeline !== tl) return;
            useExperienceStore.getState().setTransitionStage('settle');
            useExperienceStore.getState().setUiVisible(true);
          },
          onSettled: () => finish(),
        };
        releaseEntryDrop(eng.physics, clearance);
      }, undefined, 1.57);
      // A missed RAF/impact or hidden-tab resume must not leave a locked selector or can.
      tl.call(() => finish(true), undefined, 5.2);
      tl.play();
    },
    [firePlungeImpact],
  );

  // Trigger transition whenever activeFlavour changes
  useEffect(() => {
    if (activeFlavour !== engineRef.current.currentRenderedFlavour || engineRef.current.timeline) {
      runFlavourTransition(activeFlavour);
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('flavour', activeFlavour);
      window.history.replaceState({}, '', url.toString());
    }
  }, [activeFlavour, runFlavourTransition]);

  // Mount single shared Three.js WebGLRenderer once in dedicated ref container
  useEffect(() => {
    const initialize = () => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const perf = detectDevicePerformance();
    useExperienceStore.getState().setQualityTier(perf.tier);
    const initialLabelReady = preloadFlavourLabelArt(useExperienceStore.getState().activeFlavour);

    const bypassIntroOnWebGLFailure = () => {
      engineRef.current.webglReady = false;
      engineRef.current.lidShowMode = false;
      setShowingLidCanvas(false);
      setWebglFailed(true);
      const eng = engineRef.current;
      eng.timeline?.kill();
      eng.timeline = null;
      eng.entryCallbacks = null;
      eng.plungeArmed = false;
      eng.queuedFlavour = null;
      restoreCanonicalIdlePose(eng.physics);
      curtainRef.current.active = false;
      curtainRef.current.progress = 0;
      const st = useExperienceStore.getState();
      st.setIsTransitioning(false);
      st.setPendingFlavour(null);
      st.setTransitionStage('idle');
      st.setIsDraggingCan(false);
      st.setDisplayedFlavour(st.activeFlavour);
      st.setUiVisible(true);
      st.setSceneReady(true);
      if (st.introVisible) {
        st.setIntroPhase('entered');
        st.setIntroVisible(false);
        st.setUiVisible(true);
      }
    };

    if (!perf.webglSupported) {
      bypassIntroOnWebGLFailure();
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !perf.isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      bypassIntroOnWebGLFailure();
      return;
    }

    engineRef.current.webglReady = true;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    const resolutionFor = (w: number, h: number) => Math.min(perf.maxDpr, Math.sqrt((perf.isMobile ? 1250000 : 2300000) / Math.max(1, w * h)));
    let renderDpr = resolutionFor(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
    renderer.setPixelRatio(renderDpr);
    renderer.setSize(
      mount.clientWidth || window.innerWidth,
      mount.clientHeight || window.innerHeight,
      false,
    );
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = !perf.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const domElement = renderer.domElement;
    domElement.style.width = '100%';
    domElement.style.height = '100%';
    domElement.style.display = 'block';
    // Allow natural vertical page scrolling on touch screens outside direct can drags
    domElement.style.touchAction = 'pan-y';
    mount.appendChild(domElement);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    engineRef.current.maxAnisotropy = maxAnisotropy;

    const scene = new THREE.Scene();

    let viewW = mount.clientWidth || window.innerWidth;
    let viewH = mount.clientHeight || window.innerHeight;
    engineRef.current.viewW = viewW;
    engineRef.current.viewH = viewH;

    const camera = new THREE.PerspectiveCamera(32, viewW / Math.max(viewH, 1), 0.1, 60);
    engineRef.current.heroCamera = camera;

    const getCameraFraming = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      if (aspect < 0.72) {
        const narrowBoost = THREE.MathUtils.clamp((0.62 - aspect) * 2.8, 0, 1.0);
        return {
          posY: 0.74,
          posZ: 9.2 + narrowBoost,
          lookY: -0.02,
        };
      }
      if (aspect < 1.15) {
        const t = THREE.MathUtils.clamp((aspect - 0.72) / (1.15 - 0.72), 0, 1);
        return {
          posY: THREE.MathUtils.lerp(0.72, 0.68, t),
          posZ: THREE.MathUtils.lerp(8.65, 6.7, t),
          lookY: THREE.MathUtils.lerp(-0.08, -0.17, t),
        };
      }
      const shortLandscape = h < 560 ? 0.65 : 0;
      return {
        posY: 0.68,
        posZ: 7.75 + shortLandscape,
        lookY: -0.18,
      };
    };

    const applyResponsiveCamera = (w: number, h: number) => {
      viewW = Math.max(1, w);
      viewH = Math.max(1, h);
      engineRef.current.viewW = viewW;
      engineRef.current.viewH = viewH;
      camera.aspect = viewW / viewH;
      const framing = getCameraFraming(viewW, viewH);
      camera.position.set(0, framing.posY, framing.posZ);
      camera.lookAt(0, framing.lookY, 0);
      camera.updateProjectionMatrix();
      engineRef.current.lidRig?.resize(viewW, viewH);
    };
    applyResponsiveCamera(viewW, viewH);

    const initialState = useExperienceStore.getState();
    const initialFlavour = initialState.introVisible ? initialState.introSelectedFlavour : initialState.activeFlavour;
    engineRef.current.currentRenderedFlavour = initialFlavour;

    const lighting = createSceneLighting(scene, renderer, initialFlavour, perf.isSoftwareGl);
    const lidRig = createCanLidRig(
      scene.environment,
      initialFlavour,
      maxAnisotropy,
      perf.isSoftwareGl,
    );
    lidRig.resize(viewW, viewH);

    const canRig = createSodaCan(initialFlavour, maxAnisotropy, perf.isSoftwareGl);
    const liquid = createLiquidSystem(initialFlavour, perf.tier, perf.isSoftwareGl);
    const bubbles = createUnderwaterBubbles(initialFlavour, perf.bubbleCount);
    const splash = createSplashParticles(initialFlavour, perf.splashBudget, perf.isSoftwareGl);
    const botanicals = createFloatingBotanicals(initialFlavour);
    const iceCubes = createIceCubes(initialFlavour, perf.isSoftwareGl, perf.isMobile);

    canRig.group.position.set(0, REST_CAN_Y, 0);
    scene.add(canRig.group);
    scene.add(liquid.group);
    scene.add(bubbles.group);
    scene.add(splash.group);
    scene.add(botanicals.group);
    scene.add(iceCubes.group);
    lidRig.bindSharedCan(canRig.spinGroup, canRig.lidAssembly);
    if (!initialState.introVisible) lidRig.setCameraReveal(1);
    const stageFade = createIntroEnvironmentFade([liquid.group, bubbles.group, splash.group, botanicals.group, iceCubes.group]);
    stageFade(initialState.introVisible ? 0 : 1);

    engineRef.current.lighting = lighting;
    engineRef.current.lidRig = lidRig;
    engineRef.current.canRig = canRig;
    engineRef.current.liquid = liquid;
    engineRef.current.bubbles = bubbles;
    engineRef.current.splash = splash;
    engineRef.current.botanicals = botanicals;
    engineRef.current.iceCubes = iceCubes;

    // If intro is visible on initial load, poise hero can cleanly above water ready for downward drop
    if (useExperienceStore.getState().introVisible) {
      engineRef.current.lidShowMode = true;
      setShowingLidCanvas(true);
      prepareEntryAboveWater(engineRef.current.physics);
      canRig.group.position.set(
        engineRef.current.physics.posX,
        engineRef.current.physics.posY,
        engineRef.current.physics.posZ,
      );
      canRig.group.rotation.set(
        engineRef.current.physics.rotX,
        engineRef.current.physics.rotY,
        engineRef.current.physics.rotZ,
      );
    }

    let isDisposed = false;
    let firstFrameRendered = false;
    let heroFrameCount = 0;
    let wasLidFrame = engineRef.current.lidShowMode;
    const introTarget = new THREE.Vector3();
    const introOffset = new THREE.Vector3();
    const applyContinuousCamera = (progress: number) => {
      const p = engineRef.current.physics;
      const t = THREE.MathUtils.smoothstep(progress, 0, 1);
      const framing = getCameraFraming(viewW, viewH);
      const targetPx = Math.min(viewW * 0.62, viewH * 0.52, 460);
      const fraction = Math.max(0.18, targetPx / Math.max(viewH, 1));
      const overheadDist = (CAN_BODY_RADIUS * 2.01 / fraction) / (2 * Math.tan(THREE.MathUtils.degToRad(8)));
      const endY = framing.posY - framing.lookY;
      const endDist = Math.hypot(endY, framing.posZ);
      const angle = THREE.MathUtils.lerp(0, Math.atan2(framing.posZ, endY), t);
      const dist = THREE.MathUtils.lerp(overheadDist, endDist, t);
      introTarget.set(0, THREE.MathUtils.lerp(p.posY + CAN_LID_DECK_Y_OFFSET, framing.lookY, t), 0);
      introOffset.set(0, Math.cos(angle) * dist, Math.sin(angle) * dist);
      camera.position.copy(introTarget).add(introOffset);
      // This up-vector follows the same orbit; no pole flip and no quaternion cut.
      camera.up.set(0, Math.sin(angle), -Math.cos(angle));
      camera.lookAt(introTarget);
      if (progress >= 0.9999) { camera.up.set(0, 1, 0); camera.lookAt(introTarget); }
      camera.fov = THREE.MathUtils.lerp(16, 32, t);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.near = THREE.MathUtils.lerp(100, 9.5, t);
        scene.fog.far = THREE.MathUtils.lerp(120, 24, t);
      }
    };
    if (initialState.introVisible) applyContinuousCamera(0);
    // Images and studio packshots are progressive enhancements, not entry gates.
    const refreshCurrentArt = async () => {
      // Rebuilding a 2048px canvas texture and uploading mipmaps during the
      // opener can block both the GSAP clock and the first hero frame.
      // Keep the current valid textures throughout the original choreography.
      while (!isDisposed) {
        const s = useExperienceStore.getState();
        const openingBusy = s.introVisible && s.introPhase !== 'closed';
        const motionBusy = s.isTransitioning || s.isDraggingCan || s.autoSpin ||
          s.afterHoursActive || (!s.introVisible && engineRef.current.physics.entryPhase !== 'none');
        if (!openingBusy && !motionBusy && document.visibilityState !== 'hidden') break;
        await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
      }
      if (isDisposed) return;
      invalidateLabelTextureCache();
      const state = useExperienceStore.getState();
      const current = state.introVisible ? state.introSelectedFlavour : engineRef.current.currentRenderedFlavour;
      canRig.setFlavour(current, maxAnisotropy);
      lidRig.setFlavour(current, maxAnisotropy);
    };
    const allLabelsReady = initialLabelReady.then(async () => {
      await refreshCurrentArt();
      if (!isDisposed) await preloadAllLabelArt();
    }).then(refreshCurrentArt);

    const waitForQuiet = async (): Promise<boolean> => {
      while (!isDisposed) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 240));
        if (isDisposed) return false;
        const s = useExperienceStore.getState();
        if (!s.introVisible && !s.isTransitioning && !s.isDraggingCan &&
            !s.autoSpin && !s.afterHoursActive && document.visibilityState !== 'hidden' &&
            !engineRef.current.isCartOpen && engineRef.current.physics.entryPhase === 'none') return true;
      }
      return false;
    };
    // Warm the hero after first paint using parallel shader compilation where supported.
    let warmupTimer = 0;
    let heroWarmupStarted = false;
    const warmHero = () => {
      if (isDisposed || heroWarmupStarted || !engineRef.current.webglReady || perf.isSoftwareGl) return;
      const s = useExperienceStore.getState();
      if (!s.introVisible || s.introPhase !== 'closed') return;
      heroWarmupStarted = true;
      void renderer.compileAsync(scene, camera).catch(() => {});
    };
    if (!perf.isSoftwareGl) {
      warmupTimer = window.setTimeout(warmHero, 100);
    }
    const publishPackshot = (flavour: FlavourId, url: string) => {
      if (isDisposed) { if (url.startsWith('blob:')) URL.revokeObjectURL(url); return; }
      const s = useExperienceStore.getState();
      const old = s.canThumbnails[flavour];
      s.setCanThumbnails({ ...s.canThumbnails, [flavour]: url });
      if (old && old !== url && old.startsWith('blob:')) URL.revokeObjectURL(old);
    };
    const readyPackshots = loadPackshots(perf.isSoftwareGl, publishPackshot);
    void Promise.all([allLabelsReady, readyPackshots]).then(async ([, available]) => {
      const missing = FLAVOUR_ORDER.filter((flavour) => !available.has(flavour));
      if (isDisposed || !missing.length || !(await waitForQuiet())) return;
      await bakeCanonicalCanThumbnails(perf.isSoftwareGl, waitForQuiet, (flavour, url) => {
        if (isDisposed) return;
        publishPackshot(flavour, url);
        void savePackshot(flavour, url, perf.isSoftwareGl);
      }, missing);
    }).catch(() => {});

    // Pointer & touch direct manipulation raycaster (layer 1 hit proxy)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let activePointerId: number | null = null;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let pointerMovedDist = 0;
    let lastRippleAt = 0;
    let lastTapFizzAt = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      const store = useExperienceStore.getState();
      if (engineRef.current.isCartOpen || store.isTransitioning || store.introVisible || engineRef.current.physics.entryPhase !== 'none') return;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(canRig.hitMesh, false);

      // On touch devices require a direct hit on the can proxy so background vertical scroll stays effortless
      const allowDrag =
        hits.length > 0 ||
        (e.pointerType === 'mouse' && Math.abs(pointerNdc.x) < 0.34 && Math.abs(pointerNdc.y) < 0.54);

      if (allowDrag) {
        audioEngine.unlock();
        activePointerId = e.pointerId;
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
        pointerMovedDist = 0;
        try {
          domElement.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        const phys = engineRef.current.physics;
        phys.isDragging = true;
        phys.lastPointerX = e.clientX;
        phys.lastPointerY = e.clientY;
        phys.targetRotX = phys.rotX;
        phys.targetRotY = phys.rotY;
        phys.targetPosX = phys.posX;
        phys.targetPosY = phys.posY;
        useExperienceStore.getState().setIsDraggingCan(true);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const phys = engineRef.current.physics;
      if (!phys.isDragging || activePointerId !== e.pointerId) return;

      const dx = e.clientX - phys.lastPointerX;
      const dy = e.clientY - phys.lastPointerY;
      phys.lastPointerX = e.clientX;
      phys.lastPointerY = e.clientY;
      pointerMovedDist = Math.max(
        pointerMovedDist,
        Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY),
      );

      const speed = Math.hypot(dx, dy);
      phys.dragSpeed = Math.min(45, speed);

      phys.targetRotY += dx * CAN_PHYSICS_DEFAULTS.rotationSensitivity * 1.45;
      phys.targetRotX = THREE.MathUtils.clamp(
        phys.targetRotX + dy * CAN_PHYSICS_DEFAULTS.rotationSensitivity,
        -CAN_PHYSICS_DEFAULTS.maximumTilt,
        CAN_PHYSICS_DEFAULTS.maximumTilt,
      );
      phys.targetPosX = THREE.MathUtils.clamp(phys.targetPosX + dx * 0.0028, -0.58, 0.58);
      phys.targetPosY = THREE.MathUtils.clamp(phys.targetPosY - dy * 0.0024, -0.26, 0.58);

      const now = performance.now();
      if (speed > 7 && now - lastRippleAt > 110) {
        lastRippleAt = now;
        liquid.triggerImpact(phys.posX, phys.posZ, Math.min(1.0, speed * 0.032));
        if (speed > 18) {
          splash.spawnSplash(
            phys.posX,
            engineRef.current.waterLevel + 0.04,
            phys.posZ,
            0.52,
            dx >= 0 ? 1 : -1,
            0.25,
          );
          bubbles.setIntensity(0.65);
          if (useExperienceStore.getState().soundEnabled) {
            audioEngine.playSlosh(Math.min(0.95, speed * 0.03));
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const phys = engineRef.current.physics;
      if (!phys.isDragging || (activePointerId !== null && activePointerId !== e.pointerId)) {
        return;
      }
      try {
        domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      activePointerId = null;
      phys.isDragging = false;
      useExperienceStore.getState().setIsDraggingCan(false);

      const soundOn = useExperienceStore.getState().soundEnabled;

      if (pointerMovedDist < 6) {
        const now = performance.now();
        if (now - lastTapFizzAt > 280) {
          lastTapFizzAt = now;
          liquid.triggerImpact(phys.posX, phys.posZ, 0.42);
          bubbles.setIntensity(0.75);
          iceCubes.triggerScatter(0.28);
          if (soundOn) {
            audioEngine.playFizzTap();
          }
        }
        return;
      }

      if (
        phys.dragSpeed > 6 ||
        Math.abs(phys.posX) > 0.16 ||
        Math.abs(phys.posY - REST_CAN_Y) > 0.16
      ) {
        liquid.triggerImpact(phys.posX, phys.posZ, 0.85);
        splash.spawnSplash(
          phys.posX,
          engineRef.current.waterLevel + 0.04,
          phys.posZ,
          0.68,
          phys.posX >= 0 ? -0.8 : 0.8,
          0.3,
        );
        bubbles.setIntensity(0.75);
        botanicals.triggerScatter(0.48);
        iceCubes.triggerScatter(0.55);
        if (soundOn) {
          audioEngine.playSplash(0.52);
          audioEngine.playSlosh(0.65);
          if (phys.dragSpeed > 14) {
            audioEngine.playIceClink(0.58);
          }
        }
      }
    };

    domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      bypassIntroOnWebGLFailure();
    };
    const onContextRestored = () => {
      engineRef.current.webglReady = true;
      setWebglFailed(false);
    };
    domElement.addEventListener('webglcontextlost', onContextLost);
    domElement.addEventListener('webglcontextrestored', onContextRestored);

    const handleResize = (w: number, h: number) => {
      if (w <= 0 || h <= 0) return;
      if (Math.abs(w - viewW) < 1 && Math.abs(h - viewH) < 1) return;
      applyResponsiveCamera(w, h);
      liquid.invalidateOptics();
      const nextDpr = Math.min(renderDpr, resolutionFor(w, h));
      if (Math.abs(nextDpr - renderDpr) > .001) { renderDpr = nextDpr; renderer.setPixelRatio(renderDpr); }
      renderer.setSize(w, h, false);
    };

    const onWindowResize = () => {
      handleResize(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
    };
    window.addEventListener('resize', onWindowResize);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width: rw, height: rh } = entry.contentRect;
          if (rw > 0 && rh > 0) {
            handleResize(rw, rh);
          }
        }
      });
      resizeObserver.observe(mount);
    }

    // IntersectionObserver pauses WebGL AND pauses After Hours music when scrolled past hero
    let isHeroInView = true;
    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isHeroInView = entry.isIntersecting;
          audioEngine.setHeroInView(isHeroInView);
          if (isHeroInView) {
            lastTimestamp = performance.now();
          }
        },
        { threshold: 0.08 },
      );
      intersectionObserver.observe(mount);
    }

    // Real audio-reactive dance controller state (zero per-frame allocations)
    const musicBands = createEmptyMusicBands();
    let bassAverage = 0.08;
    let lastBeatAt = 0;
    let beatBounceImpulse = 0;
    let beatTiltImpulse = 0;
    let beatSideSign = 1;
    let danceY = 0;
    let danceX = 0;
    let danceRotZ = 0;
    let danceRotX = 0;
    let spinAngle = 0;

    let frameId = 0;
    let isTabHidden = document.visibilityState === 'hidden';
    let lastTimestamp = performance.now();
    let elapsedTime = 0;
    let slowFrames = 0, fastFrames = 0, lastResolutionChange = 0;
    let lastFizzSyncAt = 0;
    let lastSyncedFizz = 0;
    let prevMotionX = 0;
    let prevMotionY = REST_CAN_Y;
    let prevMotionRotX = 0;
    let prevMotionRotY = 0;
    let prevMotionRotZ = 0;
    const hideDuringOpticalCapture: THREE.Object3D[] = [splash.group];
    // Copy a bounded-resolution scene frame immediately after drawing, only during the wipe.
    // Cross-context texture upload is intentionally throttled; never read back on software GL.
    const wipeFrame = document.createElement('canvas');
    const wipeCtx = wipeFrame.getContext('2d');
    let lastWipeCapture = -Infinity;
    let wipeCaptureFailed = false;

    const onDropletLand = (lx: number, lz: number, strength: number) => {
      liquid.triggerImpact(lx, lz, strength);
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      const pollStartedAt = performance.now();
      gl.flush();
      const poll = () => {
        if (isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED && performance.now() - pollStartedAt < 180) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 35);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (isDisposed) return;

      const now = performance.now();
      const physicsDt = Math.min(Math.max((now - lastTimestamp) / 1000, 0), 0.16);
      const dt = Math.min(physicsDt, 0.05);
      lastTimestamp = now;

      const eng = engineRef.current;
      const shouldRender = !isTabHidden && eng.webglReady && (isHeroInView || eng.lidShowMode || !!eng.timeline || eng.physics.entryPhase !== 'none');

      if (shouldRender) {
        // Adjust resolution at rest only, never during the physical drop or drag.
        const state = useExperienceStore.getState();
        const quiet = !state.introVisible && !state.isTransitioning && !state.isDraggingCan && !eng.autoSpin && !eng.afterHoursActive && eng.physics.entryPhase === 'none';
        if (quiet && !perf.isSoftwareGl) {
          slowFrames = physicsDt > .028 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
          fastFrames = physicsDt > 0 && physicsDt < .019 ? fastFrames + 1 : 0;
          const cap = resolutionFor(viewW, viewH);
          const floor = Math.min(cap, 0.7);
          if (now - lastResolutionChange > 2500 && slowFrames >= 24 && renderDpr > floor + .04) {
            renderDpr = Math.max(floor, renderDpr * .85);
            renderer.setPixelRatio(renderDpr);
            lastResolutionChange = now; slowFrames = 0; fastFrames = 0;
          } else if (now - lastResolutionChange > 10000 && fastFrames >= 360 && renderDpr < cap - .05) {
            renderDpr = Math.min(cap, renderDpr + .08);
            renderer.setPixelRatio(renderDpr);
            lastResolutionChange = now; slowFrames = 0; fastFrames = 0;
          }
        } else { slowFrames = 0; fastFrames = 0; }
        elapsedTime += dt;

        // V5 Single-Renderer Opener Branch: render overhead macro lid ONLY while opener covers stage
        if (eng.lidShowMode && eng.lidRig) {
          wasLidFrame = true;
          heroFrameCount = 0;
          const isLidIdle = useExperienceStore.getState().introPhase === 'closed';
          const p = eng.physics;
          const reveal = eng.introRevealProgress;
          const tilt = THREE.MathUtils.smoothstep(reveal, 0.08, 0.92);
          canRig.group.position.set(p.posX, p.posY, p.posZ);
          canRig.group.rotation.set(p.rotX * tilt, p.rotY * tilt, p.rotZ * tilt);
          canRig.danceOffsetGroup.position.set(0, 0, 0);
          canRig.danceOffsetGroup.rotation.set(0, 0, 0);
          canRig.spinGroup.rotation.y = 0;
          spinAngle = 0; danceX = 0; danceY = 0; danceRotX = 0; danceRotZ = 0;
          eng.lidRig.update(dt, elapsedTime, eng.reducedMotion, isLidIdle);
          applyContinuousCamera(reveal);
          stageFade(THREE.MathUtils.smoothstep(reveal, 0.18, 0.95));
          // Animate the actual selected liquid beneath the same can as the camera pulls back.
          lighting.update(dt, 0, 0, eng.reducedMotion);
          liquid.update(elapsedTime, dt, p.posX, p.posZ, 0, eng.waterLevel, 0);
          renderer.render(scene, camera);
        } else {
          const enteringHero = wasLidFrame;
          if (enteringHero) { applyContinuousCamera(1); stageFade(1); }
          wasLidFrame = false;
          heroFrameCount++;
          const phys = eng.physics;

          const { waterDisturbance, shakeEnergy, entrySettledJustNow } = stepCanPhysics(
            phys,
            elapsedTime,
            physicsDt,
            eng.reducedMotion,
          );

          if (now - lastFizzSyncAt > 120) {
            const rounded = Math.round(shakeEnergy * 20) / 20;
            if (Math.abs(rounded - lastSyncedFizz) >= 0.05) {
              lastSyncedFizz = rounded;
              lastFizzSyncAt = now;
              useExperienceStore.getState().setFizzExcitement(rounded);
            }
          }

          // Music-only AnalyserNode sampling + per-flavour dance choreography
          audioEngine.sampleMusicBands(musicBands);
          const profile = flavorArt[eng.currentRenderedFlavour].danceProfile;
          const canDance =
            eng.afterHoursActive &&
            !phys.isDragging &&
            !phys.transitionActive &&
            phys.entryPhase === 'none' &&
            !eng.isCartOpen &&
            !eng.reducedMotion &&
            audioEngine.isMusicPlaying();

          if (canDance) {
            const bass = musicBands.bass;
            const mid = musicBands.mid;
            const treble = musicBands.treble;
            const bobFreq = (flavorArt[eng.currentRenderedFlavour].bpm / 60) * 1.15;

            bassAverage = THREE.MathUtils.damp(bassAverage, bass, 2.4, dt);
            if (bass > 0.13 && bass > bassAverage * 1.24 + 0.04 && now - lastBeatAt > 210) {
              lastBeatAt = now;
              beatSideSign *= -1;
              const punch = THREE.MathUtils.clamp((bass - bassAverage) * 2.2 + bass * 0.65, 0.35, 1.0);
              beatBounceImpulse = Math.max(beatBounceImpulse, profile.bounceScale * 1.9 * punch);
              beatTiltImpulse = beatSideSign * profile.tiltScale * punch;
              liquid.triggerImpact(phys.posX, phys.posZ, 0.22 * punch);
            }

            beatBounceImpulse = THREE.MathUtils.damp(beatBounceImpulse, 0, 7.5, dt);
            beatTiltImpulse = THREE.MathUtils.damp(beatTiltImpulse, 0, 6.2, dt);

            const targetDanceY = beatBounceImpulse + bass * profile.bounceScale;
            const targetDanceX =
              Math.sin(elapsedTime * bobFreq) * (profile.swayScale * 0.55 + mid * profile.swayScale);
            const targetDanceRotZ =
              beatTiltImpulse + Math.sin(elapsedTime * (bobFreq * 0.86)) * mid * profile.tiltScale * 0.52;
            const targetDanceRotX = (bass - 0.12) * profile.tiltScale * 0.72 + treble * 0.026;

            danceY = THREE.MathUtils.damp(danceY, targetDanceY, 10.0, dt);
            danceX = THREE.MathUtils.damp(danceX, targetDanceX, 6.5, dt);
            danceRotZ = THREE.MathUtils.damp(danceRotZ, targetDanceRotZ, 8.5, dt);
            danceRotX = THREE.MathUtils.damp(danceRotX, targetDanceRotX, 8.0, dt);

            // Smooth turntable spin blended with optional independent 360° boost
            const baseSpinRate = (Math.PI * 2) / profile.spinSeconds;
            const spinRate = eng.autoSpin
              ? Math.max((Math.PI * 2) / 8, baseSpinRate)
              : baseSpinRate + mid * 0.14;
            spinAngle += spinRate * dt;
          } else {
            beatBounceImpulse = THREE.MathUtils.damp(beatBounceImpulse, 0, 8.0, dt);
            beatTiltImpulse = THREE.MathUtils.damp(beatTiltImpulse, 0, 8.0, dt);
            danceY = THREE.MathUtils.damp(danceY, 0, 7.5, dt);
            danceX = THREE.MathUtils.damp(danceX, 0, 7.5, dt);
            danceRotZ = THREE.MathUtils.damp(danceRotZ, 0, 7.5, dt);
            danceRotX = THREE.MathUtils.damp(danceRotX, 0, 7.5, dt);

            // Independent 360° turntable rotation works in daylight mode too, pausing on drag/transition/entry drop
            if (
              eng.autoSpin &&
              !phys.isDragging &&
              !phys.transitionActive &&
              phys.entryPhase === 'none' &&
              !eng.reducedMotion
            ) {
              spinAngle += ((Math.PI * 2) / 8) * dt;
            } else {
              const desiredFaceAngle =
                !eng.afterHoursActive && eng.inspectBack ? Math.PI : 0;
              const nearestTarget = shortestAngleTo(spinAngle, desiredFaceAngle);
              spinAngle = THREE.MathUtils.damp(spinAngle, nearestTarget, 5.2, dt);
            }
          }

          canRig.group.position.set(
            phys.posX,
            phys.posY + (phys.transitionActive ? phys.transitionY : 0),
            phys.posZ,
          );
          canRig.group.rotation.set(
            phys.rotX + (phys.transitionActive ? phys.transitionRotX : 0),
            phys.rotY + (phys.transitionActive ? phys.transitionRotY : 0),
            phys.rotZ + (phys.transitionActive ? phys.transitionRotZ : 0),
          );

          canRig.danceOffsetGroup.position.set(danceX, danceY, 0);
          canRig.danceOffsetGroup.rotation.set(danceRotX, 0, danceRotZ);
          canRig.spinGroup.rotation.y = spinAngle;

          canRig.update(dt, eng.reducedMotion, eng.waterLevel, {
            rotX: canRig.group.rotation.x,
            rotZ: canRig.group.rotation.z,
            dragSpeed: phys.dragSpeed,
            shakeEnergy,
          });

          // Physics-coupled continuous liquid sloshing during drag/tilt/rotation while touching water
          if (dt > 0.0005 && !phys.transitionActive && phys.entryPhase === 'none') {
            const linSpeed = Math.hypot(phys.posX - prevMotionX, phys.posY - prevMotionY) / dt;
            const angSpeed =
              Math.hypot(
                phys.rotX - prevMotionRotX,
                phys.rotY - prevMotionRotY,
                phys.rotZ - prevMotionRotZ,
              ) / dt;
            const combinedSpeed = linSpeed + angSpeed * 0.42;
            canRig.getLowestRimWorldPoint(_contactPt);
            const touchingWater = _contactPt.y <= eng.waterLevel + 0.1;
            if (phys.isDragging || combinedSpeed > 0.85) {
              audioEngine.onCanMotion(combinedSpeed, touchingWater);
            }
          }
          prevMotionX = phys.posX;
          prevMotionY = phys.posY;
          prevMotionRotX = phys.rotX;
          prevMotionRotY = phys.rotY;
          prevMotionRotZ = phys.rotZ;

          // V5 physical gravity entry drop: single downward crossing triggers impact & water damping
          if (phys.entryImpactArmed) {
            canRig.getLowestRimWorldPoint(_contactPt);
            detectEntryImpact(phys, _contactPt.y, eng.waterLevel, (impactSpeed) => {
              const strength = THREE.MathUtils.clamp(impactSpeed / 5.5, 0.78, 1.28);
              firePlungeImpact(_contactPt.x, _contactPt.z, phys.rotZ, strength);
              eng.entryCallbacks?.onImpact();
            });
          }

          if (entrySettledJustNow) {
            eng.bubbles?.setIntensity(0);
            useExperienceStore.getState().setTransitionStage('idle');
            const cbs = eng.entryCallbacks;
            eng.entryCallbacks = null;
            cbs?.onSettled();
          }

          // Armed world-space bottom-rim water contact detection during flavour-switch plunge
          if (eng.plungeArmed) {
            canRig.getLowestRimWorldPoint(_contactPt);
            const bottomDelta = _contactPt.y - eng.waterLevel;
            const verticalVel = dt > 0.0001 ? (bottomDelta - eng.prevBottomDelta) / dt : 0;
            if (eng.prevBottomDelta > 0 && bottomDelta <= 0 && verticalVel < -0.08) {
              eng.plungeArmed = false;
              firePlungeImpact(_contactPt.x, _contactPt.z, phys.transitionRotZ);
            }
            eng.prevBottomDelta = bottomDelta;
          }

          if (!eng.reducedMotion) {
            const framing = getCameraFraming(viewW, viewH);
            camera.position.x = THREE.MathUtils.damp(
              camera.position.x,
              phys.posX * 0.14 + Math.sin(elapsedTime * 0.34) * 0.05,
              2.6,
              dt,
            );
            camera.position.y = THREE.MathUtils.damp(camera.position.y, framing.posY, 3.0, dt);
            camera.position.z = THREE.MathUtils.damp(
              camera.position.z,
              framing.posZ + Math.cos(elapsedTime * 0.26) * 0.04,
              2.4,
              dt,
            );
            camera.lookAt(0, framing.lookY, 0);
          }

          const nightMood = eng.nightMood.value;
          lighting.update(dt, nightMood, canDance ? musicBands.energy : 0, eng.reducedMotion);
          liquid.update(
            elapsedTime,
            dt,
            phys.posX,
            phys.posZ,
            waterDisturbance + (canDance ? musicBands.bass * 0.35 : 0),
            eng.waterLevel,
            nightMood,
          );
          bubbles.update(elapsedTime, dt, renderDpr, eng.waterLevel);
          splash.update(dt, eng.waterLevel, onDropletLand);
          botanicals.update(
            elapsedTime,
            dt,
            eng.waterLevel,
            liquid.getWaveHeightAt,
            phys.posX,
            phys.posZ,
          );
          iceCubes.update(
            elapsedTime,
            dt,
            eng.waterLevel,
            liquid.getWaveHeightAt,
            phys.posX,
            phys.posZ,
          );

          // The previous flavour's screen-space image must never survive the orbit.
          // While the can is falling above the liquid, use the transparent water
          // fallback. Once its rim touches water, capture the same current frame.
          const entryMoving = phys.entryPhase !== 'none';
          canRig.getLowestRimWorldPoint(_contactPt);
          const aboveWaterDuringEntry = entryMoving && _contactPt.y > eng.waterLevel + 0.035;
          if (!eng.isCartOpen && !enteringHero && heroFrameCount > 1 && !aboveWaterDuringEntry) {
            const isIdle =
              !phys.isDragging &&
              !phys.transitionActive &&
              phys.entryPhase === 'none' &&
              !canDance &&
              !eng.autoSpin &&
              waterDisturbance < 0.08;
            liquid.renderOpticalPasses(
              renderer,
              scene,
              camera,
              eng.waterLevel,
              hideDuringOpticalCapture,
              isIdle,
              !entryMoving && !phys.transitionActive,
            );
          } else {
            liquid.invalidateOptics();
          }

          renderer.render(scene, camera);
          const curtain = curtainRef.current;
          if (perf.tier === 'HIGH' && renderDpr >= 0.85 && wipeCtx && !wipeCaptureFailed && curtain.active && now - lastWipeCapture > 180) {
            try {
              const width = Math.min(640, domElement.width);
              const height = Math.max(1, Math.round(width * domElement.height / Math.max(1, domElement.width)));
              if (wipeFrame.width !== width || wipeFrame.height !== height) { wipeFrame.width = width; wipeFrame.height = height; }
              wipeCtx.clearRect(0, 0, width, height);
              wipeCtx.drawImage(domElement, 0, 0, width, height);
              curtain.sceneFrame = wipeFrame;
              curtain.sceneVersion = (curtain.sceneVersion ?? 0) + 1;
              lastWipeCapture = now;
            } catch { wipeCaptureFailed = true; curtain.sceneFrame = undefined; }
          }
        }
      }

      if (shouldRender && !firstFrameRendered) {
        firstFrameRendered = true;
        useExperienceStore.getState().setSceneReady(true);
      }
      if (!shouldRender) {
        frameId = window.setTimeout(tick, 100);
      } else if (perf.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      isTabHidden = document.visibilityState === 'hidden';
      audioEngine.setVisibilityPaused(isTabHidden);
      if (!isTabHidden) {
        lastTimestamp = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!useExperienceStore.getState().introVisible) {
      liquid.triggerImpact(0, 0, 0.72);
    }
    tick();

    return () => {
      isDisposed = true;
      engineRef.current.webglReady = false;
      window.clearTimeout(warmupTimer);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      engineRef.current.timeline?.kill();
      engineRef.current.nightTween?.kill();
      engineRef.current.entryCallbacks = null;
      curtainRef.current.sceneFrame = undefined;
      curtainRef.current.active = false;
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();

      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('webglcontextlost', onContextLost);
      domElement.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', onWindowResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);

      lidRig.dispose();
      canRig.dispose();
      liquid.dispose();
      bubbles.dispose();
      splash.dispose();
      botanicals.dispose();
      iceCubes.dispose();
      lighting.dispose();
      disposeScene(scene, renderer);

      if (domElement.parentNode === mount) {
        mount.removeChild(domElement);
      }
    };
    };
    // Paint the opening HTML/CSS before constructing the 3D scene.
    let cleanup: (() => void) | undefined;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => { cleanup = initialize() || undefined; });
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); cleanup?.(); };
  }, [firePlungeImpact]);

  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const introSelectedFlavour = useExperienceStore((s) => s.introSelectedFlavour);
  const isDraggingCan = useExperienceStore((s) => s.isDraggingCan);
  const dofEnabled = useExperienceStore((s) => s.dofEnabled);
  const introVisible = useExperienceStore((s) => s.introVisible);
  const product = PRODUCT_MAP[displayedFlavour];

  const introZones: Array<{ id: FlavourId; alt: string }> = [
    { id: 'rhubarb', alt: '' },
    { id: 'passion', alt: '' },
    { id: 'indigo', alt: '' },
    { id: 'cucumber', alt: '' },
  ];

  return (
    <>
      {showingLidCanvas && !webglFailed && (
        <div ref={introBackdropRef} className="intro-backdrop" aria-hidden="true">
          <div className="intro-zones-visual">
            {introZones.map((zone) => (
              <div
                key={zone.id}
                className="intro-zone-card"
                data-flavour={zone.id}
                data-selected={introSelectedFlavour === zone.id ? 'true' : 'false'}
              >
                <img
                  src={INTRO_BOTANICAL_CUTOUT_URLS[zone.id]}
                  alt={zone.alt}
                  className="intro-botanical"
                  draggable={false}
                  decoding="async"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {webglFailed ? (
        <WebGLFallback />
      ) : (
        <div
          ref={canvasMountRef}
          className={`${
            showingLidCanvas ? 'absolute inset-0 z-55 pointer-events-none' : 'absolute inset-0 z-10'
          } h-full w-full ${isDraggingCan ? 'cursor-grabbing' : 'cursor-grab'}`}
          aria-label={`Interactive 3D ${product.name} soda can floating in sparkling liquid. Drag to rotate and tilt.`}
          role="application"
        />
      )}

      {/* Subtle cinematic optical depth-of-field / After Hours bar spotlight vignette (non-blocking) */}
      {dofEnabled && !introVisible && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-15 transition-all duration-1000"
          style={{
            background: afterHoursActive
              ? `radial-gradient(ellipse 52% 62% at 50% 48%, ${product.night.spotColor}22 0%, rgba(12, 8, 12, 0.08) 46%, rgba(8, 5, 9, 0.56) 100%)`
              : `radial-gradient(ellipse 58% 64% at 50% 48%, rgba(255,255,255,0) 52%, ${product.background}30 86%, ${product.ink}14 100%)`,
          }}
        />
      )}

      {/* Synchronized continuous WebGL GLSL optical fluid transition wipe */}
      <LiquidTransition controllerRef={curtainRef} />
    </>
  );
};
