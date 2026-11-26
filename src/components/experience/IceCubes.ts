import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PRODUCT_MAP } from '../../data/products';
import type { FlavourId } from '../../types';

interface FloatingIceCube {
  group: THREE.Group;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  phase: number;
  bobSpeed: number;
  scatterOffset: THREE.Vector3;
  scatterVel: THREE.Vector3;
  submergeOffset: number;
}

export interface IceCubesSystem {
  group: THREE.Group;
  setTargetFlavour: (flavour: FlavourId) => void;
  triggerScatter: (strength?: number) => void;
  update: (
    time: number,
    dt: number,
    waterLevel: number,
    getWaveHeightAt?: (x: number, z: number, t: number) => number,
    canX?: number,
    canZ?: number,
  ) => void;
  dispose: () => void;
}

/**
 * Generates an organic frosted ice normal & roughness map with subtle melted undulations
 * and crystalline micro-fractures so each ice cube catches crisp studio edge highlights.
 */
function createIceSurfaceMaps(): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const nData = nCtx.createImageData(size, size);
  const rData = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;

      // Smooth melted ice surface ripples + fine crystalline micro-variation
      const gx =
        Math.cos(u * 2.0 + Math.sin(v * 2.0)) * 0.22 +
        Math.sin(u * 5.0 - v * 4.0) * 0.08;
      const gy =
        Math.sin(v * 2.0 + Math.cos(u * 3.0)) * 0.22 +
        Math.cos(u * 4.0 + v * 5.0) * 0.08;

      const idx = (y * size + x) * 4;
      nData.data[idx] = Math.round((gx * 0.5 + 0.5) * 255);
      nData.data[idx + 1] = Math.round((gy * 0.5 + 0.5) * 255);
      nData.data[idx + 2] = 248;
      nData.data[idx + 3] = 255;

      // Low glossy wet-ice roughness (0.04–0.16) with slight frosted patches
      const frost = 0.5 + 0.5 * Math.sin(u * 3.0 + v * 2.0) * Math.cos(v * 4.0 - u);
      const rVal = Math.round((12 + frost * 28));
      rData.data[idx] = rVal;
      rData.data[idx + 1] = rVal;
      rData.data[idx + 2] = rVal;
      rData.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nData, 0, 0);
  rCtx.putImageData(rData, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { normalMap, roughnessMap };
}

/**
 * Creates 4 tasteful, semi-transparent sculpted studio ice cubes floating naturally in the water
 * around the perimeter of the hero can. Each cube features gently organic melted bevels,
 * subtle internal frost core, high-IOR refractive shell, bright wet studio edge highlights,
 * wave-coupled bobbing, and impact scatter physics.
 */
