import * as THREE from 'three';
import type { FlavourId } from '../../types';
import { getCitrusSliceTexture } from './proceduralTextures';

interface BotanicalItem {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  phase: number;
  bobSpeed: number;
  bobAmp: number;
  rotSpeed: THREE.Vector3;
  scatterOffset: THREE.Vector3;
  scatterVel: THREE.Vector3;
  depthPlane: number; // -1 foreground, 0 mid, 1 background (for subtle DOF feel)
}

export interface FloatingBotanicalsSystem {
  group: THREE.Group;
  setFlavour: (flavour: FlavourId) => void;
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

export function createCitrusDisc(
  kind: 'grapefruit' | 'lime' | 'lemon' | 'cucumber' | 'passionfruit',
  radius: number,
  thickness: number,
  rindHex: string,
  halfSlice = false,
): THREE.Group {
  const g = new THREE.Group();
  const faceTex = getCitrusSliceTexture(kind);
  const thetaLength = halfSlice ? Math.PI : Math.PI * 2;

  const geo = new THREE.CylinderGeometry(radius, radius, thickness, 28, 1, false, 0, thetaLength);
  const rindMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rindHex),
    roughness: 0.48,
    metalness: 0.02,
  });
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
  });

  const mesh = new THREE.Mesh(geo, [rindMat, faceMat, faceMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  if (halfSlice) {
    // Close the flat cut chord on half slices
    const cutGeo = new THREE.PlaneGeometry(radius * 2, thickness);
    const cutMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FAF0F2'),
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    const cutMesh = new THREE.Mesh(cutGeo, cutMat);
    cutMesh.rotation.y = Math.PI / 2;
    g.add(cutMesh);
  }

  return g;
}

export function createLeafMesh(colorHex: string, doubleLobed = false, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();

  if (doubleLobed) {
    // Kaffir lime figure-8 double leaf
    shape.moveTo(0, -0.34);
    shape.bezierCurveTo(0.14, -0.28, 0.16, -0.1, 0.04, -0.02);
    shape.bezierCurveTo(0.2, 0.05, 0.2, 0.28, 0, 0.38);
    shape.bezierCurveTo(-0.2, 0.28, -0.2, 0.05, -0.04, -0.02);
    shape.bezierCurveTo(-0.16, -0.1, -0.14, -0.28, 0, -0.34);
  } else {
    shape.moveTo(0, -0.3);
    shape.bezierCurveTo(0.16, -0.15, 0.17, 0.12, 0, 0.34);
    shape.bezierCurveTo(-0.17, 0.12, -0.16, -0.15, 0, -0.3);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.center();
  // Add gentle natural leaf cupping & midrib arch
  const leafPos = geo.attributes.position;
  for (let i = 0; i < leafPos.count; i++) {
    const x = leafPos.getX(i);
    const y = leafPos.getY(i);
    const z = leafPos.getZ(i);
    const arch = -y * y * 0.34 + Math.abs(x) * 0.14;
    leafPos.setZ(i, z + arch);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });

  const leaf = new THREE.Mesh(geo, mat);
  leaf.scale.setScalar(scale);
  leaf.castShadow = true;
  g.add(leaf);

  // Subtle central vein rib
  const veinGeo = new THREE.CylinderGeometry(0.005 * scale, 0.008 * scale, 0.56 * scale, 6);
  const veinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8FB876'),
    roughness: 0.55,
  });
  const vein = new THREE.Mesh(veinGeo, veinMat);
  vein.position.z = 0.012 * scale;
  g.add(vein);

  return g;
}

export function createRhubarbStem(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  // Characteristic D-shaped celery/rhubarb cross section
  shape.moveTo(-0.12, 0);
  shape.quadraticCurveTo(0, 0.07, 0.12, 0);
  shape.quadraticCurveTo(0.11, -0.13, 0, -0.14);
  shape.quadraticCurveTo(-0.11, -0.13, -0.12, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.center();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#C43A68'),
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.5,
  });
  const endMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F3C7D5'),
    roughness: 0.55,
  });

  const mesh = new THREE.Mesh(geo, [endMat, skinMat]);
  mesh.scale.setScalar(scale);
  mesh.castShadow = true;
  g.add(mesh);
  return g;
}

