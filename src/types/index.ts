export type FlavourId = 'rhubarb' | 'passion' | 'indigo' | 'cucumber';

export type QualityTier = 'HIGH' | 'MEDIUM' | 'LOW' | 'FALLBACK';

export type TransitionStage =
  | 'idle'
  | 'submergeOldProduct'
  | 'liquidCover'
  | 'switchTheme'
  | 'revealNewProduct'
  | 'impact'
  | 'settle';

export interface NightPalette {
  background: string;
  surfaceTint: string;
  ink: string;
  inkMuted: string;
  keyColor: string;
  rimColor: string;
  liquidGlow: string;
  spotColor: string;
}

export interface Product {
  id: FlavourId;
  index: number;
  name: string;
  subtitle: string;
  backgroundWord: string;
  calories: number;
  sugar: number;
  volume: number;
  batch: number;
  fizz: string;
  co2: number | null;
  /** Normalized 0..1 position for the carbonation needle */
  co2Level: number;
  botanicals: string[];
  description: string;
  background: string;
  surfaceTint: string;
  liquid: string;
  liquidDeep: string;
  liquidHighlight: string;
  ink: string;
  inkMuted: string;
  accentLight: string;
  night: NightPalette;
  price: number;
  priceCents: number;
  labelTexture: string;
}

export interface CartItem {
  id: string;
  type: 'single' | 'mixed';
  flavours: FlavourId[];
  quantity: number;
  unitPriceCents: number;
}

export interface CheckoutReceipt {
  demo: boolean;
  orderRef: string;
  createdAt: string;
  currency: 'EUR';
  totalPacks: number;
  totalCans: number;
  subtotalCents: number;
  depositCents: number;
  deliveryCents: number;
  totalCents: number;
  previewFlavours: FlavourId[];
  notice: string;
}

export interface CanPhysicsParams {
  rotationSensitivity: number;
  springStiffness: number;
  damping: number;
  maximumTilt: number;
  idleFloatAmplitude: number;
  idleFloatSpeed: number;
}
