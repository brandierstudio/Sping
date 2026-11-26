import * as THREE from 'three';

function disposeMaterial(material: THREE.Material) {
  const mat = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(mat)) {
    const val = mat[key];
    if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
      (val as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

export function disposeScene(scene: THREE.Scene, renderer?: THREE.WebGLRenderer) {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach(disposeMaterial);
      } else {
        disposeMaterial(mesh.material);
      }
    }
  });

  if (scene.environment) {
    scene.environment.dispose();
    scene.environment = null;
  }

  scene.clear();

  if (renderer) {
    renderer.renderLists.dispose();
    renderer.dispose();
  }
}
