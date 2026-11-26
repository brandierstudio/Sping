import * as THREE from 'three';
import { PRODUCT_MAP } from '../../data/products';
import { splashCrownFragmentShader, splashCrownVertexShader } from '../../shaders/waterShaders';
import type { FlavourId } from '../../types';

interface Droplet {
  active: boolean;
  pos: THREE.Vector3;
  prevY: number;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
  canEmitRipple: boolean;
}

export interface SplashParticleSystem {
  group: THREE.Group;
  mesh: THREE.InstancedMesh;
  setFlavour: (flavour: FlavourId) => void;
  spawnSplash: (
    originX: number,
    originY: number,
    originZ: number,
    intensity?: number,
    biasDirX?: number,
    biasDirZ?: number,
  ) => void;
  update: (
    dt: number,
    waterLevel: number,
    onDropletLand?: (x: number, z: number, strength: number) => void,
  ) => void;
  dispose: () => void;
}

// Pre-allocated scratch helpers (zero GC in render loop)
const _dummy = new THREE.Object3D();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();

/**
 * Coordinated multi-layer fluid splash VFX:
 * 1. Asymmetric deforming annular liquid splash crown/fan mesh with organic tapered fingers
 * 2. Pooled ballistic instanced water droplets (small/medium/large) with air drag,
 *    velocity-aligned stretch, and water-surface landing detection that triggers secondary ripples.
 */