export function createButterflyPeaFlower(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.bezierCurveTo(0.17, 0.1, 0.21, 0.34, 0, 0.44);
  petalShape.bezierCurveTo(-0.21, 0.34, -0.17, 0.1, 0, 0);

  const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.0035,
    bevelSegments: 2,
    curveSegments: 16,
  });

  // Sculpt graceful 3D concave blossom curvature along each petal
  const pAttr = petalGeo.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    const x = pAttr.getX(i);
    const y = pAttr.getY(i);
    const z = pAttr.getZ(i);
    const cup = (x * x) * 1.45 - Math.pow(Math.max(0, y - 0.12), 2.0) * 0.85;
    pAttr.setZ(i, z + cup);
  }
  petalGeo.computeVertexNormals();

  const petalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#473BD9'),
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.38,
    sheen: 0.72,
    sheenColor: new THREE.Color('#9A90FF'),
  });

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.rotation.z = angle;
    petal.rotation.x = 0.32;
    petal.scale.setScalar(i === 0 ? 1.18 : 0.86);
    g.add(petal);
  }

  const centerGeo = new THREE.SphereGeometry(0.065, 14, 14);
  const centerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F7F1C6'),
    roughness: 0.48,
  });
  const center = new THREE.Mesh(centerGeo, centerMat);
  center.position.z = 0.032;
  g.add(center);

  g.scale.setScalar(scale);
  return g;
}

export function createLoosePetalMesh(colorHex = '#473BD9', scale = 1): THREE.Mesh {
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.bezierCurveTo(0.14, 0.08, 0.17, 0.28, 0, 0.36);
  petalShape.bezierCurveTo(-0.17, 0.28, -0.14, 0.08, 0, 0);

  const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 14,
  });
  petalGeo.center();

  const pAttr = petalGeo.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    const x = pAttr.getX(i);
    const y = pAttr.getY(i);
    const z = pAttr.getZ(i);
    const cup = x * x * 1.4 - y * y * 0.65;
    pAttr.setZ(i, z + cup);
  }
  petalGeo.computeVertexNormals();

  const petalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.36,
    sheen: 0.65,
    sheenColor: new THREE.Color('#9A90FF'),
  });

  const mesh = new THREE.Mesh(petalGeo, petalMat);
  mesh.scale.setScalar(scale);
  return mesh;
}

export function createElderflowerCluster(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5A8E69'),
    roughness: 0.6,
  });
  const blossomMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFDF4'),
    roughness: 0.42,
    clearcoat: 0.25,
  });
  const pollenMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E8CE72'),
    roughness: 0.55,
  });

  const mainStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.38, 8), stemMat);
  mainStem.position.y = -0.14;
  g.add(mainStem);

  const floretGeo = new THREE.SphereGeometry(0.042, 8, 8);
  const centerGeo = new THREE.SphereGeometry(0.018, 6, 6);

  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.1 + (i % 2) * 0.065;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = 0.05 + Math.cos(r * 6) * 0.04;

    const floret = new THREE.Mesh(floretGeo, blossomMat);
    floret.position.set(x, y, z);
    floret.scale.set(1.15, 0.45, 1.15);
    g.add(floret);

    const pollen = new THREE.Mesh(centerGeo, pollenMat);
    pollen.position.set(x, y + 0.018, z);
    g.add(pollen);
  }

  g.scale.setScalar(scale);
  return g;
}

