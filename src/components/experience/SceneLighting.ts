import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { PRODUCT_MAP } from '../../data/products';
import type { FlavourId } from '../../types';

export interface SceneLightingRig {
  group: THREE.Group;
  envTexture: THREE.Texture;
  setTargetFlavour: (flavour: FlavourId) => void;
  update: (
    dt: number,
    nightMood?: number,
    musicEnergy?: number,
    reducedMotion?: boolean,
  ) => void;
  dispose: () => void;
}

/**
 * Generates a high-contrast photographic strip softbox texture with crisp luminous core
 * and smooth feathering so aluminium cylinders get real commercial highlight rolloff.
 */
function createSoftboxGradientTexture(
  coreHex: string,
  midHex: string,
  edgeHex: string,
): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, h * 0.58);
  grad.addColorStop(0, coreHex);
  grad.addColorStop(0.48, coreHex);
  grad.addColorStop(0.78, midHex);
  grad.addColorStop(0.96, edgeHex);
  grad.addColorStop(1, '#6C7078');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a neutral, broad commercial tabletop studio PMREM environment:
 * - Smooth mid-tone studio cyclorama dome preventing stark near-black mirror bands on brushed aluminum
 * - Broad softbox panels with gentle feathered luminance falloff (zero clipped white blowout)
 * - Soft mid-gray shaping flags for authentic metallic edge definition without harsh black stripes
 * - Overhead broad diffuser scrim for natural brushed-silver lid and pull-tab reflections
 */
export function createStudioEnvironmentTexture(renderer: THREE.WebGLRenderer): {
  texture: THREE.Texture;
  dispose: () => void;
} {
  const studioScene = new THREE.Scene();
  studioScene.background = new THREE.Color('#7C8088');

  const domeGeo = new THREE.SphereGeometry(24, 28, 18);
  const domeMat = new THREE.MeshBasicMaterial({
    color: '#888C94',
    side: THREE.BackSide,
  });
  studioScene.add(new THREE.Mesh(domeGeo, domeMat));

  const warmSoftTex = createSoftboxGradientTexture('#FFFFFF', '#E6E4DF', '#A8ACB2');
  const coolSoftTex = createSoftboxGradientTexture('#FFFFFF', '#E3E9F2', '#A4AAB4');
  const broadDiffTex = createSoftboxGradientTexture('#F7F8FA', '#D6DAE0', '#969BA4');

  const panelDisposables: Array<{ dispose: () => void }> = [
    domeGeo,
    domeMat,
    warmSoftTex,
    coolSoftTex,
    broadDiffTex,
  ];

  const addSoftbox = (
    w: number,
    h: number,
    map: THREE.Texture | null,
    colorHex: string,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0],
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      map: map ?? undefined,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    studioScene.add(mesh);
    panelDisposables.push(geo, mat);
  };

  // Broad left studio softbox + subtle mid-slate shaping flag (never near-black)
  addSoftbox(4.8, 13.5, warmSoftTex, '#FFFFFF', 2.25, [-6.4, 1.8, 4.4]);
  addSoftbox(2.2, 11.0, null, '#4A4E58', 1.0, [-3.6, 1.0, 6.6]);

  // Broad right studio key softbox + gentle shaping flag for silver cylindrical rolloff
  addSoftbox(5.2, 14.0, coolSoftTex, '#FFFFFF', 2.45, [6.2, 2.2, 4.6]);
  addSoftbox(2.0, 10.5, null, '#505560', 1.0, [3.4, 1.0, 6.6]);

  // Rear 45-degree rim diffusers for clean aluminum shoulder & seam separation
  addSoftbox(3.2, 12.0, broadDiffTex, '#FFFDF9', 2.15, [-5.6, 2.8, -5.2]);
  addSoftbox(3.4, 11.5, broadDiffTex, '#F4F8FF', 2.05, [5.6, 2.5, -5.0]);

  // Soft front bounce card so botanical printed labels remain legible and vivid
  addSoftbox(6.4, 8.2, broadDiffTex, '#ECEFF4', 1.28, [0.0, 1.4, 8.8]);

  // Broad overhead studio softbox diffuser (gives smooth silver gradient across lid & rolled rim)
  addSoftbox(12.5, 10.0, warmSoftTex, '#FFFFFF', 2.1, [-0.8, 9.2, 1.2]);
  addSoftbox(4.6, 8.4, broadDiffTex, '#F7F8FA', 1.85, [3.4, 8.8, -2.0]);
  addSoftbox(3.0, 7.0, null, '#62666F', 1.0, [4.8, 8.2, 2.4]);

  // Neutral studio table bounce underneath
  addSoftbox(18.0, 18.0, null, '#A0A5AE', 0.96, [0, -7.8, 0]);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  // Balanced sigma (0.036) yields smooth broad studio reflections without harsh chrome striping
  const envTarget = pmremGenerator.fromScene(studioScene, 0.036);
  pmremGenerator.dispose();
  panelDisposables.forEach((d) => d.dispose());

  return {
    texture: envTarget.texture,
    dispose: () => envTarget.dispose(),
  };
}

