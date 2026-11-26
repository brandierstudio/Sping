import { create } from 'zustand';
import { isFlavourId } from '../data/products';
import type { FlavourId, QualityTier, TransitionStage } from '../types';

export type ActivePage = 'experience' | 'stockists';
export type IntroPhase =
  | 'closed'
  | 'pulling'
  | 'opening'
  | 'pressureRelease'
  | 'heroReveal'
  | 'falling'
  | 'impact'
  | 'settling'
  | 'entered';

interface ExperienceState {
  activeFlavour: FlavourId;
  displayedFlavour: FlavourId;
  pendingFlavour: FlavourId | null;
  transitionStage: TransitionStage;
  isTransitioning: boolean;
  uiVisible: boolean;
  /** Finite interaction SFX toggle — enabled by default (100% silent when idle; unlocks on gesture) */
  soundEnabled: boolean;
  /** Optional After Hours music + dance mode — strictly OFF on fresh load */
  afterHoursActive: boolean;
  afterHoursPending: boolean;
  afterHoursError: string | null;
  /** Optional 360 / View-back product inspection toggle (works independently of music) */
  inspectBack: boolean;
  /** Independent 360° turntable rotation toggle (works with or without After Hours music) */
  autoSpin: boolean;
  /** Auto-Rotate mode cycling through all 4 flavour variants every 15 seconds */
  autoRotateFlavours: boolean;
  /** V7.1 Interactive Can Opening state */
  introPhase: IntroPhase;
  introVisible: boolean;
  introSelectedFlavour: FlavourId;
  introReplayToken: number;
  qualityTier: QualityTier;
  isSceneReady: boolean;
  isDraggingCan: boolean;
  activePage: ActivePage;
  dofEnabled: boolean;
  canThumbnails: Record<FlavourId, string | null>;
  fizzExcitement: number;

  setActiveFlavour: (flavour: FlavourId) => void;
  setDisplayedFlavour: (flavour: FlavourId) => void;
  setPendingFlavour: (flavour: FlavourId | null) => void;
  setTransitionStage: (stage: TransitionStage) => void;
  setIsTransitioning: (val: boolean) => void;
  setUiVisible: (val: boolean) => void;
  toggleSound: () => void;
  setSoundEnabled: (val: boolean) => void;
  setAfterHoursActive: (val: boolean) => void;
  setAfterHoursPending: (val: boolean) => void;
  setAfterHoursError: (msg: string | null) => void;
  toggleInspectBack: () => void;
  setInspectBack: (val: boolean) => void;
  toggleAutoSpin: () => void;
  setAutoSpin: (val: boolean) => void;
  toggleAutoRotateFlavours: () => void;
  setAutoRotateFlavours: (val: boolean) => void;
  setIntroPhase: (phase: IntroPhase) => void;
  setIntroVisible: (visible: boolean) => void;
  setIntroSelectedFlavour: (flavour: FlavourId) => void;
  triggerIntroReplay: () => void;
  setQualityTier: (tier: QualityTier) => void;
  setSceneReady: (val: boolean) => void;
  setIsDraggingCan: (val: boolean) => void;
  setActivePage: (page: ActivePage) => void;
  toggleDof: () => void;
  setCanThumbnails: (thumbs: Record<FlavourId, string | null>) => void;
  setFizzExcitement: (val: number) => void;
}

function getInitialFlavour(): FlavourId {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const param = params.get('flavour');
    if (isFlavourId(param)) {
      return param;
    }
  }
  return 'rhubarb';
}

function shouldSkipIntroOnLoad(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  } catch {
    // ignore matchMedia errors
  }
  try {
    if (window.sessionStorage.getItem('sprig:intro:v1') === 'done') return true;
  } catch {
    // ignore private browsing storage errors
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get('skipIntro') === '1' || params.get('cart') === 'open') return true;
  if (window.location.hash && window.location.hash !== '#' && window.location.hash !== '#flavours') {
    return true;
  }
  return false;
}

const initialFlavour = getInitialFlavour();
const skipIntroInitial = shouldSkipIntroOnLoad();

/**
 * Music is strictly OFF on page load (zero autoplay).
 * Interaction SFX are enabled by default and stay 100% silent until an explicit user gesture.
 */
export const useExperienceStore = create<ExperienceState>()((set) => ({
  activeFlavour: initialFlavour,
  displayedFlavour: initialFlavour,
  pendingFlavour: null,
  transitionStage: 'idle',
  isTransitioning: false,
  uiVisible: skipIntroInitial,
  soundEnabled: true,
  afterHoursActive: false,
  afterHoursPending: false,
  afterHoursError: null,
  inspectBack: false,
  autoSpin: false,
  autoRotateFlavours: false,
  introPhase: skipIntroInitial ? 'entered' : 'closed',
  introVisible: !skipIntroInitial,
  introSelectedFlavour: initialFlavour,
  introReplayToken: 0,
  qualityTier: 'HIGH',
  isSceneReady: false,
  isDraggingCan: false,
  activePage: 'experience',
  dofEnabled: true,
  canThumbnails: {
    rhubarb: null,
    passion: null,
    indigo: null,
    cucumber: null,
  },
  fizzExcitement: 0,

  setActiveFlavour: (flavour) => set({ activeFlavour: flavour }),
  setDisplayedFlavour: (flavour) => set({ displayedFlavour: flavour }),
  setPendingFlavour: (flavour) => set({ pendingFlavour: flavour }),
  setTransitionStage: (stage) => set({ transitionStage: stage }),
  setIsTransitioning: (val) => set({ isTransitioning: val }),
  setUiVisible: (val) => set({ uiVisible: val }),
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
  setSoundEnabled: (val) => set({ soundEnabled: val }),
  setAfterHoursActive: (val) => set({ afterHoursActive: val }),
  setAfterHoursPending: (val) => set({ afterHoursPending: val }),
  setAfterHoursError: (msg) => set({ afterHoursError: msg }),
  toggleInspectBack: () => set((s) => ({ inspectBack: !s.inspectBack })),
  setInspectBack: (val) => set({ inspectBack: val }),
  toggleAutoSpin: () => set((s) => ({ autoSpin: !s.autoSpin })),
  setAutoSpin: (val) => set({ autoSpin: val }),
  toggleAutoRotateFlavours: () => set((s) => ({ autoRotateFlavours: !s.autoRotateFlavours })),
  setAutoRotateFlavours: (val) => set({ autoRotateFlavours: val }),
  setIntroPhase: (phase) => set({ introPhase: phase }),
  setIntroVisible: (visible) => set({ introVisible: visible }),
  setIntroSelectedFlavour: (flavour) => set({ introSelectedFlavour: flavour }),
  triggerIntroReplay: () =>
    set((s) => ({
      introReplayToken: s.introReplayToken + 1,
      introPhase: 'closed',
      introVisible: true,
      introSelectedFlavour: s.displayedFlavour,
      uiVisible: false,
    })),
  setQualityTier: (tier) => set({ qualityTier: tier }),
  setSceneReady: (val) => set({ isSceneReady: val }),
  setIsDraggingCan: (val) => set({ isDraggingCan: val }),
  setActivePage: (page) => set({ activePage: page }),
  toggleDof: () => set((s) => ({ dofEnabled: !s.dofEnabled })),
  setCanThumbnails: (thumbs) => set({ canThumbnails: thumbs }),
  setFizzExcitement: (val) => set({ fizzExcitement: val }),
}));