export function createPassionfruitHalf(scale = 1): THREE.Group {
  const g = new THREE.Group();
  // Outer dark plum hemisphere bowl
  const shellGeo = new THREE.SphereGeometry(
    0.34,
    24,
    16,
    0,
    Math.PI * 2,
    Math.PI * 0.5,
    Math.PI * 0.5,
  );
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#5B1E38'),
    roughness: 0.44,
    clearcoat: 0.4,
    side: THREE.DoubleSide,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.castShadow = true;
  g.add(shell);

  // Top glossy seed-pulp cap
  const capGeo = new THREE.CircleGeometry(0.335, 24);
  capGeo.rotateX(-Math.PI / 2);
  const capMat = new THREE.MeshPhysicalMaterial({
    map: getCitrusSliceTexture('passionfruit'),
    roughness: 0.16,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 0.004;
  g.add(cap);

  g.scale.setScalar(scale);
  return g;
}

function buildFlavourBotanicals(flavour: FlavourId): {
  container: THREE.Group;
  items: BotanicalItem[];
} {
  const container = new THREE.Group();
  const items: BotanicalItem[] = [];

  const addItem = (
    mesh: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    phase: number,
    depthPlane = 0,
  ) => {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    container.add(mesh);
    items.push({
      mesh,
      basePos: new THREE.Vector3(x, y, z),
      baseRot: new THREE.Euler(rx, ry, rz),
      phase,
      bobSpeed: 0.75 + (phase % 0.65),
      bobAmp: 0.05 + (phase % 0.045),
      rotSpeed: new THREE.Vector3(
        (phase - 2.5) * 0.045,
        0.12 + (phase % 0.16),
        (2.0 - phase) * 0.035,
      ),
      scatterOffset: new THREE.Vector3(),
      scatterVel: new THREE.Vector3(),
      depthPlane,
    });
  };

  if (flavour === 'rhubarb') {
    addItem(createCitrusDisc('grapefruit', 0.34, 0.065, '#E46A82', true), -1.45, -0.44, 0.68, 0.35, 0.4, -0.25, 0.4, 0);
    addItem(createCitrusDisc('grapefruit', 0.28, 0.055, '#E46A82', false), 1.52, -0.52, -0.35, 0.18, -0.6, 0.22, 1.8, 1);
    addItem(createRhubarbStem(0.95), -1.12, -0.58, -0.62, 0.42, 0.9, 0.55, 2.5, 1);
    addItem(createRhubarbStem(0.78), 1.18, -0.45, 0.85, -0.35, -0.8, 0.45, 3.6, -1);
    addItem(createLeafMesh('#487D4E', false, 0.85), -1.82, -0.38, -0.1, 0.85, 0.2, 0.4, 4.2, 0);
    addItem(createLeafMesh('#3B6D43', false, 0.72), 1.85, -0.42, 0.25, 0.95, -0.5, -0.3, 5.1, 0);

    // Glossy pink peppercorns
    const pepGeo = new THREE.SphereGeometry(0.055, 12, 12);
    const pepMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#D7587E'),
      roughness: 0.22,
      clearcoat: 0.8,
    });
    const pepCoords: Array<[number, number, number]> = [
      [-0.92, -0.54, 1.05],
      [0.88, -0.56, 1.15],
      [1.36, -0.52, -0.92],
      [-1.35, -0.55, 1.25],
    ];
    pepCoords.forEach(([px, py, pz], idx) => {
      addItem(new THREE.Mesh(pepGeo, pepMat), px, py, pz, idx, idx * 0.7, 0, idx * 1.1, -1);
    });
  } else if (flavour === 'passion') {
    addItem(createPassionfruitHalf(0.92), -1.48, -0.45, 0.58, 0.28, 0.5, -0.22, 0.5, 0);
    addItem(createPassionfruitHalf(0.78), 1.56, -0.48, -0.42, 0.22, -0.8, 0.26, 2.1, 1);
    addItem(createCitrusDisc('lime', 0.3, 0.055, '#3E8738', false), 1.16, -0.46, 0.92, 0.2, 0.3, 0.18, 1.2, -1);
    addItem(createCitrusDisc('lime', 0.26, 0.05, '#3E8738', true), -1.05, -0.54, -0.78, 0.4, -0.4, 0.35, 3.0, 1);
    addItem(createLeafMesh('#3D7A36', true, 0.95), -1.84, -0.4, -0.05, 0.9, 0.45, -0.25, 4.1, 0);
    addItem(createLeafMesh('#4A8B40', true, 0.8), 1.82, -0.42, 0.32, 0.82, -0.6, 0.3, 5.4, 0);

    // Glossy dark passionfruit seeds
    const seedGeo = new THREE.SphereGeometry(0.04, 10, 10);
    seedGeo.scale(1.4, 0.75, 0.9);
    const seedMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#2B170A'),
      roughness: 0.15,
      clearcoat: 0.9,
    });
    const seedCoords: Array<[number, number, number]> = [
      [-0.86, -0.56, 1.08],
      [0.95, -0.54, 1.18],
      [-1.32, -0.52, 1.28],
    ];
    seedCoords.forEach(([sx, sy, sz], idx) => {
      addItem(new THREE.Mesh(seedGeo, seedMat), sx, sy, sz, 0.2, idx * 1.1, 0.3, idx * 1.4, -1);
    });
  } else if (flavour === 'indigo') {
    addItem(createButterflyPeaFlower(0.92), -1.42, -0.42, 0.62, -0.45, 0.4, 0.22, 0.6, 0);
    addItem(createButterflyPeaFlower(0.84), 1.48, -0.44, 0.75, -0.55, -0.5, -0.18, 2.2, -1);
    addItem(createButterflyPeaFlower(0.75), -1.18, -0.5, -0.82, -0.35, 0.9, 0.3, 3.9, 1);
    addItem(createCitrusDisc('lemon', 0.33, 0.058, '#E3BF24', false), 1.52, -0.48, -0.42, 0.24, -0.45, 0.18, 1.3, 1);
    addItem(createCitrusDisc('lemon', 0.27, 0.052, '#E3BF24', true), -0.98, -0.46, 1.05, 0.32, 0.65, -0.2, 2.8, -1);
    addItem(createLeafMesh('#4A7E56', false, 0.88), -1.85, -0.42, -0.12, 0.88, 0.35, 0.35, 4.6, 0);
    addItem(createLeafMesh('#558C60', false, 0.76), 1.88, -0.4, 0.18, 0.92, -0.4, -0.28, 5.5, 0);
  } else {
    addItem(createCitrusDisc('cucumber', 0.34, 0.068, '#266C47', false), -1.44, -0.44, 0.64, 0.22, 0.35, -0.18, 0.4, 0);
    addItem(createCitrusDisc('cucumber', 0.31, 0.062, '#266C47', false), 1.46, -0.48, -0.38, 0.28, -0.5, 0.24, 1.7, 1);
    addItem(createCitrusDisc('cucumber', 0.25, 0.054, '#266C47', false), 1.06, -0.47, 0.98, 0.18, 0.8, 0.15, 2.9, -1);
    addItem(createElderflowerCluster(0.95), -1.16, -0.42, -0.74, 0.24, 0.5, 0.15, 3.5, 1);
    addItem(createElderflowerCluster(0.84), 1.76, -0.38, 0.34, 0.18, -0.6, -0.2, 4.8, 0);
    addItem(createLeafMesh('#3B815A', false, 0.86), -1.82, -0.42, -0.05, 0.9, 0.25, 0.4, 5.2, 0);

    // Flaky crystalline sea salt pyramids
    const saltGeo = new THREE.OctahedronGeometry(0.055, 0);
    const saltMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFFFFF'),
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
    });
    const saltCoords: Array<[number, number, number]> = [
      [-0.88, -0.52, 1.08],
      [0.82, -0.54, 1.18],
      [-1.3, -0.5, 1.24],
    ];
    saltCoords.forEach(([sx, sy, sz], idx) => {
      addItem(new THREE.Mesh(saltGeo, saltMat), sx, sy, sz, idx * 0.5, idx * 0.9, 0.4, idx * 1.3, -1);
    });
  }

  return { container, items };
}