const _dayKeyColor = new THREE.Color('#FFFBF4');
const _dayRimColor = new THREE.Color('#FFFFFF');
const _dayHemiSky = new THREE.Color('#F5F7FB');
const _nightHemiSky = new THREE.Color('#343046');
const _tmpColor = new THREE.Color();

export function createSceneLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  initialFlavour: FlavourId,
  isSoftwareGl: boolean,
): SceneLightingRig {
  const group = new THREE.Group();
  group.name = 'StudioLightingRig';

  const product = PRODUCT_MAP[initialFlavour];

  const studioEnv = createStudioEnvironmentTexture(renderer);
  scene.environment = studioEnv.texture;

  // Balanced studio key light sculpting cylinder & condensation without bleaching label
  const keyLight = new THREE.DirectionalLight('#FFFBF4', 1.45);
  keyLight.position.set(3.8, 6.6, 5.1);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 18;
  const d = 4.2;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.016;
  group.add(keyLight);

  // Soft studio hemisphere fill
  const hemiLight = new THREE.HemisphereLight('#F5F7FB', product.liquid, 0.56);
  hemiLight.position.set(0, 8, 0);
  group.add(hemiLight);

  // Clean studio rim kicker light for silver shoulder & rim separation
  const rimLight = new THREE.DirectionalLight('#FFFFFF', 1.18);
  rimLight.position.set(-4.6, 4.8, -3.6);
  group.add(rimLight);

  // Upward liquid caustic bounce illuminating submerged can wall & ice cube bevels
  const bounceLight = new THREE.PointLight(product.liquidHighlight, 1.05, 8.5, 1.8);
  bounceLight.position.set(0.15, -1.2, 2.2);
  group.add(bounceLight);

  // Subtle After Hours bar back-spot
  const barBackLight = new THREE.PointLight(product.night.rimColor, 0, 9.0, 1.7);
  barBackLight.position.set(2.4, 2.2, -3.0);
  group.add(barBackLight);

  const rectLights: THREE.RectAreaLight[] = [];
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();

    const softboxRight = new THREE.RectAreaLight('#FFFDF8', 1.95, 2.0, 6.2);
    softboxRight.position.set(3.6, 1.7, 2.8);
    softboxRight.lookAt(0, 0.2, 0);
    group.add(softboxRight);
    rectLights.push(softboxRight);

    const softboxLeft = new THREE.RectAreaLight('#F2F7FF', 1.55, 1.9, 5.8);
    softboxLeft.position.set(-3.7, 1.5, 2.3);
    softboxLeft.lookAt(0, 0.15, 0);
    group.add(softboxLeft);
    rectLights.push(softboxLeft);
  }

  scene.add(group);

  const currentDayFog = new THREE.Color(product.background);
  const targetDayFog = new THREE.Color(product.background);
  const currentNightFog = new THREE.Color(product.night.background);
  const targetNightFog = new THREE.Color(product.night.background);

  const currentGround = new THREE.Color(product.liquid);
  const targetGround = new THREE.Color(product.liquid);
  const currentBounce = new THREE.Color(product.liquidHighlight);
  const targetBounce = new THREE.Color(product.liquidHighlight);

  const currentNightKey = new THREE.Color(product.night.keyColor);
  const targetNightKey = new THREE.Color(product.night.keyColor);
  const currentNightRim = new THREE.Color(product.night.rimColor);
  const targetNightRim = new THREE.Color(product.night.rimColor);
  const currentNightGlow = new THREE.Color(product.night.liquidGlow);
  const targetNightGlow = new THREE.Color(product.night.liquidGlow);

  scene.fog = new THREE.Fog(currentDayFog.clone(), 9.5, 24.0);

  const setTargetFlavour = (flavour: FlavourId) => {
    const p = PRODUCT_MAP[flavour];
    targetDayFog.set(p.background);
    targetNightFog.set(p.night.background);
    targetGround.set(p.liquid);
    targetBounce.set(p.liquidHighlight);
    targetNightKey.set(p.night.keyColor);
    targetNightRim.set(p.night.rimColor);
    targetNightGlow.set(p.night.liquidGlow);
  };

  const update = (
    dt: number,
    nightMood = 0,
    musicEnergy = 0,
    reducedMotion = false,
  ) => {
    const alpha = 1 - Math.exp(-5.0 * Math.min(dt, 0.05));
    currentDayFog.lerp(targetDayFog, alpha);
    currentNightFog.lerp(targetNightFog, alpha);
    currentGround.lerp(targetGround, alpha);
    currentBounce.lerp(targetBounce, alpha);
    currentNightKey.lerp(targetNightKey, alpha);
    currentNightRim.lerp(targetNightRim, alpha);
    currentNightGlow.lerp(targetNightGlow, alpha);

    const m = THREE.MathUtils.clamp(nightMood, 0, 1);
    const pulse = reducedMotion ? 0 : THREE.MathUtils.clamp(musicEnergy, 0, 1);

    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(currentDayFog).lerp(currentNightFog, m);
    }

    keyLight.color.copy(_dayKeyColor).lerp(currentNightKey, m);
    keyLight.intensity = THREE.MathUtils.lerp(1.45, 1.32, m) * (1 + 0.05 * m * pulse);

    hemiLight.color.copy(_dayHemiSky).lerp(_nightHemiSky, m);
    hemiLight.groundColor.copy(currentGround);
    hemiLight.intensity = THREE.MathUtils.lerp(0.56, 0.34, m);

    rimLight.color.copy(_dayRimColor).lerp(currentNightRim, m);
    rimLight.intensity = THREE.MathUtils.lerp(1.18, 1.95, m) * (1 + 0.14 * m * pulse);

    bounceLight.color.copy(currentBounce).lerp(currentNightGlow, m);
    bounceLight.intensity = THREE.MathUtils.lerp(1.05, 1.65, m) * (1 + 0.12 * m * pulse);

    barBackLight.color.copy(currentNightRim);
    barBackLight.intensity = m * (2.15 + 0.6 * pulse);

    if (rectLights.length === 2) {
      rectLights[0].intensity = THREE.MathUtils.lerp(1.95, 1.25, m);
      rectLights[0].color.copy(_dayKeyColor).lerp(currentNightKey, m * 0.7);
      rectLights[1].intensity = THREE.MathUtils.lerp(1.55, 1.05, m);
      _tmpColor.set('#F2F7FF').lerp(currentNightRim, m * 0.65);
      rectLights[1].color.copy(_tmpColor);
    }

    scene.environmentIntensity = THREE.MathUtils.lerp(0.95, 0.62, m);
  };

  const dispose = () => {
    studioEnv.dispose();
    rectLights.forEach((l) => l.dispose());
    scene.remove(group);
  };

  return {
    group,
    envTexture: studioEnv.texture,
    setTargetFlavour,
    update,
    dispose,
  };
}
