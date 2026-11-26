import * as THREE from 'three';
import { PRODUCT_MAP } from '../../data/products';
import type { FlavourId } from '../../types';
import { getLoadedLabelArt } from './assetRegistry';

const labelTextureCache = new Map<FlavourId, THREE.CanvasTexture>();
let condensationNormalCache: THREE.CanvasTexture | null = null;
let condensationRoughnessCache: THREE.CanvasTexture | null = null;
let brushedMetalRoughnessCache: THREE.CanvasTexture | null = null;
let brushedMetalNormalCache: THREE.CanvasTexture | null = null;
const botanicalTextureCache = new Map<string, THREE.CanvasTexture>();

const LABEL_WRAP_PALETTE: Record<
  FlavourId,
  { paperTop: string; paperMid: string; paperBot: string; accentBand: string; wordmark: string }
> = {
  rhubarb: {
    paperTop: '#F8ECEE',
    paperMid: '#F4DFE3',
    paperBot: '#E8BAC8',
    accentBand: '#9B274E',
    wordmark: '#6A1633',
  },
  passion: {
    paperTop: '#FCF4DC',
    paperMid: '#F8E8BE',
    paperBot: '#E7C46E',
    accentBand: '#8C5810',
    wordmark: '#4D2F0A',
  },
  indigo: {
    paperTop: '#F2F1FC',
    paperMid: '#E6E4FA',
    paperBot: '#B6B1F2',
    accentBand: '#2D229E',
    wordmark: '#1D1763',
  },
  cucumber: {
    paperTop: '#EDF6F0',
    paperMid: '#DCEEE3',
    paperBot: '#A8D9BF',
    accentBand: '#1E6947',
    wordmark: '#14442E',
  },
};

