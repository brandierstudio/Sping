import * as THREE from 'three';
import { PRODUCT_MAP } from '../../data/products';
import type { FlavourId } from '../../types';
import { getBrushedMetalMaps, getCanLabelTexture } from './proceduralTextures';

/** Canonical 330ml Sprig can dimensions (shared with SodaCan.ts for 1:1 scene-unit parity) */
export const CAN_BODY_RADIUS = 0.515;
export const CAN_RIM_RADIUS = CAN_BODY_RADIUS - 0.091; // 0.424
export const CAN_HALF_HEIGHT = 1.26;
export const CAN_LID_DECK_Y_OFFSET = 1.202;

export interface CanLidAssembly {
  group: THREE.Group;
  ringPivot: THREE.Group;
  sealPivot: THREE.Group;
  handleMarker: THREE.Object3D;
  setPullProgress: (progress: number) => void;
  setAngles: (ringAngleRad: number, flapAngleRad: number) => void;
  setOpened: (opened: boolean) => void;
  dispose: () => void;
}

export interface TabScreenBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanLidRig {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rootGroup: THREE.Group;
  assembly: CanLidAssembly;
  ringPivot: THREE.Group;
  sealPivot: THREE.Group;
  setFlavour: (flavour: FlavourId, maxAnisotropy?: number) => void;
  setSelectedQuadrant: (flavour: FlavourId) => void;
  setPullProgress: (progress: number) => void;
  setAngles: (ringAngleRad: number, flapAngleRad: number) => void;
  setCameraReveal: (progress: number) => void;
  emitShortFizz: (accentHex: string) => void;
  update: (dt: number, elapsed: number, reducedMotion: boolean, isIdle: boolean) => void;
  resize: (width: number, height: number) => void;
  projectTabBounds: (width: number, height: number, sharedCamera?: THREE.PerspectiveCamera) => TabScreenBounds;
  bindSharedCan: (spinGroup: THREE.Group, sharedAssembly: CanLidAssembly) => void;
  reset: () => void;
  dispose: () => void;
}

interface FizzParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  size: number;
}

const _projMin = new THREE.Vector3();
const _projMax = new THREE.Vector3();
const _projTmp = new THREE.Vector3();
const _worldTmp = new THREE.Vector3();
const _camPosStart = new THREE.Vector3();
const _camPosEnd = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _matLook = new THREE.Matrix4();
const _quatStart = new THREE.Quaternion();
const _quatEnd = new THREE.Quaternion();
const _upOverhead = new THREE.Vector3(0, 0, -1);
const _upReveal = new THREE.Vector3(0, 1, 0);

/**
 * Attaches an Object3D to a physical pivot Group while preserving its initial parent-space pose.
 */
function createHinge(mesh: THREE.Object3D, pivot: THREE.Vector3, name: string): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.position.copy(pivot);
  mesh.position.sub(pivot);
  group.add(mesh);
  return group;
}

let radialBrushedMapsCache: {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} | null = null;

/**
 * Generates linear (NoColorSpace) radial lathe-turned brushed aluminum normal & roughness maps
 * for realistic concentric metal grain across the stamped can end without glitter or chrome banding.
 */
function getRadialLidMetalMaps(): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (radialBrushedMapsCache) return radialBrushedMapsCache;

  const size = 512;
  const cx = size * 0.5;
  const cy = size * 0.5;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;

  const roughImg = rCtx.createImageData(size, size);
  const normImg = nCtx.createImageData(size, size);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Pre-build radial groove profile table for crisp concentric aluminum turning marks
  const maxR = Math.ceil(size * 0.72);
  const grooveHeight = new Float32Array(maxR + 2);
  for (let r = 0; r <= maxR + 1; r++) {
    grooveHeight[r] =
      Math.sin(r * 1.45) * 0.45 +
      Math.sin(r * 3.15 + 0.7) * 0.25 +
      (rand() - 0.5) * 0.35;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const rIdx = Math.min(maxR, Math.floor(dist));
      const invDist = dist > 0.001 ? 1 / dist : 0;

      // Radial derivative gives subtle concentric micro-bevel normal
      const slope = (grooveHeight[rIdx + 1] - grooveHeight[Math.max(0, rIdx - 1)]) * 0.22;
      const nx = -dx * invDist * slope;
      const ny = -dy * invDist * slope;

      const angle = Math.atan2(dy, dx);
      // Subtle anisotropic brushed variation around the compass
      const anisoMod = Math.cos(angle * 2.0 - 0.55) * 14;
      const microRough = grooveHeight[rIdx] * 14;
      const roughVal = Math.max(48, Math.min(138, Math.round(86 + anisoMod + microRough)));

      const idx = (y * size + x) * 4;
      roughImg.data[idx] = roughVal;
      roughImg.data[idx + 1] = roughVal;
      roughImg.data[idx + 2] = roughVal;
      roughImg.data[idx + 3] = 255;

      normImg.data[idx] = Math.max(0, Math.min(255, Math.round(128 + nx * 127)));
      normImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + ny * 127)));
      normImg.data[idx + 2] = 255;
      normImg.data[idx + 3] = 255;
    }
  }

  rCtx.putImageData(roughImg, 0, 0);
  nCtx.putImageData(normImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.needsUpdate = true;

  radialBrushedMapsCache = { normalMap, roughnessMap };
  return radialBrushedMapsCache;
}

/**
 * Generates a soft neutral studio contact shadow texture placed beneath the overhead can silhouette.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cy, size * 0.16, cx, cy, size * 0.49);
  grad.addColorStop(0, 'rgba(24, 24, 26, 0.24)');
  grad.addColorStop(0.58, 'rgba(28, 28, 30, 0.16)');
  grad.addColorStop(0.82, 'rgba(32, 32, 34, 0.055)');
  grad.addColorStop(1, 'rgba(32, 32, 34, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Normalizes planar XZ UVs on extruded lid geometry so radial brushed normal/roughness maps
 * align concentrically with the stamped aluminum lid center.
 */