export function createSplashParticles(
  initialFlavour: FlavourId,
  budget: number,
  isSoftwareGl = false,
): SplashParticleSystem {
  const group = new THREE.Group();
  group.name = 'SplashVFXSystem';

  const product = PRODUCT_MAP[initialFlavour];
  const liquidColor = new THREE.Color(product.liquid);
  const highlightColor = new THREE.Color(product.liquidHighlight);

  // Layer 1: Asymmetric Deforming Liquid Crown / Splash Sheet
  const crownGeo = new THREE.CylinderGeometry(1, 1, 1, isSoftwareGl ? 36 : 56, 12, true);
  // Normalize UVs so v = 0 at bottom (y = -0.5) and v = 1 at top (y = +0.5)
  const crownMat = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 1.0 },
      uBiasDir: { value: new THREE.Vector2(1, 0) },
      uIntensity: { value: 1.0 },
      uLiquidColor: { value: liquidColor.clone() },
      uHighlightColor: { value: highlightColor.clone() },
    },
    vertexShader: splashCrownVertexShader,
    fragmentShader: splashCrownFragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const crownMesh = new THREE.Mesh(crownGeo, crownMat);
  crownMesh.visible = false;
  crownMesh.frustumCulled = false;
  crownMesh.renderOrder = 7;
  group.add(crownMesh);

  let crownActive = false;
  let crownElapsed = 0;
  let crownDuration = 0.56;

  // Layer 2: Pooled Ballistic Instanced Liquid Droplets
  const geo = new THREE.SphereGeometry(0.044, 8, 8);
  const mat = new THREE.MeshPhysicalMaterial({
    color: highlightColor.clone().lerp(liquidColor, 0.42),
    roughness: 0.04,
    metalness: 0.02,
    transparent: true,
    opacity: 0.84,
    ior: 1.333,
    reflectivity: 0.95,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.9,
    depthWrite: false,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, budget);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  group.add(mesh);

  const pool: Droplet[] = [];
  for (let i = 0; i < budget; i++) {
    pool.push({
      active: false,
      pos: new THREE.Vector3(0, -100, 0),
      prevY: -100,
      vel: new THREE.Vector3(),
      age: 0,
      maxAge: 1,
      baseScale: 1,
      canEmitRipple: false,
    });
    _dummy.position.set(0, -100, 0);
    _dummy.scale.setScalar(0.0001);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  let cursor = 0;
  let secondaryRippleCooldown = 0;

  const setFlavour = (flavour: FlavourId) => {
    const p = PRODUCT_MAP[flavour];
    liquidColor.set(p.liquid);
    highlightColor.set(p.liquidHighlight);
    crownMat.uniforms.uLiquidColor.value.copy(liquidColor);
    crownMat.uniforms.uHighlightColor.value.copy(highlightColor);
    mat.color.copy(highlightColor).lerp(liquidColor, 0.42);
  };

  const spawnSplash = (
    originX: number,
    originY: number,
    originZ: number,
    intensity = 1.0,
    biasDirX = 0.85,
    biasDirZ = 0.25,
  ) => {
    const clampedIntensity = Math.min(1.5, Math.max(0.35, intensity));
    const biasLen = Math.hypot(biasDirX, biasDirZ) || 1;
    const bx = biasDirX / biasLen;
    const bz = biasDirZ / biasLen;

    // Trigger asymmetric splash crown sheet for substantial impacts
    if (clampedIntensity >= 0.55) {
      crownActive = true;
      crownElapsed = 0;
      crownDuration = 0.48 + clampedIntensity * 0.14;
      crownMesh.visible = true;
      crownMesh.position.set(originX, originY - 0.02, originZ);
      crownMat.uniforms.uProgress.value = 0.0;
      crownMat.uniforms.uIntensity.value = clampedIntensity;
      crownMat.uniforms.uBiasDir.value.set(bx, bz);
    }

    // Launch weighted distribution of small mist droplets, medium streams, and occasional large drops
    const count = Math.min(budget, Math.round(budget * Math.min(1.0, 0.68 * clampedIntensity)));
    for (let i = 0; i < count; i++) {
      const droplet = pool[cursor];
      cursor = (cursor + 1) % budget;

      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const rx = Math.cos(angle);
      const rz = Math.sin(angle);
      const asymBoost = 1.0 + 0.58 * (rx * bx + rz * bz);

      // Weighted toward smaller droplets (70% fine spray, 22% medium, 8% larger droplets)
      const sizeRoll = Math.random();
      const baseScale =
        sizeRoll < 0.68
          ? 0.3 + Math.random() * 0.42
          : sizeRoll < 0.92
            ? 0.72 + Math.random() * 0.55
            : 1.25 + Math.random() * 0.55;

      const ringRadius = 0.42 + Math.random() * 0.26;
      const radialSpeed = (1.15 + Math.random() * 2.65) * clampedIntensity * asymBoost;
      const upSpeed = (2.1 + Math.random() * 3.65) * clampedIntensity * (0.75 + 0.35 * asymBoost);

      droplet.active = true;
      droplet.age = 0;
      droplet.maxAge = 0.52 + Math.random() * 0.75;
      droplet.baseScale = baseScale;
      droplet.canEmitRipple = baseScale > 1.05;
      droplet.pos.set(
        originX + rx * ringRadius,
        originY + Math.random() * 0.12,
        originZ + rz * ringRadius,
      );
      droplet.prevY = droplet.pos.y;
      droplet.vel.set(rx * radialSpeed, upSpeed, rz * radialSpeed);
    }
  };

  const update = (
    dt: number,
    waterLevel: number,
    onDropletLand?: (x: number, z: number, strength: number) => void,
  ) => {
    const clampedDt = Math.min(dt, 0.05);
    secondaryRippleCooldown = Math.max(0, secondaryRippleCooldown - clampedDt);

    // Update splash crown sheet
    if (crownActive) {
      crownElapsed += clampedDt;
      const prog = crownElapsed / crownDuration;
      if (prog >= 1.0) {
        crownActive = false;
        crownMesh.visible = false;
      } else {
        crownMat.uniforms.uProgress.value = prog;
      }
    }

    // Update ballistic droplets
    const gravity = -9.81;
    let anyDirty = false;

    for (let i = 0; i < budget; i++) {
      const d = pool[i];
      if (!d.active) continue;

      anyDirty = true;
      d.age += clampedDt;
      d.prevY = d.pos.y;

      const drag = Math.exp(-0.75 * clampedDt);
      d.vel.x *= drag;
      d.vel.z *= drag;
      d.vel.y += gravity * clampedDt;

      d.pos.x += d.vel.x * clampedDt;
      d.pos.y += d.vel.y * clampedDt;
      d.pos.z += d.vel.z * clampedDt;

      // Detect droplet re-entering water surface to emit subtle secondary ripple
      const hitWater = d.prevY > waterLevel && d.pos.y <= waterLevel && d.vel.y < -0.5;
      if (hitWater && d.canEmitRipple && onDropletLand && secondaryRippleCooldown <= 0) {
        onDropletLand(d.pos.x, d.pos.z, Math.min(0.45, d.baseScale * 0.24));
        secondaryRippleCooldown = 0.09;
      }

      if (hitWater || d.age >= d.maxAge || d.pos.y < waterLevel - 0.18) {
        d.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const lifeT = d.age / d.maxAge;
      const shrink = 1.0 - lifeT * lifeT * 0.65;
      const speed = d.vel.length();
      // Stretch droplet organically along flight velocity vector
      const stretch = 1.0 + Math.min(speed * 0.24, 1.55);

      _dummy.position.copy(d.pos);
      if (speed > 0.05) {
        _dir.copy(d.vel).divideScalar(speed);
        _quat.setFromUnitVectors(_up, _dir);
        _dummy.quaternion.copy(_quat);
      }
      const s = Math.max(0.001, d.baseScale * shrink);
      _dummy.scale.set(s * 0.78, s * stretch, s * 0.78);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }

    if (anyDirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    crownGeo.dispose();
    crownMat.dispose();
    geo.dispose();
    mat.dispose();
  };

  return {
    group,
    mesh,
    setFlavour,
    spawnSplash,
    update,
    dispose,
  };
}
