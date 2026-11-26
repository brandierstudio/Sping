import { FLAVOUR_ORDER } from '../../data/products';
import type { FlavourId } from '../../types';

const BASE = '/optimized/packshots/';
const CACHE = 'sprig-canonical-packshots-v3';
const keyFor = (flavour: FlavourId, software: boolean) =>
  new URL(BASE + 'runtime-v3-' + (software ? 'low-' : 'high-') + flavour, location.origin).href;

async function request(url: string, timeout = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  try { return await fetch(url, { signal: controller.signal }); }
  finally { window.clearTimeout(timer); }
}
async function openCache(): Promise<Cache | null> {
  try { return typeof caches !== 'undefined' ? await caches.open(CACHE) : null; }
  catch { return null; }
}

export async function loadPackshots(
  software: boolean,
  publish: (flavour: FlavourId, url: string) => void,
): Promise<Set<FlavourId>> {
  const available = new Set<FlavourId>();
  let manifest: Record<string, unknown> = {};
  try {
    const response = await request(BASE + 'manifest.json', 2500);
    if (response.ok && response.headers.get('content-type')?.includes('json')) {
      const parsed = await response.json();
      if (parsed?.files && typeof parsed.files === 'object') manifest = parsed.files;
    }
  } catch { /* Static bake is optional. */ }
  const cache = await openCache();
  await Promise.all(FLAVOUR_ORDER.map(async (flavour) => {
    const filename = manifest[flavour];
    if (typeof filename === 'string' && /^[a-z]+-[a-f0-9]{12}\.webp$/.test(filename)) {
      try {
        const response = await request(BASE + filename);
        if (response.ok && response.headers.get('content-type')?.startsWith('image/')) {
          const blob = await response.blob();
          if (blob.size > 1000) {
            publish(flavour, URL.createObjectURL(blob)); available.add(flavour); return;
          }
        }
      } catch { /* Try persisted runtime art. */ }
    }
    try {
      const response = await cache?.match(keyFor(flavour, software));
      if (response && response.headers.get('content-type')?.startsWith('image/')) {
        const blob = await response.blob();
        if (blob.size > 1000) { publish(flavour, URL.createObjectURL(blob)); available.add(flavour); }
      }
    } catch { /* Private storage must never block entry. */ }
  }));
  return available;
}
export async function savePackshot(flavour: FlavourId, dataUrl: string, software: boolean): Promise<void> {
  try {
    const cache = await openCache();
    if (!cache || !/^data:image\/(webp|png);base64,/.test(dataUrl)) return;
    const blob = await (await fetch(dataUrl)).blob();
    if (blob.size > 1000) await cache.put(keyFor(flavour, software), new Response(blob, {
      headers: { 'Content-Type': blob.type },
    }));
  } catch { /* Optional optimization only. */ }
}
