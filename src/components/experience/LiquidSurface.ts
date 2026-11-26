import * as THREE from 'three';
import { PRODUCT_MAP } from '../../data/products';
import {
  volumeFragmentShader,
  volumeVertexShader,
  waterFragmentShader,
  waterVertexShader,
} from '../../shaders/waterShaders';
import type { FlavourId, QualityTier } from '../../types';

const MAX_IMPACTS = 6;

export interface LiquidSystem {
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  volumeMesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  volumeMaterial: THREE.ShaderMaterial;
  setTargetFlavour: (flavour: FlavourId, immediate?: boolean) => void;
  invalidateOptics: () => void;
  triggerImpact: (x: number, z: number, strength?: number) => void;
  getWaveHeightAt: (x: number, z: number, time: number) => number;
  renderOpticalPasses: (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    waterLevel: number,
    hideDuringCapture: THREE.Object3D[],
    isIdle: boolean,
    allowReflection?: boolean,
  ) => void;
  update: (
    time: number,
    dt: number,
    canX: number,
    canZ: number,
    canVelocity: number,
    waterLevel: number,
    nightMood?: number,
  ) => void;
  dispose: () => void;
}

const _reflectCam = new THREE.PerspectiveCamera();
const _clipPlaneAbove = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _clipPlaneBelow = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
const _savedClearColor = new THREE.Color();

