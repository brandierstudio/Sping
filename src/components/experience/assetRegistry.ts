import rhubarbArtUrl from '../../assets/images/label_art_rhubarb_1795604396370.jpg';
import passionArtUrl from '../../assets/images/label_art_passion_1795604396672.jpg';
import indigoArtUrl from '../../assets/images/label_art_indigo_1795604398730.jpg';
import cucumberArtUrl from '../../assets/images/label_art_cucumber_1795604401712.jpg';
import kraftTrayUrl from '../../assets/images/kraft_tray_moulded_1795604401956.jpg';
import introCutoutRhubarbUrl from '../../assets/images/intro_cutout_rhubarb.png';
import introCutoutPassionUrl from '../../assets/images/intro_cutout_passion.png';
import introCutoutIndigoUrl from '../../assets/images/intro_cutout_indigo.png';
import introCutoutCucumberUrl from '../../assets/images/intro_cutout_cucumber.png';
import type { FlavourId } from '../../types';

export const LABEL_ART_URLS: Record<FlavourId, string> = {
  rhubarb: rhubarbArtUrl,
  passion: passionArtUrl,
  indigo: indigoArtUrl,
  cucumber: cucumberArtUrl,
};

export const INTRO_BOTANICAL_CUTOUT_URLS: Record<FlavourId, string> = {
  rhubarb: introCutoutRhubarbUrl,
  passion: introCutoutPassionUrl,
  indigo: introCutoutIndigoUrl,
  cucumber: introCutoutCucumberUrl,
};

export const KRAFT_TRAY_IMAGE_URL = kraftTrayUrl;

const loadedImages = new Map<FlavourId, HTMLImageElement>();
let preloadPromise: Promise<void> | null = null;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

export function getLoadedLabelArt(flavour: FlavourId): HTMLImageElement | null {
  return loadedImages.get(flavour) ?? null;
}

export async function preloadFlavourLabelArt(flavour: FlavourId): Promise<void> {
  if (loadedImages.has(flavour)) return;
  try {
    const img = await loadImage(LABEL_ART_URLS[flavour]);
    loadedImages.set(flavour, img);
  } catch {
    // Fallback procedural illustration remains available if image fails to decode
  }
}

export function preloadAllLabelArt(): Promise<void> {
  if (preloadPromise) return preloadPromise;

  const flavours: FlavourId[] = ['rhubarb', 'passion', 'indigo', 'cucumber'];
  preloadPromise = Promise.all(flavours.map((flavour) => preloadFlavourLabelArt(flavour))).then(
    () => undefined,
  );

  return preloadPromise;
}
