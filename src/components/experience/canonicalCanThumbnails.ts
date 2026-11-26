import * as THREE from 'three';
import { FLAVOUR_ORDER } from '../../data/products';
import type { FlavourId } from '../../types';
import { createStudioEnvironmentTexture } from './SceneLighting';
import { createSodaCan } from './SodaCan';

/**
 * Frames any 3D can model cleanly inside an OrthographicCamera using its exact world-space
 * bounding box and a generous 1.18 safety margin so the rolled rim, pull tab, tapered shoulder,
 * printed label, and concave base are NEVER clipped or cropped.
 */
function frameStudioCan(
  camera: THREE.OrthographicCamera,
  model: THREE.Object3D,
  aspect: number,
  margin = 1.18,
) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();

  model.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh &&
      !(obj instanceof THREE.InstancedMesh) &&
      obj.name !== 'CanHitProxy'
    ) {
      if (!obj.geometry.boundingBox) {
        obj.geometry.computeBoundingBox();
      }
      if (obj.geometry.boundingBox) {
        meshBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        box.union(meshBox);
      }
    }
  });

  if (box.isEmpty()) {
    box.setFromObject(model);
  }

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const halfH = Math.max(size.y * 0.5, (size.x * 0.5) / aspect) * margin;
  const halfW = halfH * aspect;

  camera.left = -halfW;
  camera.right = halfW;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.near = 0.1;
  camera.far = 30;
  camera.updateProjectionMatrix();

  // Gentle commercial packshot angle (~6° elevation) showing crisp rolled silver rim + full label
  const direction = new THREE.Vector3(0, 0.11, 1).normalize();
  camera.position.copy(center).addScaledVector(direction, 8);
  camera.lookAt(center);
  camera.updateMatrixWorld(true);
}

/**
 * Renders all four canonical 3D soda cans in an isolated dry neutral tabletop studio
 * (zero water meshes, closed lid, even chilled condensation across full height) onto
 * crisp transparent PNG data URLs. Disposed immediately after baking.
 */
export async function bakeCanonicalCanThumbnails(
  isSoftwareGl: boolean,
  waitForQuiet: () => Promise<boolean>,
  publish: (flavour: FlavourId, url: string) => void,
  flavours: readonly FlavourId[] = FLAVOUR_ORDER,
): Promise<Record<FlavourId, string | null>> {
  const results: Record<FlavourId, string | null> = {
    rhubarb: null,
    passion: null,
    indigo: null,
    cucumber: null,
  };

  if (typeof document === 'undefined') return results;

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    const width = isSoftwareGl ? 420 : 760;
    const height = isSoftwareGl ? 720 : 1320;
    const aspect = width / height;

    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);

    const env = createStudioEnvironmentTexture(renderer);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.96;

    // Neutral broad 3-point commercial packshot studio lighting (zero near-black metal banding)
    const key = new THREE.DirectionalLight('#FFFDF9', 1.42);
    key.position.set(3.2, 6.2, 5.2);
    scene.add(key);

    const fill = new THREE.HemisphereLight('#F7F9FC', '#B6BCC4', 0.72);
    scene.add(fill);

    const rim = new THREE.DirectionalLight('#F4F8FF', 1.15);
    rim.position.set(-4.2, 4.6, -3.4);
    scene.add(rim);

    const softFront = new THREE.DirectionalLight('#FFFFFF', 0.42);
    softFront.position.set(-1.6, 1.8, 6.0);
    scene.add(softFront);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const canRig = createSodaCan('rhubarb', maxAniso, isSoftwareGl);

    // Ensure canonical sealed lid & clean dry studio pose (zero water clipping on condensation)
    canRig.setLidOpened(false);
    canRig.group.position.set(0, 0, 0);
    canRig.group.rotation.set(0.03, -0.06, 0);
    canRig.update(0, true, -2.5);
    scene.add(canRig.group);

    frameStudioCan(camera, canRig.group, aspect, 1.18);

    for (const flavour of flavours) {
      if (!(await waitForQuiet())) break;
      canRig.setFlavour(flavour, maxAniso);
      renderer.render(scene, camera);
      const blob = await new Promise<Blob | null>((resolve) => renderer!.domElement.toBlob(resolve, 'image/webp', 0.94));
      if (blob) {
        const url = await new Promise<string | null>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
        if (url) { results[flavour] = url; publish(flavour, url); }
      }
    }

    canRig.dispose();
    env.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  } catch {
    if (renderer) {
      try {
        renderer.dispose();
      } catch {
        // ignore cleanup error
      }
    }
  }

  return results;
}
