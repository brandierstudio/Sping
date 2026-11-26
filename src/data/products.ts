import type { FlavourId, Product } from '../types';

export const CANS_PER_PACK = 12;
export const SINGLE_PACK_PRICE_CENTS = 2400;
export const MIXED_PACK_PRICE_CENTS = 2600;
export const DEPOSIT_PER_CAN_CENTS = 15;
export const DEMO_DELIVERY_CENTS = 0;

/**
 * Configurable demo catalog data for the Sprig botanical soda collection.
 * Nutritional figures and batch details are illustrative demo values.
 */
export const PRODUCTS: Product[] = [
  {
    id: 'rhubarb',
    index: 1,
    name: 'Rhubarb',
    subtitle: '& pink peppercorn',
    backgroundWord: 'Rhubarb',
    calories: 21,
    sugar: 4,
    volume: 330,
    batch: 112,
    fizz: 'Lively',
    co2: 3.4,
    co2Level: 0.72,
    botanicals: ['Rhubarb', 'Pink grapefruit', 'Pink peppercorn'],
    description:
      'Tart forced rhubarb steeped with ruby grapefruit peel and cracked pink peppercorn for a bright, dry botanical finish.',
    background: '#F8EDEF',
    surfaceTint: '#FDF7F8',
    liquid: '#BC416E',
    liquidDeep: '#7A1F43',
    liquidHighlight: '#F09BB8',
    ink: '#3D1024',
    inkMuted: '#6E3A50',
    accentLight: '#F4D5DF',
    night: {
      background: '#190E15',
      surfaceTint: '#24141E',
      ink: '#F9ECF1',
      inkMuted: '#D6B4C2',
      keyColor: '#FFD6A5',
      rimColor: '#F071A1',
      liquidGlow: '#DF588A',
      spotColor: '#5C1B39',
    },
    price: 24,
    priceCents: SINGLE_PACK_PRICE_CENTS,
    labelTexture: 'procedural://rhubarb-label',
  },
  {
    id: 'passion',
    index: 2,
    name: 'Passionfruit',
    subtitle: '& lime leaf',
    backgroundWord: 'Passion',
    calories: 26,
    sugar: 5,
    volume: 330,
    batch: 207,
    fizz: 'Round',
    co2: 3.0,
    co2Level: 0.56,
    botanicals: ['Passionfruit', 'Kaffir lime leaf', 'Lime'],
    description:
      'Sun-ripened passionfruit nectar balanced by aromatic kaffir lime leaf and freshly pressed citrus over gentle, silky bubbles.',
    background: '#FAF5E2',
    surfaceTint: '#FDFBF1',
    liquid: '#D9A43B',
    liquidDeep: '#8E5F14',
    liquidHighlight: '#F7D785',
    ink: '#39250D',
    inkMuted: '#6E522B',
    accentLight: '#F3E5BE',
    night: {
      background: '#1A140B',
      surfaceTint: '#261E11',
      ink: '#FCF4DF',
      inkMuted: '#D7C199',
      keyColor: '#FFE0A3',
      rimColor: '#F4B94B',
      liquidGlow: '#E6AE3F',
      spotColor: '#5B3D10',
    },
    price: 24,
    priceCents: SINGLE_PACK_PRICE_CENTS,
    labelTexture: 'procedural://passion-label',
  },
  {
    id: 'indigo',
    index: 3,
    name: 'Butterfly pea',
    subtitle: '& lemon',
    backgroundWord: 'Indigo',
    calories: 9,
    sugar: 1,
    volume: 330,
    batch: 318,
    fizz: 'Electric',
    co2: 3.8,
    co2Level: 0.9,
    botanicals: ['Butterfly pea', 'Lemon', 'Lemon verbena'],
    description:
      'Whole butterfly pea petals cold-infused with zesty Sicilian lemon and fragrant lemon verbena under crisp, sparkling carbonation.',
    background: '#EFEEFC',
    surfaceTint: '#F8F7FE',
    liquid: '#5145DB',
    liquidDeep: '#261D8A',
    liquidHighlight: '#A39BF7',
    ink: '#17143E',
    inkMuted: '#47437A',
    accentLight: '#DAD7FA',
    night: {
      background: '#0F1024',
      surfaceTint: '#171834',
      ink: '#F0EFFE',
      inkMuted: '#B8B5E6',
      keyColor: '#FFE2BA',
      rimColor: '#8B80FF',
      liquidGlow: '#6C60F0',
      spotColor: '#25216E',
    },
    price: 24,
    priceCents: SINGLE_PACK_PRICE_CENTS,
    labelTexture: 'procedural://indigo-label',
  },
  {
    id: 'cucumber',
    index: 4,
    name: 'Cucumber',
    subtitle: '& elderflower',
    backgroundWord: 'Cucumber',
    calories: 7,
    sugar: 0,
    volume: 330,
    batch: 404,
    fizz: 'Crisp',
    co2: null,
    co2Level: 0.64,
    botanicals: ['Cucumber', 'Elderflower', 'Sea salt'],
    description:
      'Cool garden cucumber distillate layered with wild summer elderflower blossoms and a whisper of flaky Atlantic sea salt.',
    background: '#EAF5EE',
    surfaceTint: '#F5FBF7',
    liquid: '#57B58C',
    liquidDeep: '#23684B',
    liquidHighlight: '#A5E3C7',
    ink: '#15392A',
    inkMuted: '#3E6B58',
    accentLight: '#CDE9DA',
    night: {
      background: '#0D1914',
      surfaceTint: '#14261E',
      ink: '#EAF7F0',
      inkMuted: '#A7CEBA',
      keyColor: '#FFE1B5',
      rimColor: '#69D8A8',
      liquidGlow: '#4AC492',
      spotColor: '#164A35',
    },
    price: 24,
    priceCents: SINGLE_PACK_PRICE_CENTS,
    labelTexture: 'procedural://cucumber-label',
  },
];

export const PRODUCT_MAP: Record<FlavourId, Product> = {
  rhubarb: PRODUCTS[0],
  passion: PRODUCTS[1],
  indigo: PRODUCTS[2],
  cucumber: PRODUCTS[3],
};

export const FLAVOUR_ORDER: FlavourId[] = ['rhubarb', 'passion', 'indigo', 'cucumber'];

export function isFlavourId(value: string | null | undefined): value is FlavourId {
  return value === 'rhubarb' || value === 'passion' || value === 'indigo' || value === 'cucumber';
}