function drawPaperTexture(ctx: CanvasRenderingContext2D, w: number, h: number, seedInit: number) {
  let seed = seedInit;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Fine satin coated-paper / litho micro-fiber grain & subtle horizontal aluminium roll lines
  for (let i = 0; i < 900; i++) {
    const y = rand() * h;
    const alpha = i % 2 === 0 ? 0.036 : 0.02;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(38,28,24,${alpha})`;
    ctx.fillRect(0, y, w, 0.8 + rand() * 1.4);
  }

  // Organic archival paper tooth & subtle ink micro-imperfection speckles
  for (let i = 0; i < 3200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 1 + rand() * 1.8;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(55, 42, 36, 0.042)' : 'rgba(255, 252, 248, 0.05)';
    ctx.fillRect(x, y, s, s);
  }

  // Subtle chilled moisture absorption blotches (slightly darker damp zones on real paper wraps)
  for (let i = 0; i < 48; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 24 + rand() * 72;
    const dampGrad = ctx.createRadialGradient(x, y, 2, x, y, r);
    dampGrad.addColorStop(0, 'rgba(32, 24, 28, 0.038)');
    dampGrad.addColorStop(0.65, 'rgba(32, 24, 28, 0.016)');
    dampGrad.addColorStop(1, 'rgba(32, 24, 28, 0)');
    ctx.fillStyle = dampGrad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function createLabelCanvas(flavour: FlavourId): HTMLCanvasElement {
  const product = PRODUCT_MAP[flavour];
  const pal = LABEL_WRAP_PALETTE[flavour];
  const W = 2048;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 1. Rich archival uncoated-satin wrap base (calibrated mid-value so studio lighting never washes to white)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, pal.paperTop);
  baseGrad.addColorStop(0.66, pal.paperMid);
  baseGrad.addColorStop(1, pal.paperBot);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  drawPaperTexture(ctx, W, H, 1009 + product.index * 313);

  // Subtle top/bottom metallic printed hairline bands + subtle chilled edge darkening where wrap meets bare metal
  ctx.fillStyle = pal.accentBand;
  ctx.fillRect(0, 0, W, 12);
  ctx.fillRect(0, H - 14, W, 14);

  const topCrimpShade = ctx.createLinearGradient(0, 12, 0, 52);
  topCrimpShade.addColorStop(0, 'rgba(26, 20, 24, 0.14)');
  topCrimpShade.addColorStop(1, 'rgba(26, 20, 24, 0)');
  ctx.fillStyle = topCrimpShade;
  ctx.fillRect(0, 12, W, 40);

  const botCrimpShade = ctx.createLinearGradient(0, H - 56, 0, H - 14);
  botCrimpShade.addColorStop(0, 'rgba(26, 20, 24, 0)');
  botCrimpShade.addColorStop(1, 'rgba(26, 20, 24, 0.16)');
  ctx.fillStyle = botCrimpShade;
  ctx.fillRect(0, H - 56, W, 42);

  ctx.strokeStyle = `${product.ink}2C`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.lineTo(W, 32);
  ctx.moveTo(0, H - 34);
  ctx.lineTo(W, H - 34);
  ctx.stroke();

  // 2. High-resolution naturalist botanical artwork centered on the front face (x = 1024)
  const artImg = getLoadedLabelArt(flavour);
  if (artImg && artImg.naturalWidth > 0) {
    const sx = artImg.naturalWidth * 0.08;
    const sy = artImg.naturalHeight * 0.07;
    const sw = artImg.naturalWidth * 0.84;
    const sh = artImg.naturalHeight * 0.86;

    const artW = 730;
    const artH = 770;
    const artCanvas = document.createElement('canvas');
    artCanvas.width = artW;
    artCanvas.height = artH;
    const aCtx = artCanvas.getContext('2d')!;
    aCtx.imageSmoothingEnabled = true;
    aCtx.imageSmoothingQuality = 'high';
    aCtx.drawImage(artImg, sx, sy, sw, sh, 0, 0, artW, artH);

    // Soft feathered elliptical alpha mask so artwork prints organically into the coated wrap
    aCtx.globalCompositeOperation = 'destination-in';
    const maskGrad = aCtx.createRadialGradient(
      artW * 0.5,
      artH * 0.48,
      artW * 0.3,
      artW * 0.5,
      artH * 0.5,
      artW * 0.54,
    );
    maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
    maskGrad.addColorStop(0.78, 'rgba(0,0,0,0.98)');
    maskGrad.addColorStop(0.94, 'rgba(0,0,0,0.42)');
    maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = maskGrad;
    aCtx.fillRect(0, 0, artW, artH);

    // Multiply pass embeds rich offset litho ink directly into paper substrate
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.96;
    ctx.drawImage(artCanvas, W * 0.5 - artW * 0.5, 34, artW, artH);
    ctx.restore();

    // Crisp color highlight pass restores crisp botanical petals & fruit contrast
    ctx.save();
    ctx.globalAlpha = 0.36;
    ctx.drawImage(artCanvas, W * 0.5 - artW * 0.5, 34, artW, artH);
    ctx.restore();

    // Subtle secondary botanical wrap echoes peeking around left/right shoulders of the cylinder
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.32;
    ctx.drawImage(artCanvas, W * 0.5 - artW * 0.5 - 495, 112, artW * 0.72, artH * 0.72);
    ctx.drawImage(artCanvas, W * 0.5 + 160, 112, artW * 0.72, artH * 0.72);
    ctx.restore();
  } else {
    drawFallbackBotanicalIllustration(ctx, flavour, product.liquid, product.liquidDeep);
  }

  // Soft tonal wash in lower quarter so the lower-third wordmark stays crisp even underwater
  const lowerWash = ctx.createLinearGradient(0, 665, 0, H);
  lowerWash.addColorStop(0, 'rgba(255,255,255,0)');
  lowerWash.addColorStop(0.45, `${pal.paperMid}C6`);
  lowerWash.addColorStop(1, `${pal.paperBot}E6`);
  ctx.fillStyle = lowerWash;
  ctx.fillRect(W * 0.24, 665, W * 0.52, H - 665);

  // 3. Crisp Composited Typography on Front Face (centered at x = 1024)
  ctx.save();
  ctx.textAlign = 'center';

  ctx.fillStyle = `${product.ink}CC`;
  ctx.font = '600 19px "JetBrains Mono", monospace';
  ctx.fillText(`COLD-INFUSED BOTANICAL SODA  ·  N°0${product.index}`, W * 0.5, 64);

  // Iconic bold editorial serif "sprig." with sharp print registration
  ctx.fillStyle = pal.wordmark;
  ctx.shadowColor = `${pal.paperTop}E6`;
  ctx.shadowBlur = 12;
  ctx.font = '900 172px "Fraunces", Georgia, serif';
  ctx.fillText('sprig.', W * 0.5, 836);
  ctx.shadowBlur = 0;

  // Fine italic flavour subtitle beneath wordmark
  ctx.fillStyle = product.ink;
  ctx.font = 'italic 600 40px "Fraunces", Georgia, serif';
  ctx.fillText(`${product.name} ${product.subtitle}`, W * 0.5, 898);

  ctx.fillStyle = `${product.ink}D2`;
  ctx.font = '600 19px "JetBrains Mono", monospace';
  ctx.fillText(
    `${product.volume} ML  ·  ${product.calories} KCAL  ·  BATCH NO.${product.batch}`,
    W * 0.5,
    946,
  );
  ctx.restore();

  // 4. Authentic Rear Beverage Label (near UV seam at x = 0..420 and x = 1628..2048)
  ctx.save();
  ctx.fillStyle = product.ink;
  ctx.textAlign = 'left';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('COLD-STEEPED BOTANICALS', 64, 154);

  ctx.font = '700 38px "Fraunces", Georgia, serif';
  ctx.fillText(product.name, 64, 212);
  ctx.font = 'italic 500 28px "Fraunces", Georgia, serif';
  ctx.fillStyle = product.liquidDeep;
  ctx.fillText(product.subtitle, 64, 250);

  ctx.font = '400 22px "DM Sans", sans-serif';
  ctx.fillStyle = `${product.ink}DF`;
  const lines = wrapText(product.description, 32);
  lines.forEach((line, idx) => {
    ctx.fillText(line, 64, 308 + idx * 32);
  });

  ctx.fillStyle = `${product.ink}B2`;
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText('BOTANICAL INFUSION', 64, 520);
  ctx.fillStyle = product.ink;
  ctx.font = '500 22px "DM Sans", sans-serif';
  ctx.fillText(product.botanicals.join('  ·  '), 64, 558);

  const rxStart = 1624;
  ctx.fillStyle = product.ink;
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText('TYPICAL VALUES / 330ML', rxStart, 154);

  const rows: Array<[string, string]> = [
    ['Energy', `${product.calories} kcal`],
    ['Sugars', `${product.sugar} g`],
    ['Fizz', product.fizz],
    ['Carbonation', product.co2 ? `${product.co2.toFixed(1)} vol` : 'Fine mineral'],
    ['Batch', `No.${product.batch}`],
    ['Volume', `${product.volume} ml`],
  ];

  rows.forEach(([k, v], i) => {
    const ry = 204 + i * 44;
    ctx.fillStyle = `${product.ink}9E`;
    ctx.font = '500 19px "DM Sans", sans-serif';
    ctx.fillText(k, rxStart, ry);
    ctx.fillStyle = product.ink;
    ctx.font = '600 19px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(v, 1984, ry);
    ctx.textAlign = 'left';
    ctx.strokeStyle = `${product.ink}22`;
    ctx.beginPath();
    ctx.moveTo(rxStart, ry + 14);
    ctx.lineTo(1984, ry + 14);
    ctx.stroke();
  });

  ctx.fillStyle = `${product.ink}D6`;
  let bx = 1664;
  for (let i = 0; i < 42; i++) {
    const bw = ((i * 7 + product.batch) % 3) * 1.4 + 2;
    ctx.fillRect(bx, 740, bw, 118);
    bx += bw + ((i % 2) + 2.4);
  }
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText(`5 060${product.batch} 3300${product.index}`, 1670, 886);
  ctx.restore();

  // Subtle moisture-wet micro-dots baked softly into albedo so condensed beads feel optically integrated into the paper
  let mSeed = 4093 + product.index * 521;
  const mRand = () => {
    mSeed = (mSeed * 16807) % 2147483647;
    return (mSeed - 1) / 2147483646;
  };
  ctx.save();
  for (let i = 0; i < 210; i++) {
    const dx = mRand() * W;
    const dy = mRand() * H;
    const dr = 3 + mRand() * 9;
    ctx.fillStyle = 'rgba(20, 12, 16, 0.045)';
    ctx.beginPath();
    ctx.ellipse(dx, dy, dr, dr * 1.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return canvas;
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      lines.push(current.trim());
      current = word;
    } else {
      current = `${current} ${word}`.trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawFallbackBotanicalIllustration(
  ctx: CanvasRenderingContext2D,
  flavour: FlavourId,
  liquid: string,
  liquidDeep: string,
) {
  ctx.save();
  ctx.translate(1024, 380);
  const grad = ctx.createRadialGradient(0, 0, 20, 0, 0, 280);
  grad.addColorStop(0, liquid);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(0, 0, 280, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.72;
  ctx.fillStyle = liquidDeep;
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2 + (flavour === 'indigo' ? 0.3 : 0));
    ctx.beginPath();
    ctx.ellipse(0, -110, 48, 120, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function invalidateLabelTextureCache(): void {
  labelTextureCache.forEach((tex) => tex.dispose());
  labelTextureCache.clear();
}

export function getCanLabelTexture(
  flavour: FlavourId,
  maxAnisotropy = 8,
): THREE.CanvasTexture {
  const existing = labelTextureCache.get(flavour);
  if (existing) return existing;

  const canvas = createLabelCanvas(flavour);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  labelTextureCache.set(flavour, texture);
  return texture;
}

/**
 * High-resolution 1024x1024 chilled condensation normal & roughness maps (NoColorSpace).
 * Models dense fridge micro-dew mist, clustered water beads of varying diameter,
 * beads pooling along upper/lower edges, surface-tension teardrop bulge, and glossy gravity runoff streaks.
 */
export function getCondensationMaps(maxAnisotropy = 4): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (condensationNormalCache && condensationRoughnessCache) {
    return {
      normalMap: condensationNormalCache,
      roughnessMap: condensationRoughnessCache,
    };
  }

  const size = 1024;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  // Flat tangent-space normal base (128,128,255) & chilled matte-satin frost roughness (~0.48)
  nCtx.fillStyle = 'rgb(128, 128, 255)';
  nCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = 'rgb(124, 124, 124)';
  rCtx.fillRect(0, 0, size, size);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. Dense chilled micro-frost mist patches (raises roughness on cold dry-mist areas)
  for (let i = 0; i < 520; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 14 + rand() * 54;
    const grad = rCtx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(176,176,176,0.22)');
    grad.addColorStop(1, 'rgba(124,124,124,0)');
    rCtx.fillStyle = grad;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  const imgData = nCtx.getImageData(0, 0, size, size);
  const data = imgData.data;

  const stampBead = (cx: number, cy: number, rx: number, ry: number, normalStrength = 0.92) => {
    // Low-roughness mirror-wet water footprint
    const rGrad = rCtx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry) * 1.2);
    rGrad.addColorStop(0, 'rgb(8, 8, 8)');
    rGrad.addColorStop(0.75, 'rgb(18, 18, 18)');
    rGrad.addColorStop(1, 'rgba(124, 124, 124, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.ellipse(cx, cy, rx * 1.15, ry * 1.15, 0, 0, Math.PI * 2);
    rCtx.fill();

    // Hemispherical normal cap with slight bottom-heavy gravity teardrop bulge
    const minX = Math.max(0, Math.floor(cx - rx - 1));
    const maxX = Math.min(size - 1, Math.ceil(cx + rx + 1));
    const minY = Math.max(0, Math.floor(cy - ry - 1));
    const maxY = Math.min(size - 1, Math.ceil(cy + ry + 1));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.0) {
          const nz = Math.sqrt(Math.max(0.06, 1.0 - d2));
          const nx = dx * normalStrength;
          const ny = -(dy - 0.14 * (1.0 - d2)) * normalStrength;
          const idx = (y * size + x) * 4;
          data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
          data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
          data[idx + 3] = 255;
        }
      }
    }
  };

  // 2. Vertical gravity condensation run-off streaks (glossy clear track + leading teardrop bead at bottom!)
  for (let s = 0; s < 22; s++) {
    const sx = rand() * size;
    const sy = 40 + rand() * size * 0.52;
    const len = 85 + rand() * 260;
    const midX = sx + (rand() - 0.5) * 14;
    const endX = sx + (rand() - 0.5) * 12;
    const endY = Math.min(size - 28, sy + len);

    const trailGrad = rCtx.createLinearGradient(sx, sy, endX, endY);
    trailGrad.addColorStop(0, 'rgba(30,30,30,0.12)');
    trailGrad.addColorStop(0.65, 'rgba(18,18,18,0.58)');
    trailGrad.addColorStop(1, 'rgba(10,10,10,0.88)');
    rCtx.strokeStyle = trailGrad;
    rCtx.lineWidth = 2.6 + rand() * 3.8;
    rCtx.lineCap = 'round';
    rCtx.beginPath();
    rCtx.moveTo(sx, sy);
    rCtx.quadraticCurveTo(midX, (sy + endY) * 0.5, endX, endY);
    rCtx.stroke();

    // Leading heavy teardrop bead at the tip of the runoff streak
    const leadRx = 5.5 + rand() * 4.5;
    stampBead(endX, endY, leadRx, leadRx * 1.48, 0.96);
  }

  // 3. Dense micro-condensation + clustered droplet colonies + edge-pooling beads
  // 26 natural condensation clusters across the chilled wrap
  for (let c = 0; c < 26; c++) {
    const clusterX = rand() * size;
    const clusterY = rand() * size;
    const clusterR = 32 + rand() * 68;
    const countInCluster = 16 + Math.floor(rand() * 22);
    for (let j = 0; j < countInCluster; j++) {
      const a = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * clusterR;
      const bx = (clusterX + Math.cos(a) * dist + size) % size;
      const by = Math.max(6, Math.min(size - 6, clusterY + Math.sin(a) * dist));
      const tier = rand();
      const rx = tier < 0.72 ? 1.4 + rand() * 2.6 : tier < 0.94 ? 3.4 + rand() * 4.2 : 6.8 + rand() * 5.2;
      stampBead(bx, by, rx, rx * (1.04 + rand() * 0.42), 0.9);
    }
  }

  // Scattered global fine micro-dew across the whole wrap (so can feels thoroughly ice-cold)
  for (let i = 0; i < 980; i++) {
    const cx = rand() * size;
    // Slight weighting toward upper shoulder edge & lower rim edge where moisture gathers
    const edgeRoll = rand();
    const cy =
      edgeRoll < 0.14
        ? 8 + rand() * 74
        : edgeRoll < 0.24
          ? size - 82 + rand() * 74
          : rand() * size;
    const tier = rand();
    const rx =
      tier < 0.74
        ? 1.2 + rand() * 2.4
        : tier < 0.95
          ? 3.2 + rand() * 4.4
          : 6.8 + rand() * 5.8;
    stampBead(cx, cy, rx, rx * (1.03 + rand() * 0.48), 0.88);
  }

  nCtx.putImageData(imgData, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = maxAnisotropy;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  condensationNormalCache = normalMap;
  condensationRoughnessCache = roughnessMap;

  return { normalMap, roughnessMap };
}

export function getBrushedMetalMaps(): {
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  if (brushedMetalRoughnessCache && brushedMetalNormalCache) {
    return {
      roughnessMap: brushedMetalRoughnessCache,
      normalMap: brushedMetalNormalCache,
    };
  }

  const size = 512;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;

  let seed = 2049;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  rCtx.fillStyle = 'rgb(58, 58, 58)';
  rCtx.fillRect(0, 0, size, size);

  nCtx.fillStyle = 'rgb(128, 128, 255)';
  nCtx.fillRect(0, 0, size, size);

  // Fine lathe-turned circumferential aluminium brushing streaks + subtle chilled imperfection mottling
  for (let y = 0; y < size; y++) {
    const v = 42 + Math.floor(Math.sin(y * 2.3) * 11 + rand() * 32);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(0, y, size, 1);

    const ny = 120 + Math.floor(rand() * 16);
    nCtx.fillStyle = `rgb(128,${ny},255)`;
    nCtx.fillRect(0, y, size, 1);
  }

  // Subtle chilled condensation mist smudges on bare metal shoulder
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 36;
    const grad = rCtx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(138,138,138,0.18)');
    grad.addColorStop(1, 'rgba(58,58,58,0)');
    rCtx.fillStyle = grad;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  const rTex = new THREE.CanvasTexture(rCanvas);
  rTex.colorSpace = THREE.NoColorSpace;
  rTex.wrapS = THREE.RepeatWrapping;
  rTex.wrapT = THREE.RepeatWrapping;
  rTex.needsUpdate = true;

  const nTex = new THREE.CanvasTexture(nCanvas);
  nTex.colorSpace = THREE.NoColorSpace;
  nTex.wrapS = THREE.RepeatWrapping;
  nTex.wrapT = THREE.RepeatWrapping;
  nTex.needsUpdate = true;

  brushedMetalRoughnessCache = rTex;
  brushedMetalNormalCache = nTex;
  return { roughnessMap: rTex, normalMap: nTex };
}

export function getBrushedMetalRoughnessMap(): THREE.CanvasTexture {
  return getBrushedMetalMaps().roughnessMap;
}

/**
 * High-detail 512x512 botanical slice textures with layered pulp vesicles,
 * realistic fibrous pith, glossy seeds, and translucent radial depth.
 */
export function getCitrusSliceTexture(
  kind: 'grapefruit' | 'lime' | 'lemon' | 'cucumber' | 'passionfruit',
): THREE.CanvasTexture {
  const cached = botanicalTextureCache.get(kind);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  let seed = 6151 + kind.length * 97;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  ctx.clearRect(0, 0, size, size);

  if (kind === 'cucumber') {
    // Deep textured dark emerald skin
    const skinGrad = ctx.createRadialGradient(c, c, c * 0.86, c, c, c);
    skinGrad.addColorStop(0, '#2C7B50');
    skinGrad.addColorStop(0.5, '#1D5C39');
    skinGrad.addColorStop(1, '#123D24');
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.fill();

    // Crisp translucent pale green flesh with subtle vascular dots
    const flesh = ctx.createRadialGradient(c, c, 10, c, c, c * 0.91);
    flesh.addColorStop(0, '#EBFBF0');
    flesh.addColorStop(0.45, '#D4F3DF');
    flesh.addColorStop(0.78, '#B8E7CA');
    flesh.addColorStop(0.95, '#7FC69E');
    flesh.addColorStop(1, '#2D7B51');
    ctx.fillStyle = flesh;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.91, 0, Math.PI * 2);
    ctx.fill();

    // 3-lobed translucent seed gel chambers
    for (let lobe = 0; lobe < 3; lobe++) {
      const la = (lobe / 3) * Math.PI * 2;
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(la);
      ctx.fillStyle = 'rgba(138, 206, 164, 0.34)';
      ctx.beginPath();
      ctx.ellipse(c * 0.25, 0, c * 0.24, c * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Translucent glossy teardrop cucumber seeds
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (rand() - 0.5) * 0.12;
      const dist = c * (0.24 + (i % 2) * 0.14);
      ctx.save();
      ctx.translate(c + Math.cos(a) * dist, c + Math.sin(a) * dist);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(246, 253, 248, 0.92)';
      ctx.strokeStyle = 'rgba(128, 190, 152, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (kind === 'passionfruit') {
    // Dark plum-burgundy leathery rind
    const rind = ctx.createRadialGradient(c, c, c * 0.78, c, c, c);
    rind.addColorStop(0, '#72284A');
    rind.addColorStop(0.6, '#4D1631');
    rind.addColorStop(1, '#310B1E');
    ctx.fillStyle = rind;
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.fill();

    // Creamy-blush inner pith wall
    ctx.fillStyle = '#F5E7CE';
    ctx.beginPath();
    ctx.arc(c, c, c * 0.87, 0, Math.PI * 2);
    ctx.fill();

    // Glistening golden-amber passionfruit pulp cavity
    const pulp = ctx.createRadialGradient(c, c, 12, c, c, c * 0.77);
    pulp.addColorStop(0, '#FFCA4A');
    pulp.addColorStop(0.55, '#E49918');
    pulp.addColorStop(0.88, '#B86A08');
    pulp.addColorStop(1, '#7D4104');
    ctx.fillStyle = pulp;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.77, 0, Math.PI * 2);
    ctx.fill();

    // Glossy jelly arils + dark obsidian seeds with wet specular glints
    for (let i = 0; i < 42; i++) {
      const a = i * 2.39996;
      const dist = Math.sqrt(i / 42) * c * 0.64;
      const sx = c + Math.cos(a) * dist;
      const sy = c + Math.sin(a) * dist;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a + (rand() - 0.5) * 0.6);

      // Amber translucent aril sac
      ctx.fillStyle = 'rgba(255, 198, 58, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dark seed kernel
      ctx.fillStyle = '#241208';
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wet studio catchlight
      ctx.fillStyle = 'rgba(255, 250, 232, 0.78)';
      ctx.beginPath();
      ctx.ellipse(-4, -2.5, 4.2, 2.0, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    const palette =
      kind === 'grapefruit'
        ? {
            rindOuter: '#D9566F',
            rindInner: '#EE8699',
            pith: '#FDF2F4',
            pulpDark: '#B82B54',
            pulpMid: '#D9436D',
            pulpLight: '#F382A0',
          }
        : kind === 'lime'
          ? {
              rindOuter: '#2F722C',
              rindInner: '#56A445',
              pith: '#F2F9EB',
              pulpDark: '#5BA42F',
              pulpMid: '#82C74B',
              pulpLight: '#B6E683',
            }
          : {
              rindOuter: '#D9B11C',
              rindInner: '#F1D44A',
              pith: '#FEFBEA',
              pulpDark: '#D8B420',
              pulpMid: '#F2D64A',
              pulpLight: '#FAF09D',
            };

    // Outer zest rind
    const rindGrad = ctx.createRadialGradient(c, c, c * 0.88, c, c, c);
    rindGrad.addColorStop(0, palette.rindInner);
    rindGrad.addColorStop(1, palette.rindOuter);
    ctx.fillStyle = rindGrad;
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.fill();

    // Fibrous white pith ring
    ctx.fillStyle = palette.pith;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Radial juicy citrus segments with individual pulp vesicles
    const segments = 10;
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2 + 0.055;
      const a1 = ((i + 1) / segments) * Math.PI * 2 - 0.055;
      const segGrad = ctx.createRadialGradient(c, c, 12, c, c, c * 0.83);
      segGrad.addColorStop(0, palette.pulpLight);
      segGrad.addColorStop(0.55, i % 2 === 0 ? palette.pulpMid : palette.pulpDark);
      segGrad.addColorStop(1, palette.pulpDark);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, c * 0.83, a0, a1);
      ctx.closePath();
      ctx.fillStyle = segGrad;
      ctx.fill();
      ctx.clip();

      // Translucent juice vesicles inside each wedge
      for (let v = 0; v < 26; v++) {
        const va = a0 + (a1 - a0) * rand();
        const vd = 26 + rand() * (c * 0.72);
        const vx = c + Math.cos(va) * vd;
        const vy = c + Math.sin(va) * vd;
        ctx.fillStyle = v % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)';
        ctx.beginPath();
        ctx.ellipse(vx, vy, 10 + rand() * 8, 3.5 + rand() * 2.5, va, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Center pith star
    ctx.fillStyle = palette.pith;
    ctx.beginPath();
    ctx.arc(c, c, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  botanicalTextureCache.set(kind, tex);
  return tex;
}