export function createFloatingBotanicals(initialFlavour: FlavourId): FloatingBotanicalsSystem {
  const group = new THREE.Group();
  group.name = 'FloatingBotanicals';

  const flavourSets = new Map<
    FlavourId,
    { container: THREE.Group; items: BotanicalItem[] }
  >();

  const flavours: FlavourId[] = ['rhubarb', 'passion', 'indigo', 'cucumber'];
  for (const f of flavours) {
    const built = buildFlavourBotanicals(f);
    built.container.visible = f === initialFlavour;
    group.add(built.container);
    flavourSets.set(f, built);
  }

  let activeFlavour: FlavourId = initialFlavour;

  const setFlavour = (flavour: FlavourId) => {
    activeFlavour = flavour;
    flavourSets.forEach((set, key) => {
      set.container.visible = key === flavour;
    });
  };

  const triggerScatter = (strength = 1.0) => {
    const active = flavourSets.get(activeFlavour);
    if (!active) return;

    for (const item of active.items) {
      const dirX = item.basePos.x >= 0 ? 1 : -1;
      const dirZ = item.basePos.z >= 0 ? 0.65 : -0.65;
      item.scatterVel.set(
        dirX * (0.85 + Math.random() * 0.75) * strength,
        (0.55 + Math.random() * 0.6) * strength,
        dirZ * (0.45 + Math.random() * 0.5) * strength,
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
    const active = flavourSets.get(activeFlavour);
    if (!active) return;

    const clampedDt = Math.min(dt, 0.05);
    const springK = 14;
    const damping = 4.6;

    for (const item of active.items) {
      // Spring-return scatter impulse back to resting floating position
      const ax = -springK * item.scatterOffset.x - damping * item.scatterVel.x;
      const ay = -springK * item.scatterOffset.y - damping * item.scatterVel.y;
      const az = -springK * item.scatterOffset.z - damping * item.scatterVel.z;

      item.scatterVel.x += ax * clampedDt;
      item.scatterVel.y += ay * clampedDt;
      item.scatterVel.z += az * clampedDt;

      item.scatterOffset.x += item.scatterVel.x * clampedDt;
      item.scatterOffset.y += item.scatterVel.y * clampedDt;
      item.scatterOffset.z += item.scatterVel.z * clampedDt;

      const swayX = Math.cos(time * 0.42 + item.phase) * 0.045;
      let px = item.basePos.x + swayX + item.scatterOffset.x;
      let pz = item.basePos.z + item.scatterOffset.z;

      // Keep ingredients cleanly outside the soda can radius (0.76) so they never clip the body
      const dx = px - canX;
      const dz = pz - canZ;
      const dist = Math.hypot(dx, dz);
      const minDist = 0.78;
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) / dist;
        px += dx * push;
        pz += dz * push;
      }

      const waveY = getWaveHeightAt ? getWaveHeightAt(px, pz, time) : 0;
      const bob = Math.sin(time * item.bobSpeed + item.phase) * (item.bobAmp * 0.65);

      item.mesh.position.set(
        px,
        waterLevel + (item.basePos.y + 0.45) + waveY + bob + item.scatterOffset.y,
        pz,
      );

      item.mesh.rotation.set(
        item.baseRot.x + Math.sin(time * 0.72 + item.phase) * 0.14 + item.scatterVel.z * 0.28,
        item.baseRot.y + time * item.rotSpeed.y,
        item.baseRot.z + Math.cos(time * 0.68 + item.phase) * 0.12 - item.scatterVel.x * 0.28,
      );
    }
  };

  const dispose = () => {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
  };

  return {
    group,
    setFlavour,
    triggerScatter,
    update,
    dispose,
  };
}