export function createLiquidSystem(
  initialFlavour: FlavourId,
  tier: QualityTier,
  isSoftwareGl: boolean,
): LiquidSystem {
  const group = new THREE.Group();
  group.name = 'LiquidEnvironment';

  const product = PRODUCT_MAP[initialFlavour];

  const targetLiquid = new THREE.Color(product.liquid);
  const targetDeep = new THREE.Color(product.liquidDeep);
  const targetHighlight = new THREE.Color(product.liquidHighlight);
  const targetBgDay = new THREE.Color(product.background);
  const targetBgNight = new THREE.Color(product.night.background);
  const targetLiquidNight = new THREE.Color(product.liquid).multiplyScalar(0.68);
  const targetDeepNight = new THREE.Color(product.liquidDeep).multiplyScalar(0.55);
  const targetHighlightNight = new THREE.Color(product.night.rimColor).lerp(
    new THREE.Color(product.liquidHighlight),
    0.45,
  );

  const currentLiquid = targetLiquid.clone();
  const currentDeep = targetDeep.clone();
  const currentHighlight = targetHighlight.clone();
  const currentBg = targetBgDay.clone();
  const desiredLiquid = new THREE.Color();
  const desiredDeep = new THREE.Color();
  const desiredHighlight = new THREE.Color();
  const desiredBg = new THREE.Color();

  // Enable planar reflection & refraction render targets on hardware GPU HIGH/MEDIUM tiers.
  // On software WebGL / LOW tier, fall back cleanly to crystal-clear alpha-blended Beer-Lambert water.
  const useOpticalTargets = !isSoftwareGl && (tier === 'HIGH' || tier === 'MEDIUM');
  const rtSize = tier === 'HIGH' ? 512 : 384;

  const reflectionTarget = useOpticalTargets
    ? new THREE.WebGLRenderTarget(rtSize, rtSize, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
      })
    : null;

  const refractionTarget = useOpticalTargets
    ? new THREE.WebGLRenderTarget(rtSize, rtSize, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
      })
    : null;

  const reflectMatrix = new THREE.Matrix4();

  // Fixed 6-slot impact ripple pool (x, z, age, strength)
  const impacts: THREE.Vector4[] = Array.from(
    { length: MAX_IMPACTS },
    () => new THREE.Vector4(0, 0, 10.0, 0.0),
  );
  let impactCursor = 0;

  const segX = tier === 'HIGH' ? 120 : tier === 'MEDIUM' ? 84 : 52;
  const segZ = tier === 'HIGH' ? 76 : tier === 'MEDIUM' ? 52 : 34;

  // Water surface extends from rear studio horizon (z = -6.2) to crisp front cutaway boundary (z = frontZ)
  const frontZ = 1.62;
  const surfaceDepth = 7.82;
  const surfaceCenterZ = frontZ - surfaceDepth * 0.5;
  const surfaceGeo = new THREE.PlaneGeometry(18, surfaceDepth, segX, segZ);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLiquidColor: { value: currentLiquid },
      uLiquidDeepColor: { value: currentDeep },
      uHighlightColor: { value: currentHighlight },
      uBgColor: { value: currentBg },
      uAmplitude: { value: 1.0 },
      uFrequency: { value: 1.0 },
      uImpacts: { value: impacts },
      uCanPosition: { value: new THREE.Vector2(0, 0) },
      uCanVelocity: { value: 0.0 },
      uReflectMatrix: { value: reflectMatrix },
      uReflectionMap: { value: reflectionTarget ? reflectionTarget.texture : null },
      uRefractionMap: { value: refractionTarget ? refractionTarget.texture : null },
      uHasReflection: { value: 0.0 },
      uHasRefraction: { value: 0.0 },
      uFrontZ: { value: frontZ },
      uNightMood: { value: 0.0 },
      uOpacity: { value: 0.82 },
    },
    vertexShader: waterVertexShader,
    fragmentShader: waterFragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const surfaceMesh = new THREE.Mesh(surfaceGeo, material);
  surfaceMesh.rotation.x = -Math.PI / 2;
  surfaceMesh.position.set(0, -0.42, surfaceCenterZ);
  surfaceMesh.renderOrder = 5;
  group.add(surfaceMesh);

  // Transparent front cutaway volume pane aligned seamlessly to the animated water surface at z = frontZ
  // Subdivided horizontally so its top edge undulates in exact sync with the surface waves!
  const volumeHeight = 4.6;
  const volumeGeo = new THREE.PlaneGeometry(18, volumeHeight, segX, 2);
  const volumeMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAmplitude: { value: 1.0 },
      uFrequency: { value: 1.0 },
      uImpacts: { value: impacts },
      uCanPosition: { value: new THREE.Vector2(0, 0) },
      uCanVelocity: { value: 0.0 },
      uLiquidColor: { value: currentLiquid },
      uLiquidDeepColor: { value: currentDeep },
      uHighlightColor: { value: currentHighlight },
      uOpacity: { value: 0.84 },
      uRefractionMap: { value: refractionTarget ? refractionTarget.texture : null },
      uHasRefraction: { value: 0.0 },
      uNightMood: { value: 0.0 },
    },
    vertexShader: volumeVertexShader,
    fragmentShader: volumeFragmentShader,
    transparent: true,
    depthWrite: false,
  });

  const volumeMesh = new THREE.Mesh(volumeGeo, volumeMaterial);
  volumeMesh.position.set(0, -0.42 - volumeHeight * 0.5, frontZ);
  volumeMesh.renderOrder = 6;
  group.add(volumeMesh);

  // Soft underwater contact shadow beneath the submerged base of the can
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, 'rgba(18, 8, 16, 0.34)');
  grad.addColorStop(0.55, 'rgba(18, 8, 16, 0.12)');
  grad.addColorStop(1, 'rgba(18, 8, 16, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);

  const shadowGeo = new THREE.PlaneGeometry(2.4, 2.4);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, -1.55, 0);
  shadowPlane.renderOrder = 1;
  group.add(shadowPlane);

  let frameCounter = 0;
  const invalidateOptics = () => {
    material.uniforms.uHasReflection.value = 0.0;
    material.uniforms.uHasRefraction.value = 0.0;
    volumeMaterial.uniforms.uHasRefraction.value = 0.0;
    frameCounter = 0;
  };

  const setTargetFlavour = (flavour: FlavourId, immediate = false) => {
    // Render targets are screen-space captures, not persistent product artwork.
    // Never sample the previous flavour or previous camera after an atomic commit.
    invalidateOptics();
    const p = PRODUCT_MAP[flavour];
    targetLiquid.set(p.liquid);
    targetDeep.set(p.liquidDeep);
    targetHighlight.set(p.liquidHighlight);
    targetBgDay.set(p.background);
    targetBgNight.set(p.night.background);
    targetLiquidNight.set(p.liquid).multiplyScalar(0.68);
    targetDeepNight.set(p.liquidDeep).multiplyScalar(0.55);
    targetHighlightNight.set(p.night.rimColor).lerp(new THREE.Color(p.liquidHighlight), 0.45);
    if (immediate) {
      currentLiquid.copy(targetLiquid);
      currentDeep.copy(targetDeep);
      currentHighlight.copy(targetHighlight);
      currentBg.copy(targetBgDay);
      for (const impact of impacts) impact.set(0, 0, 10, 0);
      material.uniforms.uCanVelocity.value = 0;
      volumeMaterial.uniforms.uCanVelocity.value = 0;
    }
  };

  const triggerImpact = (x: number, z: number, strength = 1.0) => {
    const slot = impacts[impactCursor];
    impactCursor = (impactCursor + 1) % MAX_IMPACTS;
    slot.set(x, z, 0.0, Math.min(1.85, Math.max(0.18, strength)));
  };

  const getWaveHeightAt = (x: number, z: number, time: number): number => {
    const w1 = Math.sin(x * 2.2 + time * 1.25) * 0.014;
    const w2 = Math.cos(z * 1.85 - time * 0.95) * 0.011;
    const w3 = Math.sin((x * 1.35 - z * 1.55) + time * 1.7) * 0.007;
    let ripple = 0;
    for (let i = 0; i < MAX_IMPACTS; i++) {
      const imp = impacts[i];
      if (imp.z < 3.0 && imp.w > 0.02) {
        const r = Math.hypot(x - imp.x, z - imp.y);
        const front = r - 2.35 * imp.z;
        const env = Math.exp(-Math.abs(front) * 1.85) * Math.exp(-imp.z * 1.45);
        ripple += imp.w * Math.sin(front * 12.5) * env * 0.085;
      }
    }
    return w1 + w2 + w3 + ripple;
  };

  const renderOpticalPasses = (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    waterLevel: number,
    hideDuringCapture: THREE.Object3D[],
    isIdle: boolean,
    allowReflection = true,
  ) => {
    if (!useOpticalTargets || !reflectionTarget || !refractionTarget) return;

    frameCounter++;
    // Idle captures can be reused; moving cans need a current screen-space image.
    // During the opening fall omit the costly mirrored pass, not the live refraction.
    const cadence = isIdle ? (tier === 'HIGH' ? 3 : 4) : 1;
    const needsFresh = material.uniforms.uHasRefraction.value < 0.5 ||
      (allowReflection && material.uniforms.uHasReflection.value < 0.5);
    if (!allowReflection) material.uniforms.uHasReflection.value = 0;
    if (!needsFresh && frameCounter > 1 && frameCounter % cadence !== 0) return;
    // Flags become valid only after successful new captures, never before.
    material.uniforms.uHasRefraction.value = 0;
    volumeMaterial.uniforms.uHasRefraction.value = 0;
    material.uniforms.uHasReflection.value = 0;
    const skipReflectionThisFrame = !allowReflection;

    // Save renderer state so try/finally always restores cleanly
    const prevTarget = renderer.getRenderTarget();
    const prevClipping = renderer.localClippingEnabled;
    const prevClipPlanes = renderer.clippingPlanes;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevClearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(_savedClearColor);

    const prevVisibilities = hideDuringCapture.map((o) => o.visible);
    const prevGroupVis = group.visible;

    try {
      // Exclude water & splash meshes to prevent rendering feedback loops
      group.visible = false;
      for (const obj of hideDuringCapture) obj.visible = false;
      renderer.shadowMap.autoUpdate = false;

      // 1. Only geometry physically BELOW the current waterline may contribute
      // to the submerged image. Above-water cans cannot become underwater ghosts.
      _clipPlaneBelow.set(new THREE.Vector3(0, -1, 0), waterLevel + 0.005);
      renderer.localClippingEnabled = true;
      renderer.clippingPlanes = [_clipPlaneBelow];
      camera.updateMatrixWorld(true);
      renderer.setRenderTarget(refractionTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);

      // 2. Planar Reflection Pass (mirrored camera across y = waterLevel, clipped above water)
      if (!skipReflectionThisFrame) {
        _reflectCam.copy(camera);
        _reflectCam.position.y = 2 * waterLevel - camera.position.y;
        _reflectCam.up.set(0, -1, 0);
        // Mirror look target across water plane
        const lookY = 2 * waterLevel - -0.16;
        _reflectCam.lookAt(0, lookY, 0);
        _reflectCam.updateMatrixWorld(true);
        _reflectCam.updateProjectionMatrix();

        reflectMatrix.multiplyMatrices(
          _reflectCam.projectionMatrix,
          _reflectCam.matrixWorldInverse,
        );

        _clipPlaneAbove.set(new THREE.Vector3(0, 1, 0), -waterLevel + 0.01);
        renderer.localClippingEnabled = true;
        renderer.clippingPlanes = [_clipPlaneAbove];

        renderer.setRenderTarget(reflectionTarget);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, false);
        renderer.render(scene, _reflectCam);
        material.uniforms.uHasReflection.value = 1.0;
      }
      material.uniforms.uHasRefraction.value = 1.0;
      volumeMaterial.uniforms.uHasRefraction.value = 1.0;
    } finally {
      group.visible = prevGroupVis;
      for (let i = 0; i < hideDuringCapture.length; i++) {
        hideDuringCapture[i].visible = prevVisibilities[i];
      }
      renderer.clippingPlanes = prevClipPlanes;
      renderer.localClippingEnabled = prevClipping;
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.setClearColor(_savedClearColor, prevClearAlpha);
      renderer.setRenderTarget(prevTarget);
    }
  };

  const update = (
    time: number,
    dt: number,
    canX: number,
    canZ: number,
    canVelocity: number,
    waterLevel: number,
    nightMood = 0,
  ) => {
    const clampedDt = Math.min(dt, 0.05);
    const lerpAlpha = 1 - Math.exp(-5.5 * clampedDt);
    const mood = THREE.MathUtils.clamp(nightMood, 0, 1);

    desiredLiquid.copy(targetLiquid).lerp(targetLiquidNight, mood);
    desiredDeep.copy(targetDeep).lerp(targetDeepNight, mood);
    desiredHighlight.copy(targetHighlight).lerp(targetHighlightNight, mood);
    desiredBg.copy(targetBgDay).lerp(targetBgNight, mood);

    currentLiquid.lerp(desiredLiquid, lerpAlpha);
    currentDeep.lerp(desiredDeep, lerpAlpha);
    currentHighlight.lerp(desiredHighlight, lerpAlpha);
    currentBg.lerp(desiredBg, lerpAlpha);

    for (let i = 0; i < MAX_IMPACTS; i++) {
      if (impacts[i].z < 10.0) {
        impacts[i].z += clampedDt;
      }
    }

    const dampedVel = THREE.MathUtils.damp(
      material.uniforms.uCanVelocity.value,
      canVelocity,
      6.0,
      clampedDt,
    );

    material.uniforms.uTime.value = time;
    material.uniforms.uCanPosition.value.set(canX, canZ);
    material.uniforms.uCanVelocity.value = dampedVel;
    material.uniforms.uNightMood.value = mood;

    volumeMaterial.uniforms.uTime.value = time;
    volumeMaterial.uniforms.uCanPosition.value.set(canX, canZ);
    volumeMaterial.uniforms.uCanVelocity.value = dampedVel;
    volumeMaterial.uniforms.uNightMood.value = mood;

    surfaceMesh.position.y = waterLevel;
    volumeMesh.position.y = waterLevel - volumeHeight * 0.5;
    shadowPlane.position.x = canX;
    shadowPlane.position.z = canZ;
  };

  const dispose = () => {
    reflectionTarget?.dispose();
    refractionTarget?.dispose();
    surfaceGeo.dispose();
    material.dispose();
    volumeGeo.dispose();
    volumeMaterial.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    shadowTex.dispose();
  };

  return {
    group,
    surfaceMesh,
    volumeMesh,
    material,
    volumeMaterial,
    setTargetFlavour,
    invalidateOptics,
    triggerImpact,
    getWaveHeightAt,
    renderOpticalPasses,
    update,
    dispose,
  };
}
