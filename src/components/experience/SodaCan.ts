import * as THREE from 'three';
import type { FlavourId } from '../../types';
import {
  CAN_BODY_RADIUS,
  CAN_HALF_HEIGHT,
  CAN_LID_DECK_Y_OFFSET,
  createCanLidAssembly,
} from './CanLidRig';
import {
  getBrushedMetalMaps,
  getCanLabelTexture,
  getCondensationMaps,
} from './proceduralTextures';

interface WetBead {
  instanceIndex: number;
  trailStartIndex: number;
  theta: number;
  y: number;
  startY: number;
  endY: number;
  baseSize: number;
  size: number;
  pinThreshold: number;
  mobility: number;
  speedY: number;
  speedTheta: number;
  mobile: boolean;
  pauseTimer: number;
  phase: number;
}

export interface CanMotionInput {
  rotX: number;
  rotZ: number;
  dragSpeed: number;
  shakeEnergy: number;
}

export interface SodaCanRig {
  group: THREE.Group;
  danceOffsetGroup: THREE.Group;
  spinGroup: THREE.Group;
  hitMesh: THREE.Mesh;
  labelMaterial: THREE.MeshPhysicalMaterial;
  lidAssembly: ReturnType<typeof createCanLidAssembly>;
  bodyRadius: number;
  halfHeight: number;
  setFlavour: (flavour: FlavourId, maxAnisotropy?: number) => void;
  setLidOpened: (opened: boolean) => void;
  update: (
    dt: number,
    reducedMotion?: boolean,
    waterLevel?: number,
    motion?: CanMotionInput,
  ) => void;
  getLowestRimWorldPoint: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

const _rimLocal = new THREE.Vector3();
const _rimWorld = new THREE.Vector3();
const _beadDummy = new THREE.Object3D();
const _worldGravity = new THREE.Vector3(0, -1, 0);
const _invCanQuat = new THREE.Quaternion();
const _localGravity = new THREE.Vector3();

const TRAIL_SEGMENTS_PER_RUNNER = 5;

/**
 * Constructs a canonical photorealistic slender 330ml European aluminium soda can:
 *  - High-clarity brushed & polished chilled aluminium with sharp studio specular response
 *  - Coated satin-litho botanical wrap with crisp typography & moisture integration
 *  - Real hinged stay-on lid assembly shared with V5 intro opener (preserves opened state on entry)
 *  - Alive 3-tier clear refractive condensation beads + real tilt/drag-responsive runoff
 *    droplets that slide, swell subtly, and leave thin glistening wet vertical trails.
 */
export function createSodaCan(
  initialFlavour: FlavourId,
  maxAnisotropy = 8,
  isSoftwareGl = false,
): SodaCanRig {
  const group = new THREE.Group();
  group.name = 'SprigSodaCan';

  const danceOffsetGroup = new THREE.Group();
  danceOffsetGroup.name = 'CanDanceOffset';
  group.add(danceOffsetGroup);

  const spinGroup = new THREE.Group();
  spinGroup.name = 'CanSpinRig';
  danceOffsetGroup.add(spinGroup);

  const { normalMap: condNormal, roughnessMap: condRoughness } = getCondensationMaps(
    Math.min(6, maxAnisotropy),
  );
  const { roughnessMap: brushedRough, normalMap: brushedNormal } = getBrushedMetalMaps();
  const initialLabel = getCanLabelTexture(initialFlavour, maxAnisotropy);

  // Sleek European 330ml beverage can ratio (diameter 58mm, height 146mm -> radius 0.515, height 2.52)
  const bodyRadius = CAN_BODY_RADIUS;
  const halfHeight = CAN_HALF_HEIGHT;
  const radialSegments = isSoftwareGl ? 64 : 96;

  // Printed satin-litho sleeve over chilled aluminium:
  // Crisp, opaque printed metal ink (never chrome or bleached white) with subtle moisture micro-relief
  const labelMaterial = new THREE.MeshPhysicalMaterial({
    map: initialLabel,
    color: new THREE.Color('#FFFFFF'),
    normalMap: condNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: condRoughness,
    roughness: 0.39,
    metalness: 0.08,
    clearcoat: 0.34,
    clearcoatRoughness: 0.24,
    clearcoatNormalMap: condNormal,
    clearcoatNormalScale: new THREE.Vector2(0.18, 0.18),
    envMapIntensity: 0.72,
  });

  // Natural silver brushed chilled aluminium neck, shoulder & tapered bottom heel
  const brushedAluminiumMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#CDD1D6'),
    metalness: 0.96,
    roughness: 0.34,
    roughnessMap: brushedRough,
    normalMap: brushedNormal,
    normalScale: new THREE.Vector2(0.07, 0.07),
    anisotropy: isSoftwareGl ? 0 : 0.45,
    anisotropyRotation: Math.PI * 0.5,
    clearcoat: 0.2,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.96,
  });

  // Natural silver polished neck-in highlight bead alloy
  const polishedRimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#DCE0E5'),
    metalness: 0.97,
    roughness: 0.23,
    clearcoat: 0.22,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.08,
  });

  // 1. Main printed cylindrical wrap
  const labelHeight = 1.94;
  const bodyGeo = new THREE.CylinderGeometry(
    bodyRadius,
    bodyRadius,
    labelHeight,
    radialSegments,
    1,
    true,
  );
  bodyGeo.rotateY(Math.PI);
  bodyGeo.computeTangents();
  const bodyMesh = new THREE.Mesh(bodyGeo, labelMaterial);
  bodyMesh.position.y = -0.02;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  spinGroup.add(bodyMesh);

  // 2. Authentic multi-stage tapered upper neck & shoulder with crisp neck-in bevels
  const shoulderPoints = [
    new THREE.Vector2(bodyRadius, 0.945),
    new THREE.Vector2(bodyRadius - 0.002, 0.988),
    new THREE.Vector2(bodyRadius - 0.015, 1.045),
    new THREE.Vector2(bodyRadius - 0.044, 1.112),
    new THREE.Vector2(bodyRadius - 0.072, 1.178),
    new THREE.Vector2(bodyRadius - 0.084, 1.224),
  ];
  const shoulderGeo = new THREE.LatheGeometry(shoulderPoints, radialSegments);
  shoulderGeo.computeVertexNormals();
  const shoulderMesh = new THREE.Mesh(shoulderGeo, brushedAluminiumMat);
  shoulderMesh.castShadow = true;
  shoulderMesh.receiveShadow = true;
  spinGroup.add(shoulderMesh);

  // Fine machined neck-in shoulder highlight ring
  const neckBeadGeo = new THREE.TorusGeometry(bodyRadius - 0.004, 0.0045, 10, radialSegments);
  neckBeadGeo.rotateX(Math.PI / 2);
  const neckBeadMesh = new THREE.Mesh(neckBeadGeo, polishedRimMat);
  neckBeadMesh.position.y = 0.952;
  spinGroup.add(neckBeadMesh);

  // 3-7. Canonical V5 hinged aluminum top lid assembly (rolled rim, real aperture, inward flap, stay-on ring)
  const lidAssembly = createCanLidAssembly({
    includeCavity: true,
    isSoftwareGl,
    radialSegments,
  });
  lidAssembly.group.position.y = CAN_LID_DECK_Y_OFFSET;
  spinGroup.add(lidAssembly.group);

  // 8. Tapered bottom aluminium heel & concave pressure dome chime
  const bottomPoints = [
    new THREE.Vector2(0.001, -1.19),
    new THREE.Vector2(0.24, -1.21),
    new THREE.Vector2(0.36, -1.26),
    new THREE.Vector2(0.41, -1.258),
    new THREE.Vector2(0.472, -1.195),
    new THREE.Vector2(bodyRadius - 0.014, -1.09),
    new THREE.Vector2(bodyRadius, -0.985),
  ];
  const bottomGeo = new THREE.LatheGeometry(bottomPoints, radialSegments);
  bottomGeo.computeVertexNormals();
  const bottomMesh = new THREE.Mesh(bottomGeo, brushedAluminiumMat);
  bottomMesh.castShadow = true;
  bottomMesh.receiveShadow = true;
  spinGroup.add(bottomMesh);

  // 9. ALIVE 3-TIER REFRACTIVE COLD CONDENSATION SYSTEM
  // Clear optical hemispherical water beads (dense micro + medium + mobile runoff subset)
  // Mobile subset capped cleanly (~12 desktop, 5 software/mobile) using can-local projected gravity
  const runnerCount = isSoftwareGl ? 5 : 13;
  const trailSegmentCount = runnerCount * TRAIL_SEGMENTS_PER_RUNNER;
  const staticBeadCount = isSoftwareGl ? 92 : 290;
  const totalBeadInstances = runnerCount + staticBeadCount;

  const dropletGeo = new THREE.SphereGeometry(1, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.58);
  dropletGeo.rotateX(Math.PI * 0.5);

  const beadWaterLevelUniform = { value: -0.42 };
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E2ECF6'),
    roughness: 0.015,
    metalness: 0.0,
    transparent: true,
    opacity: 0.58,
    ior: 1.333,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.01,
    envMapIntensity: 2.85,
    depthWrite: false,
  });

  dropletMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterLevel = beadWaterLevelUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vBeadWorldPos;
         varying vec3 vBeadLocalNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vBeadLocalNormal = normalize(normal);
         vec4 beadWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
         vBeadWorldPos = beadWp.xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWaterLevel;
         varying vec3 vBeadWorldPos;
         varying vec3 vBeadLocalNormal;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `// Crisp clear optical lens look: refractive dark lower meniscus + bright upper studio glint
         float aboveWater = smoothstep(uWaterLevel - 0.02, uWaterLevel + 0.055, vBeadWorldPos.y);
         float rimEdge = smoothstep(0.18, 0.86, 1.0 - max(vBeadLocalNormal.z, 0.0));
         float lowerCrescent = smoothstep(-0.12, -0.82, vBeadLocalNormal.y) * rimEdge;
         float upperGlint = smoothstep(0.30, 0.88, vBeadLocalNormal.y) * smoothstep(0.14, 0.74, vBeadLocalNormal.z);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.30, lowerCrescent * 0.78);
         gl_FragColor.rgb += vec3(1.0) * upperGlint * 0.52;
         gl_FragColor.a = clamp((0.15 + rimEdge * 0.58 + upperGlint * 0.52) * aboveWater, 0.0, 0.92);
         if (gl_FragColor.a < 0.015) discard;
         #include <dithering_fragment>`,
      );
  };

  // Thin wet glistening streak trails left behind by sliding runner droplets
  const trailMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#DCE8F4'),
    roughness: 0.02,
    metalness: 0.0,
    transparent: true,
    opacity: 0.24,
    ior: 1.333,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    envMapIntensity: 2.1,
    depthWrite: false,
  });

  trailMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterLevel = beadWaterLevelUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vTrailWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 trailWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
         vTrailWorldPos = trailWp.xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWaterLevel;
         varying vec3 vTrailWorldPos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `float aboveWater = smoothstep(uWaterLevel - 0.01, uWaterLevel + 0.05, vTrailWorldPos.y);
         gl_FragColor.a *= aboveWater;
         if (gl_FragColor.a < 0.01) discard;
         #include <dithering_fragment>`,
      );
  };

  const droplets = new THREE.InstancedMesh(dropletGeo, dropletMat, totalBeadInstances);
  const trails = new THREE.InstancedMesh(dropletGeo, trailMat, trailSegmentCount);

  let seed = 9137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const radiusAtY = (y: number): number => {
    if (y > 0.945) {
      const t = Math.min(1, (y - 0.945) / 0.24);
      return bodyRadius - t * t * 0.074;
    }
    if (y < -0.985) {
      const t = Math.min(1, (-0.985 - y) / 0.2);
      return bodyRadius - t * t * 0.04;
    }
    return bodyRadius;
  };

  const placeOnCan = (
    targetMesh: THREE.InstancedMesh,
    idx: number,
    theta: number,
    y: number,
    scaleX: number,
    scaleY: number,
    scaleZ: number,
  ) => {
    const surfaceR = radiusAtY(y);
    const nx = Math.cos(theta);
    const nz = Math.sin(theta);
    _beadDummy.position.set(nx * (surfaceR - 0.0008), y, nz * (surfaceR - 0.0008));
    _beadDummy.lookAt(nx * (surfaceR + 1), y, nz * (surfaceR + 1));
    _beadDummy.scale.set(scaleX, scaleY, scaleZ);
    _beadDummy.updateMatrix();
    targetMesh.setMatrixAt(idx, _beadDummy.matrix);
  };

  const hideTrailInstance = (idx: number) => {
    _beadDummy.position.set(0, -10, 0);
    _beadDummy.scale.setScalar(0.0001);
    _beadDummy.updateMatrix();
    trails.setMatrixAt(idx, _beadDummy.matrix);
  };

  for (let i = 0; i < trailSegmentCount; i++) {
    hideTrailInstance(i);
  }

  // 18 organic condensation clusters across the chilled cylinder
  const clusters: Array<{ theta: number; y: number }> = Array.from({ length: 18 }, () => ({
    theta: rand() * Math.PI * 2,
    y: -0.45 + rand() * 1.54,
  }));

  const runners: WetBead[] = [];

  for (let i = 0; i < totalBeadInstances; i++) {
    let theta: number;
    let y: number;
    let size: number;
    let elongation: number;

    if (i < runnerCount) {
      // Mobile condensation runoff subset (surface tension pins most beads until tilt/drag exceeds threshold)
      const frontBias = i < runnerCount * 0.74;
      theta = frontBias
        ? Math.PI * 0.5 + (rand() - 0.5) * Math.PI * 1.15
        : rand() * Math.PI * 2;
      const startY = 0.56 + rand() * 0.5;
      y = startY - rand() * 0.48;
      const baseSize = 0.013 + rand() * 0.008;
      size = baseSize;
      elongation = 1.45 + rand() * 0.38;

      runners.push({
        instanceIndex: i,
        trailStartIndex: i * TRAIL_SEGMENTS_PER_RUNNER,
        theta,
        y,
        startY,
        endY: -0.48 - rand() * 0.14,
        baseSize,
        size,
        pinThreshold: 0.72 + rand() * 0.24,
        mobility: 0.14 + rand() * 0.18,
        speedY: 0,
        speedTheta: 0,
        mobile: true,
        pauseTimer: 0.6 + rand() * 3.2,
        phase: rand() * Math.PI * 2,
      });
    } else if (i < runnerCount + Math.round(staticBeadCount * 0.18)) {
      // Beads pooling along the cold aluminium tapered neck-in crimp & shoulder
      theta = rand() * Math.PI * 2;
      y = 0.88 + rand() * 0.28;
      size = 0.0055 + rand() * 0.011;
      elongation = 1.04 + rand() * 0.34;
    } else if (i < runnerCount + Math.round(staticBeadCount * 0.58)) {
      // Coalesced droplet colonies (medium drops surrounded by satellite micro-dew)
      const c = clusters[i % clusters.length];
      theta = c.theta + (rand() - 0.5) * 0.38;
      y = THREE.MathUtils.clamp(c.y + (rand() - 0.5) * 0.32, -0.68, 1.12);
      const rRoll = rand();
      size =
        rRoll < 0.62
          ? 0.0038 + rand() * 0.005
          : rRoll < 0.9
            ? 0.009 + rand() * 0.007
            : 0.0165 + rand() * 0.0065;
      elongation = 1.06 + rand() * 0.46;
    } else {
      // Dense chilled micro-mist across the entire cylinder
      theta = rand() * Math.PI * 2;
      const yNorm = Math.pow(rand(), 0.78);
      y = -0.68 + yNorm * 1.76;
      const rRoll = rand();
      size =
        rRoll < 0.76
          ? 0.0032 + rand() * 0.0046
          : rRoll < 0.95
            ? 0.0085 + rand() * 0.006
            : 0.0155 + rand() * 0.0055;
      elongation = 1.03 + rand() * 0.38;
    }

    placeOnCan(droplets, i, theta, y, size * 0.84, size * elongation, size * 0.48);
  }

  droplets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  droplets.instanceMatrix.needsUpdate = true;
  droplets.computeBoundingSphere();
  spinGroup.add(droplets);

  trails.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  trails.instanceMatrix.needsUpdate = true;
  trails.computeBoundingSphere();
  spinGroup.add(trails);

  // 10. Invisible simplified proxy cylinder for fast pointer raycasting (layer 1)
  const hitGeo = new THREE.CylinderGeometry(bodyRadius * 1.18, bodyRadius * 1.18, 2.6, 16);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.name = 'CanHitProxy';
  hitMesh.layers.set(1);
  group.add(hitMesh);

  let creepElapsed = 0;

  const update = (
    dt: number,
    reducedMotion = false,
    waterLevel = -0.42,
    motion?: CanMotionInput,
  ) => {
    beadWaterLevelUniform.value = waterLevel;
    if (reducedMotion || runners.length === 0) return;

    const step = Math.min(dt, 0.033);
    creepElapsed += step;

    const dragSpeed = motion?.dragSpeed ?? 0;
    const shakeEnergy = motion?.shakeEnergy ?? 0;

    // Project world gravity into the can's local cylinder coordinates via inverse world quaternion
    spinGroup.getWorldQuaternion(_invCanQuat);
    _invCanQuat.invert();
    _localGravity.copy(_worldGravity).applyQuaternion(_invCanQuat);

    // Subtle inertial impulse when user drags/shakes the chilled can
    const inertialBoost = Math.min(0.65, dragSpeed * 0.014 + shakeEnergy * 0.45);

    let movedAny = false;
    let trailsDirty = false;

    for (let i = 0; i < runners.length; i++) {
      const b = runners[i];
      if (!b.mobile) continue;

      // Tangent component of local gravity around the curved cylinder wall + axial gravity along Y
      const tangentGravity =
        -_localGravity.x * Math.sin(b.theta) + _localGravity.z * Math.cos(b.theta);
      const drive = Math.hypot(tangentGravity, _localGravity.y) + inertialBoost;

      // Surface-tension contact-angle threshold: beads stay pinned until gravity/tilt/inertia overcomes pinning
      const stickWave = 0.08 * Math.sin(creepElapsed * 1.15 + b.phase);
      if (b.pauseTimer > 0) {
        b.pauseTimer -= step * (1 + inertialBoost * 4.5);
        if (b.pauseTimer > 0 && drive < b.pinThreshold + 0.14) continue;
      }

      const excess = Math.max(0, drive + stickWave - b.pinThreshold);
      const targetSpeedY = THREE.MathUtils.clamp(_localGravity.y * excess * b.mobility, -0.32, 0.12);
      const targetSpeedTheta = THREE.MathUtils.clamp(
        (tangentGravity * excess * b.mobility) / Math.max(radiusAtY(b.y), 0.1),
        -0.48,
        0.48,
      );

      b.speedY = THREE.MathUtils.damp(b.speedY, targetSpeedY, 8, step);
      b.speedTheta = THREE.MathUtils.damp(b.speedTheta, targetSpeedTheta, 8, step);

      if (Math.abs(b.speedY) < 0.0004 && Math.abs(b.speedTheta) < 0.0004) continue;

      b.y += b.speedY * step;
      b.theta = (b.theta + b.speedTheta * step + Math.PI * 2) % (Math.PI * 2);

      // Subtle swelling as the droplet sweeps micro-condensation down the chilled body
      const descentProgress = THREE.MathUtils.clamp(
        (b.startY - b.y) / Math.max(0.25, b.startY - b.endY),
        0,
        1,
      );
      b.size = b.baseSize * (1.0 + descentProgress * 0.24);

      // Recycle smoothly within validated body bounds (above waterline or at shoulder top)
      if (b.y <= Math.max(b.endY, waterLevel - 0.18) || b.y > 1.12) {
        b.y = b.startY;
        b.size = b.baseSize;
        b.speedY = 0;
        b.speedTheta = 0;
        b.pauseTimer = 2.8 + (i % 5) * 1.1;
        for (let s = 0; s < TRAIL_SEGMENTS_PER_RUNNER; s++) {
          hideTrailInstance(b.trailStartIndex + s);
        }
        trailsDirty = true;
      } else if (excess < 0.04 && inertialBoost < 0.08) {
        b.pauseTimer = 0.5 + (i % 3) * 0.35;
      }

      const speedMag = Math.hypot(b.speedY, b.speedTheta * bodyRadius);
      const stretch = 1.38 + Math.min(0.58, speedMag * 2.8);
      placeOnCan(
        droplets,
        b.instanceIndex,
        b.theta,
        b.y,
        b.size * 0.84,
        b.size * stretch,
        b.size * 0.48,
      );
      movedAny = true;

      // Subtle glistening wet streak trailing behind active sliding droplet
      const trailSpan = Math.min(0.24, Math.max(0, b.startY - b.y));
      if (trailSpan > 0.025) {
        for (let s = 0; s < TRAIL_SEGMENTS_PER_RUNNER; s++) {
          const frac = (s + 0.6) / TRAIL_SEGMENTS_PER_RUNNER;
          const ty = b.y + frac * trailSpan;
          const taper = (1 - frac * 0.72) * b.size;
          placeOnCan(
            trails,
            b.trailStartIndex + s,
            b.theta,
            ty,
            taper * 0.38,
            trailSpan * 0.26,
            taper * 0.14,
          );
        }
        trailsDirty = true;
      }
    }

    if (movedAny) {
      droplets.instanceMatrix.needsUpdate = true;
    }
    if (trailsDirty) {
      trails.instanceMatrix.needsUpdate = true;
    }
  };

  const setFlavour = (flavour: FlavourId, aniso = maxAnisotropy) => {
    const nextTex = getCanLabelTexture(flavour, aniso);
    labelMaterial.map = nextTex;
    labelMaterial.needsUpdate = true;
  };

  const setLidOpened = (opened: boolean) => {
    lidAssembly.setOpened(opened);
  };

  const getLowestRimWorldPoint = (out: THREE.Vector3): THREE.Vector3 => {
    spinGroup.updateWorldMatrix(true, false);
    let minY = Infinity;
    const rimY = -halfHeight + 0.02;
    const sampleR = bodyRadius * 0.82;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      _rimLocal.set(Math.cos(a) * sampleR, rimY, Math.sin(a) * sampleR);
      _rimWorld.copy(_rimLocal).applyMatrix4(spinGroup.matrixWorld);
      if (_rimWorld.y < minY) {
        minY = _rimWorld.y;
        out.copy(_rimWorld);
      }
    }
    return out;
  };

  const dispose = () => {
    lidAssembly.dispose();
    bodyGeo.dispose();
    shoulderGeo.dispose();
    neckBeadGeo.dispose();
    bottomGeo.dispose();
    dropletGeo.dispose();
    hitGeo.dispose();
    labelMaterial.dispose();
    brushedAluminiumMat.dispose();
    polishedRimMat.dispose();
    dropletMat.dispose();
    trailMat.dispose();
    hitMat.dispose();
  };

  return {
    group,
    danceOffsetGroup,
    spinGroup,
    hitMesh,
    labelMaterial,
    lidAssembly,
    bodyRadius,
    halfHeight,
    setFlavour,
    setLidOpened,
    update,
    getLowestRimWorldPoint,
    dispose,
  };
}