function assignPlanarLidUvs(geo: THREE.BufferGeometry, spanRadius: number) {
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const invSpan = 0.5 / spanRadius;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uvs[i * 2] = 0.5 + x * invSpan;
    uvs[i * 2 + 1] = 0.5 + z * invSpan;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Constructs a reusable, physically accurate 330ml aluminum beverage can lid assembly.
 * Local coordinate system: XZ plane, +Y upward.
 *  - Deck plane at y = 0; double-seam rolled rim rises to y = +0.055
 *  - Real drinking aperture hole cut via Shape/Path + ExtrudeGeometry (never a painted black circle)
 *  - Separately hinged scored seal flap (`sealPivot`) that folds INWARD (-Y) into dark cavity
 *  - Rounded beveled stay-on pull ring (`ringPivot`) hinged at the central rivet stud:
 *      lifting finger loop (+Z) rotates negatively around +X, pushing opposite nose (-Z) down onto flap
 *
 * Used identically on BOTH the V5 overhead opener rig and the main 3D hero SodaCan so opened
 * state is preserved seamlessly on entry drop while unopened cans remain cleanly sealed.
 */
export function createCanLidAssembly(options?: {
  includeCavity?: boolean;
  isSoftwareGl?: boolean;
  radialSegments?: number;
}): CanLidAssembly {
  const includeCavity = options?.includeCavity ?? true;
  const isSoftwareGl = options?.isSoftwareGl ?? false;
  const radialSegments = options?.radialSegments ?? (isSoftwareGl ? 64 : 96);

  const group = new THREE.Group();
  group.name = 'CanLidAssembly';

  const { normalMap: radialNormal, roughnessMap: radialRough } = getRadialLidMetalMaps();
  const { normalMap: brushedNormal, roughnessMap: brushedRough } = getBrushedMetalMaps();

  // Calibrated brushed silver studio aluminum materials (rich tonal depth, crisp bevel speculars, zero blown white)
  const deckMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9ea4ac'),
    metalness: 0.94,
    roughness: 0.36,
    roughnessMap: radialRough,
    normalMap: radialNormal,
    normalScale: new THREE.Vector2(0.16, 0.16),
    envMapIntensity: 0.78,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#bec3ca'),
    metalness: 0.96,
    roughness: 0.22,
    roughnessMap: brushedRough,
    normalMap: brushedNormal,
    normalScale: new THREE.Vector2(0.05, 0.05),
    envMapIntensity: 0.88,
  });

  const channelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8f969e'),
    metalness: 0.92,
    roughness: 0.34,
    roughnessMap: radialRough,
    envMapIntensity: 0.76,
  });

  const tabMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b6bbc3'),
    metalness: 0.95,
    roughness: 0.24,
    roughnessMap: brushedRough,
    normalMap: brushedNormal,
    normalScale: new THREE.Vector2(0.06, 0.06),
    envMapIntensity: 0.86,
  });

  const scoreLineMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#585d66'),
    metalness: 0.88,
    roughness: 0.44,
    envMapIntensity: 0.68,
  });

  const disposables: Array<{ dispose: () => void }> = [
    deckMat,
    rimMat,
    channelMat,
    tabMat,
    scoreLineMat,
  ];

  // 1. Concentric rolled double-seam rim + countersunk chuck wall + stepped inner bead channels
  // Profile starts at inner deck lip (r = 0.362, y = 0.002) -> concentric groove -> chuck wall -> rolled double seam
  const rimProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.356, 0.001),
    new THREE.Vector2(0.368, -0.005), // countersink trench bottom
    new THREE.Vector2(0.382, -0.003),
    new THREE.Vector2(0.394, 0.018), // lower chuck wall
    new THREE.Vector2(0.404, 0.044), // inner seam curl
    new THREE.Vector2(0.415, 0.055), // double-seam crown inner
    new THREE.Vector2(CAN_RIM_RADIUS, 0.057), // top rolled seam apex
    new THREE.Vector2(0.434, 0.053), // outer seam curl
    new THREE.Vector2(0.440, 0.041), // outer seam flank
    new THREE.Vector2(0.438, 0.024), // seam tuck undercut
    new THREE.Vector2(0.431, 0.012),
  ];
  const rimLatheGeo = new THREE.LatheGeometry(rimProfile, radialSegments);
  rimLatheGeo.computeVertexNormals();
  const rimLatheMesh = new THREE.Mesh(rimLatheGeo, rimMat);
  rimLatheMesh.castShadow = true;
  rimLatheMesh.receiveShadow = true;
  group.add(rimLatheMesh);
  disposables.push(rimLatheGeo);

  // Broad, softly beveled stamped lid channel steps (natural tooling contours, not thin dark wires)
  const outerChannelGeo = new THREE.TorusGeometry(0.336, 0.0052, 12, radialSegments);
  outerChannelGeo.rotateX(Math.PI / 2);
  outerChannelGeo.scale(1, 0.42, 1);
  const outerChannelMesh = new THREE.Mesh(outerChannelGeo, channelMat);
  outerChannelMesh.position.y = 0.0022;
  group.add(outerChannelMesh);
  disposables.push(outerChannelGeo);

  const innerChannelGeo = new THREE.TorusGeometry(0.308, 0.004, 10, radialSegments);
  innerChannelGeo.rotateX(Math.PI / 2);
  innerChannelGeo.scale(1, 0.36, 1);
  const innerChannelMesh = new THREE.Mesh(innerChannelGeo, channelMat);
  innerChannelMesh.position.y = 0.0018;
  group.add(innerChannelMesh);
  disposables.push(innerChannelGeo);

  // Subtle elongated stamped depression contour around aperture & tab seat
  const centralRecessShape = new THREE.Shape();
  centralRecessShape.ellipse(0, 0.015, 0.172, 0.258, 0, Math.PI * 2, false, 0);
  const centralRecessHole = new THREE.Path();
  centralRecessHole.ellipse(0, 0.015, 0.156, 0.242, 0, Math.PI * 2, true, 0);
  centralRecessShape.holes.push(centralRecessHole);
  const centralRecessGeo = new THREE.ExtrudeGeometry(centralRecessShape, {
    depth: 0.0012,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0028,
    bevelSegments: 2,
    curveSegments: 48,
  });
  centralRecessGeo.rotateX(-Math.PI / 2);
  const centralRecessMesh = new THREE.Mesh(centralRecessGeo, channelMat);
  centralRecessMesh.position.y = 0.002;
  group.add(centralRecessMesh);
  disposables.push(centralRecessGeo);

  // 2. Dark interior cavity beneath the aperture (genuine 3D recess, never a black sticker)
  if (includeCavity) {
    const cavityMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#110c0e'),
      roughness: 0.42,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const cavityWallGeo = new THREE.CylinderGeometry(0.352, 0.352, 0.24, 48, 1, true);
    const cavityWallMesh = new THREE.Mesh(cavityWallGeo, cavityMat);
    cavityWallMesh.position.y = -0.132;
    group.add(cavityWallMesh);

    const cavityFloorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#090607'),
      roughness: 0.16,
      metalness: 0.15,
      envMapIntensity: 0.35,
    });
    const cavityFloorGeo = new THREE.CircleGeometry(0.352, 48);
    cavityFloorGeo.rotateX(-Math.PI / 2);
    const cavityFloorMesh = new THREE.Mesh(cavityFloorGeo, cavityFloorMat);
    cavityFloorMesh.position.y = -0.18;
    group.add(cavityFloorMesh);

    disposables.push(cavityMat, cavityWallGeo, cavityFloorMat, cavityFloorGeo);
  }

  // 3. Recessed stamped lid deck WITH REAL DRINKING APERTURE HOLE
  // 2D Shape XY rotated -PI/2 around X => +y_2d maps to -z_3d (top half of overhead view)
  const apertureCenterY2D = 0.148; // z = -0.148
  const apertureRx = 0.096;
  const apertureRy = 0.124;

  const deckShape = new THREE.Shape();
  deckShape.absarc(0, 0, 0.365, 0, Math.PI * 2, false);

  // Authentic rounded-teardrop drinking aperture cutout
  const apertureHole = new THREE.Path();
  apertureHole.moveTo(0, apertureCenterY2D - apertureRy);
  apertureHole.bezierCurveTo(
    apertureRx * 0.86,
    apertureCenterY2D - apertureRy,
    apertureRx * 1.04,
    apertureCenterY2D - apertureRy * 0.22,
    apertureRx * 0.92,
    apertureCenterY2D + apertureRy * 0.45,
  );
  apertureHole.bezierCurveTo(
    apertureRx * 0.78,
    apertureCenterY2D + apertureRy * 0.96,
    apertureRx * 0.36,
    apertureCenterY2D + apertureRy * 1.04,
    0,
    apertureCenterY2D + apertureRy * 1.04,
  );
  apertureHole.bezierCurveTo(
    -apertureRx * 0.36,
    apertureCenterY2D + apertureRy * 1.04,
    -apertureRx * 0.78,
    apertureCenterY2D + apertureRy * 0.96,
    -apertureRx * 0.92,
    apertureCenterY2D + apertureRy * 0.45,
  );
  apertureHole.bezierCurveTo(
    -apertureRx * 1.04,
    apertureCenterY2D - apertureRy * 0.22,
    -apertureRx * 0.86,
    apertureCenterY2D - apertureRy,
    0,
    apertureCenterY2D - apertureRy,
  );
  deckShape.holes.push(apertureHole);

  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.0018,
    bevelSegments: 2,
    curveSegments: 48,
  });
  deckGeo.rotateX(-Math.PI / 2);
  assignPlanarLidUvs(deckGeo, 0.37);
  deckGeo.computeVertexNormals();
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.position.y = -0.007;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);
  disposables.push(deckGeo);

  // Subtle recessed score bevel lip around the drinking aperture edge
  const scoreRimShape = new THREE.Shape();
  scoreRimShape.moveTo(0, apertureCenterY2D - apertureRy - 0.005);
  scoreRimShape.bezierCurveTo(
    (apertureRx + 0.005) * 0.86,
    apertureCenterY2D - apertureRy - 0.005,
    (apertureRx + 0.005) * 1.04,
    apertureCenterY2D - apertureRy * 0.22,
    (apertureRx + 0.005) * 0.92,
    apertureCenterY2D + apertureRy * 0.45,
  );
  scoreRimShape.bezierCurveTo(
    (apertureRx + 0.005) * 0.78,
    apertureCenterY2D + apertureRy * 0.96 + 0.005,
    (apertureRx + 0.005) * 0.36,
    apertureCenterY2D + apertureRy * 1.04 + 0.005,
    0,
    apertureCenterY2D + apertureRy * 1.04 + 0.005,
  );
  scoreRimShape.bezierCurveTo(
    -(apertureRx + 0.005) * 0.36,
    apertureCenterY2D + apertureRy * 1.04 + 0.005,
    -(apertureRx + 0.005) * 0.78,
    apertureCenterY2D + apertureRy * 0.96 + 0.005,
    -(apertureRx + 0.005) * 0.92,
    apertureCenterY2D + apertureRy * 0.45,
  );
  scoreRimShape.bezierCurveTo(
    -(apertureRx + 0.005) * 1.04,
    apertureCenterY2D - apertureRy * 0.22,
    -(apertureRx + 0.005) * 0.86,
    apertureCenterY2D - apertureRy - 0.005,
    0,
    apertureCenterY2D - apertureRy - 0.005,
  );
  scoreRimShape.holes.push(apertureHole);
  const scoreRimGeo = new THREE.ExtrudeGeometry(scoreRimShape, {
    depth: 0.0014,
    bevelEnabled: false,
    curveSegments: 40,
  });
  scoreRimGeo.rotateX(-Math.PI / 2);
  const scoreRimMesh = new THREE.Mesh(scoreRimGeo, scoreLineMat);
  scoreRimMesh.position.y = 0.0022;
  group.add(scoreRimMesh);
  disposables.push(scoreRimGeo);

  // 4. Separately hinged scored seal flap (`sealPivot`)
  // Positioned cleanly inside the aperture with a 0.0025 clearance seam so closed state shows a fine score line.
  const sealHingeZ = -(apertureCenterY2D - apertureRy); // -0.024
  const sealHingePoint = new THREE.Vector3(0, 0.001, sealHingeZ);

  const flapRx = apertureRx - 0.0025;
  const flapRy = apertureRy - 0.0025;
  const flapShape = new THREE.Shape();
  flapShape.moveTo(0, apertureCenterY2D - flapRy);
  flapShape.bezierCurveTo(
    flapRx * 0.86,
    apertureCenterY2D - flapRy,
    flapRx * 1.04,
    apertureCenterY2D - flapRy * 0.22,
    flapRx * 0.92,
    apertureCenterY2D + flapRy * 0.45,
  );
  flapShape.bezierCurveTo(
    flapRx * 0.78,
    apertureCenterY2D + flapRy * 0.96,
    flapRx * 0.36,
    apertureCenterY2D + flapRy * 1.04,
    0,
    apertureCenterY2D + flapRy * 1.04,
  );
  flapShape.bezierCurveTo(
    -flapRx * 0.36,
    apertureCenterY2D + flapRy * 1.04,
    -flapRx * 0.78,
    apertureCenterY2D + flapRy * 0.96,
    -flapRx * 0.92,
    apertureCenterY2D + flapRy * 0.45,
  );
  flapShape.bezierCurveTo(
    -flapRx * 1.04,
    apertureCenterY2D - flapRy * 0.22,
    -flapRx * 0.86,
    apertureCenterY2D - flapRy,
    0,
    apertureCenterY2D - flapRy,
  );

  const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
    depth: 0.0065,
    bevelEnabled: true,
    bevelThickness: 0.0014,
    bevelSize: 0.0012,
    bevelSegments: 2,
    curveSegments: 40,
  });
  flapGeo.rotateX(-Math.PI / 2);
  assignPlanarLidUvs(flapGeo, 0.37);
  flapGeo.computeVertexNormals();

  const flapMesh = new THREE.Mesh(flapGeo, deckMat);
  // Placed at parent coordinates y = -0.0055 so top sits flush with deck (+0.0024) without z-fighting
  flapMesh.position.set(0, -0.0055, 0);
  flapMesh.receiveShadow = true;

  // Fine stamped embossing bead inside the scored panel
  const flapBeadShape = new THREE.Shape();
  flapBeadShape.ellipse(0, apertureCenterY2D + 0.006, flapRx * 0.74, flapRy * 0.72, 0, Math.PI * 2, false, 0);
  const flapBeadHole = new THREE.Path();
  flapBeadHole.ellipse(0, apertureCenterY2D + 0.006, flapRx * 0.64, flapRy * 0.62, 0, Math.PI * 2, true, 0);
  flapBeadShape.holes.push(flapBeadHole);
  const flapBeadGeo = new THREE.ExtrudeGeometry(flapBeadShape, {
    depth: 0.0012,
    bevelEnabled: true,
    bevelThickness: 0.0006,
    bevelSize: 0.001,
    bevelSegments: 1,
    curveSegments: 32,
  });
  flapBeadGeo.rotateX(-Math.PI / 2);
  const flapBeadMesh = new THREE.Mesh(flapBeadGeo, channelMat);
  flapBeadMesh.position.set(0, 0.0074, 0);
  flapMesh.add(flapBeadMesh);

  const sealPivot = createHinge(flapMesh, sealHingePoint, 'SealFlapPivot');
  group.add(sealPivot);
  disposables.push(flapGeo, flapBeadGeo);

  // 5. Central chamfered aluminum rivet stud (anchor of the stay-on pull ring)
  const rivetPoint = new THREE.Vector3(0, 0.011, 0.014);
  const rivetProfile = [
    new THREE.Vector2(0.001, 0.017),
    new THREE.Vector2(0.023, 0.017),
    new THREE.Vector2(0.029, 0.014),
    new THREE.Vector2(0.031, 0.006),
    new THREE.Vector2(0.035, 0.001),
  ];
  const rivetGeo = new THREE.LatheGeometry(rivetProfile, 32);
  rivetGeo.computeVertexNormals();
  const rivetMesh = new THREE.Mesh(rivetGeo, rimMat);
  rivetMesh.position.set(0, 0.002, rivetPoint.z);
  rivetMesh.castShadow = true;
  group.add(rivetMesh);
  disposables.push(rivetGeo);

  // 6. Elongated beveled stay-on pull ring (`ringPivot`) with genuine ergonomic finger opening
  // Shape built in parent XY coordinates (before rotateX(-PI/2) => +y_2d -> -z_3d nose, -y_2d -> +z_3d finger loop)
  const tabShape = new THREE.Shape();
  // Finger end at y_2d = -0.278 (z = +0.278), waist near rivet, nose pressing scored panel at y_2d = +0.106 (z = -0.106)
  tabShape.moveTo(-0.072, -0.185);
  tabShape.bezierCurveTo(-0.088, -0.252, -0.056, -0.282, 0, -0.284);
  tabShape.bezierCurveTo(0.056, -0.282, 0.088, -0.252, 0.072, -0.185);
  tabShape.lineTo(0.064, -0.052);
  tabShape.bezierCurveTo(0.064, 0.028, 0.054, 0.082, 0.032, 0.098);
  tabShape.bezierCurveTo(0.016, 0.108, -0.016, 0.108, -0.032, 0.098);
  tabShape.bezierCurveTo(-0.054, 0.082, -0.064, 0.028, -0.064, -0.052);
  tabShape.closePath();

  // Genuine finger opening hole on the lower (+Z) pull end
  const fingerHole = new THREE.Path();
  fingerHole.ellipse(0, -0.175, 0.044, 0.064, 0, Math.PI * 2, true, 0);
  tabShape.holes.push(fingerHole);

  // Secondary rivet-saddle clearance cutout around the central rivet tongue
  const rivetOpening = new THREE.Path();
  rivetOpening.ellipse(0, 0.032, 0.034, 0.038, 0, Math.PI * 2, true, 0);
  tabShape.holes.push(rivetOpening);

  const tabGeo = new THREE.ExtrudeGeometry(tabShape, {
    depth: 0.0085,
    bevelEnabled: true,
    bevelThickness: 0.0034,
    bevelSize: 0.0034,
    bevelSegments: 3,
    curveSegments: 36,
  });
  tabGeo.rotateX(-Math.PI / 2);
  tabGeo.computeVertexNormals();

  const tabMesh = new THREE.Mesh(tabGeo, tabMat);
  // Placed slightly above deck at y = 0.0085 so zero overlap/z-fighting with stamped lid or flap
  tabMesh.position.set(0, 0.0085, 0);
  tabMesh.castShadow = true;
  tabMesh.receiveShadow = true;

  // Inner rivet tongue strap attaching the pull ring mechanically to the central rivet
  const strapGeo = new THREE.BoxGeometry(0.048, 0.0055, 0.052);
  const strapMesh = new THREE.Mesh(strapGeo, tabMat);
  strapMesh.position.set(0, 0.004, rivetPoint.z);
  tabMesh.add(strapMesh);

  const ringPivot = createHinge(tabMesh, rivetPoint, 'PullRingPivot');
  group.add(ringPivot);
  disposables.push(tabGeo, strapGeo);

  // World-space marker at the center of the ergonomic finger opening for accurate screen-space projection
  const handleMarker = new THREE.Object3D();
  handleMarker.position.set(0, 0.012, 0.175 - rivetPoint.z);
  ringPivot.add(handleMarker);

  /**
   * Side-view validated hinge kinematics:
   * - Negative rotation around +X lifts finger loop (+Z -> +Y) and pushes opposite nose (-Z -> -Y) down.
   * - Negative rotation around +X folds scored flap (-Z -> -Y) INWARD into the dark cavity.
   */
  const setAngles = (ringAngleRad: number, flapAngleRad: number) => {
    const clampedRing = THREE.MathUtils.clamp(ringAngleRad, 0, THREE.MathUtils.degToRad(82));
    const clampedFlap = THREE.MathUtils.clamp(flapAngleRad, 0, THREE.MathUtils.degToRad(92));
    ringPivot.rotation.x = -clampedRing;
    sealPivot.rotation.x = -clampedFlap;
  };

  const setPullProgress = (progress: number) => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const ringRad = THREE.MathUtils.degToRad(68) * p;
    const flapRad = p > 0.66 ? THREE.MathUtils.degToRad(34) * ((p - 0.66) / 0.34) : 0;
    setAngles(ringRad, flapRad);
  };

  const setOpened = (opened: boolean) => {
    if (opened) {
      // Opened canonical state: scored flap folded inward into dark cavity, pull ring relaxed slightly back
      setAngles(THREE.MathUtils.degToRad(14), THREE.MathUtils.degToRad(84));
    } else {
      setAngles(0, 0);
    }
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    ringPivot,
    sealPivot,
    handleMarker,
    setPullProgress,
    setAngles,
    setOpened,
    dispose,
  };
}

