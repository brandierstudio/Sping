import * as THREE from 'three';
import { PRODUCT_MAP } from '../../data/products';
import { bubblesFragmentShader, bubblesVertexShader } from '../../shaders/waterShaders';
import type { FlavourId } from '../../types';

export interface UnderwaterBubblesSystem {
  group: THREE.Group;
  points: THREE.Points;
  setTargetFlavour: (flavour: FlavourId) => void;
  setIntensity: (boost: number) => void;
  update: (time: number, dt: number, pixelRatio: number, waterLevel: number) => void;
  dispose: () => void;
}

const speckVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uWaterLevel;

  attribute float aScale;
  attribute float aPhase;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    // Gentle underwater swirl drift, strictly confined below water surface
    pos.x += sin(uTime * 0.55 + aPhase) * 0.16;
    pos.y = min(uWaterLevel - 0.12, pos.y + cos(uTime * 0.42 + aPhase * 1.3) * 0.08);
    pos.z += cos(uTime * 0.48 + aPhase * 0.9) * 0.12;

    vAlpha = 0.35 + 0.35 * sin(uTime * 0.8 + aPhase);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(aScale * uPixelRatio * (46.0 / max(-mvPos.z, 1.2)), 1.5, 6.5);
  }
`;

const speckFragmentShader = /* glsl */ `
  uniform vec3 uSpeckColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    // Organic irregular seed/peppercorn silhouette
    float d = length(uv * vec2(1.15, 0.9));
    if (d > 0.45) discard;
    float edge = 1.0 - smoothstep(0.28, 0.45, d);
    gl_FragColor = vec4(uSpeckColor, edge * vAlpha * 0.72);
  }
`;

const SPECK_COLORS: Record<FlavourId, string> = {
  rhubarb: '#5E162F',
  passion: '#3B200B',
  indigo: '#1E1866',
  cucumber: '#1B5237',
};

export function createUnderwaterBubbles(
  initialFlavour: FlavourId,
  count: number,
): UnderwaterBubblesSystem {
  const group = new THREE.Group();
  group.name = 'UnderwaterParticles';

  const product = PRODUCT_MAP[initialFlavour];
  const geo = new THREE.BufferGeometry();

  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // Concentrate ~45% of bubbles in rising effervescent streams near the submerged can
    const nearCan = i < count * 0.45;
    const spreadX = nearCan ? 1.65 : 7.8;
    const spreadZ = nearCan ? 1.45 : 3.0;
    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = -3.0 + Math.random() * 2.5;
    positions[i * 3 + 2] = nearCan ? (Math.random() - 0.35) * spreadZ : -1.2 + Math.random() * spreadZ;

    // Weighted toward tiny fine champagne-like carbonation bubbles with sparse medium bubbles
    scales[i] = 0.25 + Math.pow(Math.random(), 2.2) * 0.95;
    speeds[i] = 0.28 + Math.random() * 0.62;
    phases[i] = Math.random() * Math.PI * 2;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const targetTint = new THREE.Color(product.liquidHighlight);
  const currentTint = targetTint.clone();
  const targetDeep = new THREE.Color(product.liquidDeep);
  const currentDeep = targetDeep.clone();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uWaterLevel: { value: -0.42 },
      uBurstBoost: { value: 0 },
      uTintColor: { value: currentTint },
      uDeepColor: { value: currentDeep },
      uOpacity: { value: 0.72 },
    },
    vertexShader: bubblesVertexShader,
    fragmentShader: bubblesFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'UnderwaterBubbles';
  points.renderOrder = 7;
  group.add(points);

  // Subtle suspended underwater botanical fragments (peppercorn/seed/herb specks)
  const speckCount = Math.max(18, Math.round(count * 0.28));
  const speckGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(speckCount * 3);
  const sScales = new Float32Array(speckCount);
  const sPhases = new Float32Array(speckCount);

  for (let i = 0; i < speckCount; i++) {
    sPos[i * 3] = (Math.random() - 0.5) * 6.4;
    sPos[i * 3 + 1] = -2.3 + Math.random() * 1.75;
    sPos[i * 3 + 2] = -0.9 + Math.random() * 2.3;
    sScales[i] = 0.4 + Math.random() * 0.85;
    sPhases[i] = Math.random() * Math.PI * 2;
  }

  speckGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  speckGeo.setAttribute('aScale', new THREE.BufferAttribute(sScales, 1));
  speckGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhases, 1));

  const targetSpeck = new THREE.Color(SPECK_COLORS[initialFlavour]);
  const currentSpeck = targetSpeck.clone();

  const speckMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uWaterLevel: { value: -0.42 },
      uSpeckColor: { value: currentSpeck },
    },
    vertexShader: speckVertexShader,
    fragmentShader: speckFragmentShader,
    transparent: true,
    depthWrite: false,
  });

  const specks = new THREE.Points(speckGeo, speckMat);
  specks.name = 'UnderwaterBotanicalSpecks';
  specks.renderOrder = 6;
  group.add(specks);

  let targetBoost = 0;

  const setTargetFlavour = (flavour: FlavourId) => {
    const p = PRODUCT_MAP[flavour];
    targetTint.set(p.liquidHighlight);
    targetDeep.set(p.liquidDeep);
    targetSpeck.set(SPECK_COLORS[flavour]);
  };

  const setIntensity = (boost: number) => {
    targetBoost = Math.max(0, Math.min(1.5, boost));
  };

  const update = (time: number, dt: number, pixelRatio: number, waterLevel: number) => {
    const clampedDt = Math.min(dt, 0.05);
    const alpha = 1 - Math.exp(-5.0 * clampedDt);
    currentTint.lerp(targetTint, alpha);
    currentDeep.lerp(targetDeep, alpha);
    currentSpeck.lerp(targetSpeck, alpha);

    // Smoothly decay transient impact bubble boost
    targetBoost = Math.max(0, targetBoost - clampedDt * 0.42);
    const currentBoost = THREE.MathUtils.damp(
      mat.uniforms.uBurstBoost.value,
      targetBoost,
      4.5,
      clampedDt,
    );

    mat.uniforms.uTime.value = time;
    mat.uniforms.uPixelRatio.value = pixelRatio;
    mat.uniforms.uWaterLevel.value = waterLevel;
    mat.uniforms.uBurstBoost.value = currentBoost;
    mat.uniforms.uOpacity.value = Math.min(0.95, 0.68 + currentBoost * 0.22);

    speckMat.uniforms.uTime.value = time;
    speckMat.uniforms.uPixelRatio.value = pixelRatio;
    speckMat.uniforms.uWaterLevel.value = waterLevel;
  };

  const dispose = () => {
    geo.dispose();
    mat.dispose();
    speckGeo.dispose();
    speckMat.dispose();
  };

  return {
    group,
    points,
    setTargetFlavour,
    setIntensity,
    update,
    dispose,
  };
}
