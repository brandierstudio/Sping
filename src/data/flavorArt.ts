import type { FlavourId } from '../types';

export interface FlavorArtConfig {
  id: FlavourId;
  accent: string;
  ink: string;
  background: string;
  water: string;
  catalogLeft: string;
  catalogRight: string;
  light: string;
  bpm: number;
  key: string;
  genre: string;
  voice: string;
  ingredients: readonly string[];
  /** After Hours dance motion profile tuned per genre */
  danceProfile: {
    bounceScale: number;
    swayScale: number;
    tiltScale: number;
    spinSeconds: number;
  };
}

/**
 * Shared theme, catalog palette, and music identity configuration aligned 1:1
 * with existing product IDs in src/data/products.ts.
 */
export const flavorArt: Record<FlavourId, FlavorArtConfig> = {
  rhubarb: {
    id: 'rhubarb',
    accent: '#B63D68',
    ink: '#3D1024',
    background: '#F8EDEF',
    water: '#BC416E',
    catalogLeft: '#F3C3CC',
    catalogRight: '#FCE7E9',
    light: '#F8A6A6',
    bpm: 112,
    key: 'D minor',
    genre: 'playful nu-disco',
    voice: 'warm synthesized formant hum',
    ingredients: ['Rhubarb', 'Pink grapefruit', 'Pink peppercorn'],
    danceProfile: {
      bounceScale: 0.056,
      swayScale: 0.036,
      tiltScale: 0.095,
      spinSeconds: 9.0,
    },
  },
  passion: {
    id: 'passion',
    accent: '#B87915',
    ink: '#39250D',
    background: '#FAF5E2',
    water: '#D9A43B',
    catalogLeft: '#F8D884',
    catalogRight: '#FFF0C9',
    light: '#FDC273',
    bpm: 120,
    key: 'A minor',
    genre: 'tropical house',
    voice: 'melodic synthesized vocal chops',
    ingredients: ['Passionfruit', 'Kaffir lime leaf', 'Lime'],
    danceProfile: {
      bounceScale: 0.072,
      swayScale: 0.044,
      tiltScale: 0.115,
      spinSeconds: 7.5,
    },
  },
  indigo: {
    id: 'indigo',
    accent: '#6352D8',
    ink: '#17143E',
    background: '#EFEEFC',
    water: '#5145DB',
    catalogLeft: '#CFC8F5',
    catalogRight: '#E6E2FA',
    light: '#A99AFA',
    bpm: 96,
    key: 'F# minor',
    genre: 'dreamy electronic lounge',
    voice: 'airy synthesized vowel hum',
    ingredients: ['Butterfly pea', 'Lemon', 'Lemon verbena'],
    danceProfile: {
      bounceScale: 0.042,
      swayScale: 0.038,
      tiltScale: 0.075,
      spinSeconds: 11.5,
    },
  },
  cucumber: {
    id: 'cucumber',
    accent: '#39886A',
    ink: '#15392A',
    background: '#EAF5EE',
    water: '#57B58C',
    catalogLeft: '#CBE7CE',
    catalogRight: '#EAF4DB',
    light: '#A3E5CC',
    bpm: 88,
    key: 'C major',
    genre: 'organic chill house',
    voice: 'soft synthesized breathy hum',
    ingredients: ['Cucumber', 'Elderflower', 'Sea salt'],
    danceProfile: {
      bounceScale: 0.034,
      swayScale: 0.026,
      tiltScale: 0.058,
      spinSeconds: 13.0,
    },
  },
};

export function setTheme(
  root: HTMLElement,
  flavor: FlavourId,
  afterHours = false,
): void {
  const d = flavorArt[flavor];
  root.style.setProperty('--accent', d.accent);
  root.style.setProperty('--ink', d.ink);
  root.style.setProperty('--scene-bg', d.background);
  root.style.setProperty('--water', d.water);
  root.style.setProperty('--catalog-left', d.catalogLeft);
  root.style.setProperty('--catalog-right', d.catalogRight);
  root.style.setProperty('--flavor-light', d.light);
  root.dataset.flavor = flavor;
  root.dataset.mode = afterHours ? 'after-hours' : 'daylight';
}