/**
 * V5 Photorealistic Overhead Interactive Can Opener Rig:
 *  - Exact straight-overhead long-focal-length camera (FOV 16°, up = (0, 0, -1), zero ellipse tilt)
 *  - Circular silhouette mathematically fitted to min(63vw, 60svh, 480px) centered at viewport midpoint
 *  - Preserves physical 330ml can shoulder + Sprig flavor label behind the lid
 *  - Neutral studio light-gray illumination (#e3e3e1) + soft radial contact shadow
 *  - Restrained clear chilled condensation beads around outer rim/deck ONLY (mechanical hinge stays clean)
 *  - Quaternion slerp + position interpolation during matched hero reveal
 */
export function createCanLidRig(
  sharedEnvMap: THREE.Texture | null,
  initialFlavour: FlavourId,
  maxAnisotropy = 8,
  isSoftwareGl = false,
): CanLidRig {
  const scene = new THREE.Scene();
  // Transparent scene background so the 4-flavour blurred botanical backdrop shines cleanly behind the can
  scene.background = null;
  if (sharedEnvMap) {
    scene.environment = sharedEnvMap;
    scene.environmentIntensity = 0.76;
  }

  // Narrow-FOV near-orthographic studio macro lens (16° vertical FOV -> < 0.8% perspective distortion)
  const camera = new THREE.PerspectiveCamera(16, 16 / 9, 0.2, 60);
  camera.up.copy(_upOverhead);

  // Raking dark-studio metallic lighting: sculptural silver highlights & genuine shadow relief on brushed lid
  const hemi = new THREE.HemisphereLight('#eef2f6', '#2a2630', 0.38);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fffdf8', 1.05);
  keyLight.position.set(-4.4, 5.4, -3.8);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#dfe7f2', 0.46);
  fillLight.position.set(4.6, 3.8, 3.4);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#eef3fb', 0.56);
  rimLight.position.set(0.3, 2.6, 5.2);
  scene.add(rimLight);

  // Subtle peripheral bounce matching the 4 rich dark botanical quadrants so the outer rim catches ambient studio glow
  const qPinkBounce = new THREE.PointLight('#A74A63', 0.28, 9, 1.8);
  qPinkBounce.position.set(-2.4, 1.4, -2.2);
  scene.add(qPinkBounce);

  const qGoldBounce = new THREE.PointLight('#B9812D', 0.28, 9, 1.8);
  qGoldBounce.position.set(2.4, 1.4, -2.2);
  scene.add(qGoldBounce);

  const qIndigoBounce = new THREE.PointLight('#6253A5', 0.28, 9, 1.8);
  qIndigoBounce.position.set(-2.4, 1.4, 2.2);
  scene.add(qIndigoBounce);

  const qMintBounce = new THREE.PointLight('#417D66', 0.28, 9, 1.8);
  qMintBounce.position.set(2.4, 1.4, 2.2);
  scene.add(qMintBounce);

  const rootGroup = new THREE.Group();
  rootGroup.name = 'V7OverheadCanRoot';
  scene.add(rootGroup);

  // 1. Canonical reusable hinged aluminum lid assembly at exact 330ml scale (pure brushed silver metal)
  const assembly = createCanLidAssembly({
    includeCavity: true,
    isSoftwareGl,
    radialSegments: isSoftwareGl ? 64 : 96,
  });
  rootGroup.add(assembly.group);
  let activeAssembly = assembly;

  // 2. Tapered outer shoulder/collar painted with the 4 rich dark-studio flavour sectors:
  //    Top-Left (-X,-Z): Rhubarb | Top-Right (+X,-Z): Passion
  //    Bottom-Left (-X,+Z): Indigo | Bottom-Right (+X,+Z): Cucumber
  //    Inner rolled rim, lid deck, and pull tab remain pure brushed silver aluminum.
  const collarPoints = [
    new THREE.Vector2(CAN_BODY_RADIUS + 0.002, -0.258),
    new THREE.Vector2(CAN_BODY_RADIUS + 0.001, -0.205),
    new THREE.Vector2(CAN_BODY_RADIUS - 0.011, -0.145),
    new THREE.Vector2(CAN_BODY_RADIUS - 0.036, -0.078),
    new THREE.Vector2(CAN_BODY_RADIUS - 0.062, -0.018),
    new THREE.Vector2(CAN_RIM_RADIUS + 0.014, 0.022),
  ];
  const collarSegments = isSoftwareGl ? 72 : 128;
  const shoulderGeo = new THREE.LatheGeometry(collarPoints, collarSegments);
  shoulderGeo.computeVertexNormals();

  const collarBaseHex: Record<FlavourId, string> = {
    rhubarb: '#872B4B',
    passion: '#9B6415',
    indigo: '#403179',
    cucumber: '#23614D',
  };
  const collarSelectedHex: Record<FlavourId, string> = {
    rhubarb: '#C25B7A',
    passion: '#D49A3E',
    indigo: '#796AC0',
    cucumber: '#4E977D',
  };

  const cRhubarb = new THREE.Color();
  const cPassion = new THREE.Color();
  const cIndigo = new THREE.Color();
  const cCucumber = new THREE.Color();
  const cTop = new THREE.Color();
  const cBottom = new THREE.Color();
  const cFinal = new THREE.Color();

  const collarPos = shoulderGeo.attributes.position;
  const collarColors = new Float32Array(collarPos.count * 3);
  const collarColorAttr = new THREE.BufferAttribute(collarColors, 3);
  shoulderGeo.setAttribute('color', collarColorAttr);

  const updateCollarColors = (selected: FlavourId) => {
    cRhubarb.set(selected === 'rhubarb' ? collarSelectedHex.rhubarb : collarBaseHex.rhubarb);
    cPassion.set(selected === 'passion' ? collarSelectedHex.passion : collarBaseHex.passion);
    cIndigo.set(selected === 'indigo' ? collarSelectedHex.indigo : collarBaseHex.indigo);
    cCucumber.set(selected === 'cucumber' ? collarSelectedHex.cucumber : collarBaseHex.cucumber);

    for (let i = 0; i < collarPos.count; i++) {
      const vx = collarPos.getX(i);
      const vz = collarPos.getZ(i);
      const tx = THREE.MathUtils.smoothstep(vx, -0.055, 0.055);
      const tz = THREE.MathUtils.smoothstep(vz, -0.055, 0.055);
      cTop.copy(cRhubarb).lerp(cPassion, tx);
      cBottom.copy(cIndigo).lerp(cCucumber, tx);
      cFinal.copy(cTop).lerp(cBottom, tz);
      collarColors[i * 3] = cFinal.r;
      collarColors[i * 3 + 1] = cFinal.g;
      collarColors[i * 3 + 2] = cFinal.b;
    }
    collarColorAttr.needsUpdate = true;
  };
  updateCollarColors(initialFlavour);

  const { roughnessMap: brushedRough, normalMap: brushedNormal } = getBrushedMetalMaps();
  const shoulderMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    color: new THREE.Color('#ffffff'),
    metalness: 0.24,
    roughness: 0.34,
    roughnessMap: brushedRough,
    normalMap: brushedNormal,
    normalScale: new THREE.Vector2(0.05, 0.05),
    clearcoat: 0.32,
    clearcoatRoughness: 0.26,
    envMapIntensity: 0.82,
  });

  const shoulderMesh = new THREE.Mesh(shoulderGeo, shoulderMat);
  rootGroup.add(shoulderMesh);

  // Subtle lower collar transition edge into the committed flavor wrap behind the lid
  const initialProduct = PRODUCT_MAP[initialFlavour];
  const flavorLipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialProduct.liquid),
    roughness: 0.38,
    metalness: 0.16,
    envMapIntensity: 0.65,
  });
  const flavorLipPoints = [
    new THREE.Vector2(CAN_BODY_RADIUS, -0.258),
    new THREE.Vector2(CAN_BODY_RADIUS + 0.002, -0.268),
    new THREE.Vector2(CAN_BODY_RADIUS + 0.001, -0.292),
  ];
  const flavorLipGeo = new THREE.LatheGeometry(flavorLipPoints, isSoftwareGl ? 64 : 96);
  flavorLipGeo.computeVertexNormals();
  const flavorLipMesh = new THREE.Mesh(flavorLipGeo, flavorLipMat);
  rootGroup.add(flavorLipMesh);

  const labelMat = new THREE.MeshStandardMaterial({
    map: getCanLabelTexture(initialFlavour, maxAnisotropy),
    color: new THREE.Color('#f7f7f7'),
    roughness: 0.44,
    metalness: 0.14,
    envMapIntensity: 0.72,
  });
  const bodyGeo = new THREE.CylinderGeometry(
    CAN_BODY_RADIUS,
    CAN_BODY_RADIUS,
    1.94,
    isSoftwareGl ? 64 : 96,
    1,
    true,
  );
  bodyGeo.rotateY(Math.PI);
  const bodyMesh = new THREE.Mesh(bodyGeo, labelMat);
  bodyMesh.position.y = -1.225;
  rootGroup.add(bodyMesh);

  // 3. Soft dark studio radial contact shadow disc directly beneath the circular can silhouette
  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(CAN_BODY_RADIUS * 2.52, CAN_BODY_RADIUS * 2.52);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.set(0.028, -0.295, 0.036);
  rootGroup.add(shadowMesh);

  // 4. Restrained chilled micro-condensation beads on outer rim & outer lid ring ONLY
  // Strictly excluded from the central mechanical hinge, rivet, aperture, and pull ring!
  const beadCount = isSoftwareGl ? 24 : 58;
  const beadGeo = new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const beadMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6eef5'),
    roughness: 0.03,
    metalness: 0.0,
    transparent: true,
    opacity: 0.48,
    ior: 1.333,
    reflectivity: 0.95,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.85,
    depthWrite: false,
  });
  const beads = new THREE.InstancedMesh(beadGeo, beadMat, beadCount);
  const dummy = new THREE.Object3D();
  let seed = 6427;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < beadCount; i++) {
    const onRim = i < Math.round(beadCount * 0.52);
    const angle = rand() * Math.PI * 2;
    let r = onRim ? CAN_RIM_RADIUS - 0.008 + rand() * 0.022 : 0.255 + rand() * 0.095;
    let x = Math.cos(angle) * r;
    let z = Math.sin(angle) * r;

    // Guarantee mechanical pull ring, rivet & aperture remain 100% free of droplets
    if (!onRim && Math.abs(x) < 0.16 && z > -0.31 && z < 0.31) {
      x = (x >= 0 ? 1 : -1) * (0.21 + rand() * 0.12);
      z = (rand() - 0.5) * 0.42;
      const d = Math.hypot(x, z);
      if (d > 0.34) {
        x *= 0.33 / d;
        z *= 0.33 / d;
      }
    }

    const y = onRim ? 0.056 : 0.004;
    const s = onRim ? 0.0045 + rand() * 0.0085 : 0.004 + rand() * 0.0095;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * 0.5, s * (0.9 + rand() * 0.2));
    dummy.updateMatrix();
    beads.setMatrixAt(i, dummy.matrix);
  }
  beads.instanceMatrix.needsUpdate = true;
  beads.computeBoundingSphere();
  rootGroup.add(beads);

  // 5. Restrained fine carbonation mist emitter (fires ONCE on crack, fades cleanly < 0.35s)
  const fizzCount = isSoftwareGl ? 28 : 64;
  const fizzPositions = new Float32Array(fizzCount * 3);
  const fizzSizes = new Float32Array(fizzCount);
  const fizzAlphas = new Float32Array(fizzCount);
  const fizzPool: FizzParticle[] = Array.from({ length: fizzCount }, () => ({
    active: false,
    pos: new THREE.Vector3(0, -10, 0),
    vel: new THREE.Vector3(),
    age: 0,
    life: 0.3,
    size: 1,
  }));

  const fizzGeo = new THREE.BufferGeometry();
  fizzGeo.setAttribute('position', new THREE.BufferAttribute(fizzPositions, 3));
  fizzGeo.setAttribute('aSize', new THREE.BufferAttribute(fizzSizes, 1));
  fizzGeo.setAttribute('aAlpha', new THREE.BufferAttribute(fizzAlphas, 1));

  const fizzMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color('#ffffff') },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uPixelRatio * (240.0 / max(-mv.z, 1.0)), 1.5, 16.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float r = length(uv);
        if (r > 0.5 || vAlpha <= 0.004) discard;
        float soft = pow(1.0 - r * 2.0, 2.0);
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `,
  });

  const fizzPoints = new THREE.Points(fizzGeo, fizzMat);
  fizzPoints.frustumCulled = false;
  rootGroup.add(fizzPoints);

  let currentViewW = typeof window !== 'undefined' ? window.innerWidth : 1440;
  let currentViewH = typeof window !== 'undefined' ? window.innerHeight : 900;
  let revealProgress = 0;
  let idleHintAngle = 0;
  let activeRingRad = 0;
  let activeFlapRad = 0;

  /**
   * Fits outer circular can silhouette (diameter = 2 * CAN_BODY_RADIUS = 1.03)
   * to exact V7.1 viewport budget: min(62vw, 52svh, 460px), centered cleanly at (50%, 50%)
   * with generous room for all 4 photographic dark-studio botanical quadrants.
   */
  const updateCameraFraming = () => {
    const aspect = currentViewW / Math.max(currentViewH, 1);
    const outerDiameter = CAN_BODY_RADIUS * 2.01;
    const targetPx = Math.min(currentViewW * 0.62, currentViewH * 0.52, 460);
    const heightFraction = Math.max(0.18, targetPx / Math.max(currentViewH, 1));
    const visibleWorldH = outerDiameter / heightFraction;

    const baseFov = 16;
    const revealFov = THREE.MathUtils.lerp(baseFov, 24, revealProgress);
    camera.fov = revealFov;
    camera.aspect = aspect;

    const baseHalfTan = Math.tan(THREE.MathUtils.degToRad(baseFov * 0.5));
    const overheadDist = visibleWorldH / (2 * baseHalfTan);

    // Exact straight-overhead camera pose (zero tilt, non-parallel up = (0,0,-1))
    _camPosStart.set(0, overheadDist, 0);
    _camTarget.set(0, 0, 0);
    _matLook.lookAt(_camPosStart, _camTarget, _upOverhead);
    _quatStart.setFromRotationMatrix(_matLook);

    if (revealProgress <= 0.0001) {
      camera.position.copy(_camPosStart);
      camera.quaternion.copy(_quatStart);
    } else {
      // Smooth pullback & gentle downward tilt toward hero camera horizon via quaternion slerp
      _camPosEnd.set(0, overheadDist * 0.88, overheadDist * 0.62);
      _matLook.lookAt(_camPosEnd, _camTarget, _upReveal);
      _quatEnd.setFromRotationMatrix(_matLook);

      const t = THREE.MathUtils.smoothstep(revealProgress, 0, 1);
      camera.position.lerpVectors(_camPosStart, _camPosEnd, t);
      camera.quaternion.slerpQuaternions(_quatStart, _quatEnd, t);
    }

    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  updateCameraFraming();

  const setFlavour = (flavour: FlavourId, aniso = maxAnisotropy) => {
    const p = PRODUCT_MAP[flavour];
    flavorLipMat.color.set(p.liquid);
    labelMat.map = getCanLabelTexture(flavour, aniso);
    labelMat.needsUpdate = true;
    updateCollarColors(flavour);
  };

  const setSelectedQuadrant = (flavour: FlavourId) => {
    updateCollarColors(flavour);
  };

  const bindSharedCan = (spinGroup: THREE.Group, sharedAssembly: CanLidAssembly) => {
    // Keep only the intro-specific collar, moisture and fizz as accessories.
    // All visible product geometry and the actual hinged tab belong to the hero can.
    activeAssembly = sharedAssembly;
    assembly.group.visible = false;
    bodyMesh.visible = false;
    flavorLipMesh.visible = false;
    shoulderMesh.scale.set(1.035, 1, 1.035);
    shoulderMat.transparent = true;
    shoulderMat.depthWrite = false;
    rootGroup.position.set(0, CAN_LID_DECK_Y_OFFSET, 0);
    spinGroup.add(rootGroup);
  };

  const setAngles = (ringAngleRad: number, flapAngleRad: number) => {
    activeRingRad = ringAngleRad;
    activeFlapRad = flapAngleRad;
    activeAssembly.setAngles(ringAngleRad, flapAngleRad);
  };

  const setPullProgress = (progress: number) => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    activeRingRad = THREE.MathUtils.degToRad(68) * p;
    activeFlapRad = p > 0.66 ? THREE.MathUtils.degToRad(34) * ((p - 0.66) / 0.34) : 0;
    activeAssembly.setAngles(activeRingRad, activeFlapRad);
  };

  const setCameraReveal = (progress: number) => {
    revealProgress = THREE.MathUtils.clamp(progress, 0, 1);
    shadowMat.opacity = 0.88 * (1 - revealProgress);
    if (activeAssembly !== assembly) {
      const fade = 1 - THREE.MathUtils.smoothstep(revealProgress, 0.05, 0.80);
      shoulderMat.opacity = fade;
      shoulderMesh.visible = fade > 0.001;
      shadowMesh.visible = fade > 0.001;
      beadMat.opacity = 0.48 * fade;
      beads.visible = fade > 0.001;
      rootGroup.visible = revealProgress < 1;
    }
    updateCameraFraming();
  };

  const emitShortFizz = (accentHex: string) => {
    const c = new THREE.Color(accentHex).lerp(new THREE.Color('#ffffff'), 0.84);
    fizzMat.uniforms.uColor.value.copy(c);

    for (let i = 0; i < fizzCount; i++) {
      const p = fizzPool[i];
      p.active = true;
      p.age = 0;
      p.life = 0.22 + Math.random() * 0.24;
      const theta = Math.random() * Math.PI * 2;
      const rad = Math.random() * 0.085;
      p.pos.set(Math.cos(theta) * rad, 0.012, -0.145 + Math.sin(theta) * rad);
      const outSpeed = 0.14 + Math.random() * 0.44;
      p.vel.set(
        Math.cos(theta) * outSpeed,
        0.55 + Math.random() * 0.92,
        Math.sin(theta) * outSpeed,
      );
      p.size = i < fizzCount * 0.5 ? 0.045 + Math.random() * 0.07 : 0.14 + Math.random() * 0.16;
    }
  };

  const update = (dt: number, elapsed: number, reducedMotion: boolean, isIdle: boolean) => {
    const clampedDt = Math.min(dt, 0.05);

    // Restrained natural specular micro-lift cue on the pull ring ONLY when completely idle
    if (isIdle && !reducedMotion && activeRingRad < 0.001 && activeFlapRad < 0.001) {
      const wave = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 1.45 - Math.PI * 0.5), 3);
      idleHintAngle = THREE.MathUtils.degToRad(1.9) * wave;
      activeAssembly.setAngles(idleHintAngle, 0);
    } else if (idleHintAngle > 0.0001 && activeRingRad < 0.001) {
      idleHintAngle = 0;
      activeAssembly.setAngles(0, activeFlapRad);
    }

    let anyFizz = false;
    for (let i = 0; i < fizzCount; i++) {
      const p = fizzPool[i];
      if (!p.active) {
        fizzAlphas[i] = 0;
        continue;
      }
      p.age += clampedDt;
      if (p.age >= p.life) {
        p.active = false;
        fizzAlphas[i] = 0;
        continue;
      }
      anyFizz = true;
      p.pos.addScaledVector(p.vel, clampedDt);
      p.vel.multiplyScalar(Math.pow(0.14, clampedDt));
      p.vel.y -= 0.38 * clampedDt;

      const t = p.age / p.life;
      fizzPositions[i * 3] = p.pos.x;
      fizzPositions[i * 3 + 1] = p.pos.y;
      fizzPositions[i * 3 + 2] = p.pos.z;
      fizzSizes[i] = p.size * (1 + t * 0.65);
      fizzAlphas[i] = Math.sin(t * Math.PI) * 0.52;
    }

    if (anyFizz) {
      (fizzGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (fizzGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (fizzGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    }
  };

  const resize = (width: number, height: number) => {
    currentViewW = Math.max(1, width);
    currentViewH = Math.max(1, height);
    updateCameraFraming();
  };

  /**
   * Projects actual world-space bounding box of the pull-tab finger handle to screen CSS px
   * so the native interactive `<button className="intro-pull">` aligns precisely after resize.
   */
  const projectTabBounds = (width: number, height: number, sharedCamera = camera): TabScreenBounds => {
    rootGroup.updateWorldMatrix(true, true);
    sharedCamera.updateMatrixWorld();

    const corners: Array<[number, number, number]> = [
      [-0.125, 0.018, -0.02],
      [0.125, 0.018, -0.02],
      [-0.125, 0.018, 0.305],
      [0.125, 0.018, 0.305],
    ];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < corners.length; i++) {
      const [cx, cy, cz] = corners[i];
      _worldTmp.set(cx, cy, cz).applyMatrix4(rootGroup.matrixWorld);
      _projTmp.copy(_worldTmp).project(sharedCamera);
      const sx = (_projTmp.x * 0.5 + 0.5) * width;
      const sy = (-_projTmp.y * 0.5 + 0.5) * height;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }

    activeAssembly.handleMarker.getWorldPosition(_projMin);
    _projMax.copy(_projMin).project(sharedCamera);
    const centerX = (_projMax.x * 0.5 + 0.5) * width;
    const centerY = (-_projMax.y * 0.5 + 0.5) * height;

    const projW = Math.max(64, (maxX - minX) * 1.28);
    const projH = Math.max(72, (maxY - minY) * 1.18);

    return {
      x: centerX,
      y: centerY,
      width: projW,
      height: projH,
    };
  };

  const reset = () => {
    activeRingRad = 0;
    activeFlapRad = 0;
    idleHintAngle = 0;
    revealProgress = 0;
    activeAssembly.setAngles(0, 0);
    setCameraReveal(0);
    shadowMat.opacity = 0.88;
    rootGroup.rotation.set(0, 0, 0);
    updateCameraFraming();
    for (let i = 0; i < fizzCount; i++) {
      fizzPool[i].active = false;
      fizzAlphas[i] = 0;
    }
    (fizzGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  };

  const dispose = () => {
    assembly.dispose();
    shoulderGeo.dispose();
    shoulderMat.dispose();
    flavorLipGeo.dispose();
    flavorLipMat.dispose();
    bodyGeo.dispose();
    labelMat.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    shadowTex.dispose();
    beadGeo.dispose();
    beadMat.dispose();
    fizzGeo.dispose();
    fizzMat.dispose();
  };

  return {
    scene,
    camera,
    rootGroup,
    assembly,
    ringPivot: assembly.ringPivot,
    sealPivot: assembly.sealPivot,
    setFlavour,
    setSelectedQuadrant,
    setPullProgress,
    setAngles,
    setCameraReveal,
    emitShortFizz,
    update,
    resize,
    projectTabBounds,
    bindSharedCan,
    reset,
    dispose,
  };
}