export function createIceCubes(
  initialFlavour: FlavourId,
  isSoftwareGl = false,
  isMobile = false,
): IceCubesSystem {
  const group = new THREE.Group();
  group.name = 'FloatingIceCubes';

  const product = PRODUCT_MAP[initialFlavour];
  const { normalMap, roughnessMap } = createIceSurfaceMaps();

  const targetTint = new THREE.Color('#F2F8FF').lerp(new THREE.Color(product.liquidHighlight), 0.22);
  const currentTint = targetTint.clone();
  const targetCore = new THREE.Color('#FFFFFF').lerp(new THREE.Color(product.liquidHighlight), 0.14);
  const currentCore = targetCore.clone();

  // Outer crystal-clear wet ice shell with physical IOR 1.31 & sharp studio highlights
  // Uses alpha/transmission tuned so it renders crisply both on hardware WebGL and softwareGL
  const iceShellMat = new THREE.MeshPhysicalMaterial({
    color: currentTint,
    roughness: 0.08,
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    metalness: 0.02,
    ior: 1.31,
    reflectivity: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: isSoftwareGl ? 0.52 : 0.46,
    transmission: isSoftwareGl ? 0 : 0.42,
    thickness: 0.55,
    envMapIntensity: 2.15,
    depthWrite: false,
  });

  // Subtle frosty internal cloud/micro-bubble core inside each ice cube (signature of real hand-cut ice)
  const frostCoreMat = new THREE.MeshPhysicalMaterial({
    color: currentCore,
    roughness: 0.65,
    metalness: 0.0,
    transparent: true,
    opacity: 0.24,
    envMapIntensity: 0.9,
    depthWrite: false,
  });

  // Bright wet bevel edge rim highlight
  const edgeHighlightMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFFFF'),
    roughness: 0.05,
    metalness: 0.08,
    transparent: true,
    opacity: 0.26,
    side: THREE.BackSide,
    envMapIntensity: 2.4,
    depthWrite: false,
  });

  const disposables: Array<{ dispose: () => void }> = [
    normalMap,
    roughnessMap,
    iceShellMat,
    frostCoreMat,
    edgeHighlightMat,
  ];

  // 4 carefully curated asymmetrical studio ice placements:
  // Framed around the left, right-back, front-left, and far-right perimeter so they NEVER obscure the can!
  const specs: Array<{
    size: [number, number, number];
    pos: [number, number, number];
    rot: [number, number, number];
    phase: number;
    submergeOffset: number;
  }> = [
    // Left mid-ground hero ice cube (partially emerging from the sparkling meniscus)
    { size: [0.34, 0.31, 0.33], pos: [-1.18, 0, 0.36], rot: [0.28, 0.52, -0.18], phase: 0.7, submergeOffset: -0.05 },
    // Right-back ice cube catching rim backlight
    { size: [0.32, 0.29, 0.31], pos: [1.26, 0, -0.32], rot: [-0.22, -0.68, 0.26], phase: 2.2, submergeOffset: -0.06 },
    // Right foreground partially submerged crystal cube (visible through front cutaway water!)
    { size: [0.27, 0.26, 0.28], pos: [0.96, 0, 0.94], rot: [0.34, 0.38, 0.21], phase: 3.9, submergeOffset: -0.14 },
    // Far left-back deeper buoyant cube for depth layering
    { size: [0.28, 0.25, 0.27], pos: [-1.62, 0, -0.68], rot: [-0.18, 1.05, -0.24], phase: 5.1, submergeOffset: -0.09 },
  ];

  const activeSpecs = isMobile ? specs.slice(0, 3) : specs;
  const cubes: FloatingIceCube[] = [];

  activeSpecs.forEach((spec, idx) => {
    const cubeGroup = new THREE.Group();

    const geo = new RoundedBoxGeometry(spec.size[0], spec.size[1], spec.size[2], 4, 0.062);
    // Subtle organic melted hand-carved irregularity on vertices
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const warp =
        1 +
        0.045 * Math.sin(vx * 11.0 + idx * 1.7) * Math.cos(vy * 9.5 - vz * 8.0);
      posAttr.setXYZ(i, vx * warp, vy * (1 + 0.03 * Math.cos(vz * 10.0 + idx)), vz * warp);
    }
    geo.computeVertexNormals();
    disposables.push(geo);

    const outerMesh = new THREE.Mesh(geo, iceShellMat);
    outerMesh.renderOrder = 3;
    cubeGroup.add(outerMesh);

    // Subtle internal frosted pocket (tiny trapped air cloud inside the ice)
    const coreGeo = new THREE.IcosahedronGeometry(spec.size[0] * 0.24, 1);
    coreGeo.scale(1.15, 0.72, 0.88);
    disposables.push(coreGeo);
    const coreMesh = new THREE.Mesh(coreGeo, frostCoreMat);
    coreMesh.position.set(0.015 * (idx % 2 === 0 ? 1 : -1), -0.01, 0.01);
    coreMesh.renderOrder = 2;
    cubeGroup.add(coreMesh);

    // Internal back-face refractive rim glint
    const rimMesh = new THREE.Mesh(geo, edgeHighlightMat);
    rimMesh.scale.setScalar(0.96);
    rimMesh.renderOrder = 3;
    cubeGroup.add(rimMesh);

    cubeGroup.position.set(spec.pos[0], -0.42 + spec.submergeOffset, spec.pos[2]);
    cubeGroup.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    group.add(cubeGroup);

    cubes.push({
      group: cubeGroup,
      basePos: new THREE.Vector3(spec.pos[0], 0, spec.pos[2]),
      baseRot: new THREE.Euler(spec.rot[0], spec.rot[1], spec.rot[2]),
      phase: spec.phase,
      bobSpeed: 0.85 + idx * 0.14,
      scatterOffset: new THREE.Vector3(),
      scatterVel: new THREE.Vector3(),
      submergeOffset: spec.submergeOffset,
    });
  });

  const setTargetFlavour = (flavour: FlavourId) => {
    const p = PRODUCT_MAP[flavour];
    targetTint.set('#F2F8FF').lerp(new THREE.Color(p.liquidHighlight), 0.22);
    targetCore.set('#FFFFFF').lerp(new THREE.Color(p.liquidHighlight), 0.14);
  };

  const triggerScatter = (strength = 1.0) => {
    for (const c of cubes) {
      const dirX = c.basePos.x >= 0 ? 1 : -1;
      const dirZ = c.basePos.z >= 0 ? 0.55 : -0.55;
      c.scatterVel.set(
        dirX * (0.65 + Math.random() * 0.5) * strength,
        (0.45 + Math.random() * 0.45) * strength,
        dirZ * (0.35 + Math.random() * 0.4) * strength,
      );
    }
  };

  const update = (
    time: number,
    dt: number,
    waterLevel: number,
    getWaveHeightAt?: (x: number, z: number, t: number) => number,
    canX = 0,
    canZ = 0,
  ) => {
    const clampedDt = Math.min(dt, 0.05);
    const colorAlpha = 1 - Math.exp(-5.0 * clampedDt);
    currentTint.lerp(targetTint, colorAlpha);
    currentCore.lerp(targetCore, colorAlpha);

    const springK = 11.5;
    const damping = 4.2;

    for (const c of cubes) {
      const ax = -springK * c.scatterOffset.x - damping * c.scatterVel.x;
      const ay = -springK * c.scatterOffset.y - damping * c.scatterVel.y;
      const az = -springK * c.scatterOffset.z - damping * c.scatterVel.z;

      c.scatterVel.x += ax * clampedDt;
      c.scatterVel.y += ay * clampedDt;
      c.scatterVel.z += az * clampedDt;

      c.scatterOffset.x += c.scatterVel.x * clampedDt;
      c.scatterOffset.y += c.scatterVel.y * clampedDt;
      c.scatterOffset.z += c.scatterVel.z * clampedDt;

      const driftX = Math.sin(time * 0.36 + c.phase) * 0.04;
      const driftZ = Math.cos(time * 0.31 + c.phase) * 0.03;
      let px = c.basePos.x + driftX + c.scatterOffset.x;
      let pz = c.basePos.z + driftZ + c.scatterOffset.z;

      // Maintain respectful clearance around the soda can body
      const dx = px - canX;
      const dz = pz - canZ;
      const dist = Math.hypot(dx, dz);
      const minDist = 0.86;
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) / dist;
        px += dx * push;
        pz += dz * push;
      }

      const waveY = getWaveHeightAt ? getWaveHeightAt(px, pz, time) : 0;
      const bob = Math.sin(time * c.bobSpeed + c.phase) * 0.022;

      c.group.position.set(
        px,
        waterLevel + c.submergeOffset + waveY + bob + c.scatterOffset.y,
        pz,
      );

      c.group.rotation.set(
        c.baseRot.x + Math.sin(time * 0.58 + c.phase) * 0.09 + c.scatterVel.z * 0.24,
        c.baseRot.y + Math.sin(time * 0.24 + c.phase) * 0.16,
        c.baseRot.z + Math.cos(time * 0.52 + c.phase) * 0.09 - c.scatterVel.x * 0.24,
      );
    }
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    setTargetFlavour,
    triggerScatter,
    update,
    dispose,
  };
}
