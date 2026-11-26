import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { PRODUCT_MAP } from '../../data/products';
import type { FlavourId } from '../../types';

export interface LiquidCurtainController {
  progress: number; // 0 = uncovered, 1 = full viewport cover
  flavour: FlavourId;
  active: boolean;
  sceneFrame?: HTMLCanvasElement;
  sceneVersion?: number;
}

interface LiquidTransitionProps {
  controllerRef: React.MutableRefObject<LiquidCurtainController>;
}

const VERT_SRC = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * V4 Section 5 Optical Fluid Transition Shader:
 * - Continuous 2D domain-warped irregular flowing liquid boundary (zero vertical stripes/columns).
 * - Beer-Lambert depth absorption exp(-absorption * thickness) over luminous scatter color.
 * - Organic flowing underwater caustics (continuous noise, never straight bands).
 * - Restrained surface meniscus specular highlight and sparse pinpoint submerged micro-bubbles/specks.
 * - Full coverage at uProgress = 1.0 so flavour swap never leaks or flashes.
 */
const FRAG_SRC = /* glsl */ `
  precision highp float;

  uniform float uProgress;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec3 uLiquidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uHighlightColor;
  uniform vec3 uSpeckColor;
  uniform sampler2D uScene;
  uniform float uSceneAvailable;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.53);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.04 + vec2(1.7, 2.3);
      a *= 0.5;
    }
    return v;
  }

  // Smooth organic optical liquid sheet sweep (cinematic low-amplitude meniscus, no cartoonish wave scallops)
  float liquidFront(vec2 uv, float progress, float time) {
    float n1 = fbm(vec2(uv.x * 2.1 - time * 0.24, time * 0.28));
    float n2 = fbm(vec2(uv.x * 4.6 + n1 * 0.65 + time * 0.36, time * 0.38));
    float midMotion = sin(clamp(progress, 0.0, 1.0) * 3.14159265);
    float subtleTilt = (uv.x - 0.5) * 0.11 * midMotion;
    float swell = midMotion * 0.145 + 0.012;
    float broadSurge = sin(uv.x * 4.2 - time * 1.5) * midMotion * 0.037;
    return mix(-0.20, 1.22, progress) + subtleTilt + broadSurge + (n1 - 0.5) * swell * 1.25 + (n2 - 0.5) * 0.036;
  }

  // Fine high-speed backlit micro-effervescence (pinpoint glints only, never circle outlines)
  float microEffervescence(vec2 uv, float aspect, float time) {
    vec2 p = vec2(uv.x * aspect, uv.y);
    float acc = 0.0;
    for (int layer = 0; layer < 2; layer++) {
      float scale = layer == 0 ? 22.0 : 40.0;
      float speed = layer == 0 ? 0.44 : 0.3;
      vec2 gp = p * scale;
      gp.y -= time * speed * scale * 0.24;
      gp.x += sin(gp.y * 0.42 + float(layer) * 2.3 + time * 1.2) * 0.18;
      vec2 cell = floor(gp);
      vec2 f = fract(gp) - 0.5;
      float rnd = hash21(cell + float(layer) * 47.1);
      if (rnd > 0.85) {
        vec2 offset = (vec2(hash21(cell + 13.7), hash21(cell + 29.3)) - 0.5) * 0.58;
        vec2 d = f - offset;
        float radius = mix(0.032, 0.085, fract(rnd * 19.7));
        float glint = exp(-pow(length(d - vec2(-radius * 0.32, radius * 0.32)) / (radius * 0.52), 2.0));
        float core = (1.0 - smoothstep(radius * 0.2, radius, length(d))) * 0.18;
        acc += (glint * 0.72 + core) * (layer == 0 ? 0.58 : 0.38);
      }
    }
    return clamp(acc, 0.0, 1.0);
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    float front = liquidFront(vUv, uProgress, uTime);
    float boundary = front - vUv.y;

    // Soft feathered optical front edge (avoids hard graphic vector cutout look)
    float mask = smoothstep(-0.022, 0.024, boundary);
    if (mask <= 0.001) {
      discard;
    }

    // Continuous Beer-Lambert optical absorption from thin translucent crest to deep body
    float depth = clamp(boundary * 1.45, 0.0, 1.75);
    vec3 absorption = max(vec3(1.0) - uLiquidColor, vec3(0.1)) * 1.52;
    vec3 transmittance = exp(-absorption * depth);

    // Multi-layered domain-warped optical caustics (resembles backlit liquid studio photography)
    vec2 cUv = vec2(vUv.x * aspect, vUv.y) * 2.75;
    float flow1 = fbm(cUv + vec2(uTime * 0.2, -uTime * 0.42));
    float flow2 = fbm(cUv * 1.75 + vec2(-flow1 * 0.92, flow1 * 0.84) - vec2(uTime * 0.14, uTime * 0.32));
    float caustic = pow(clamp(1.0 - abs(flow2 * 2.0 - 1.0), 0.0, 1.0), 4.0) * (1.0 - clamp(depth * 0.62, 0.0, 0.88)) * 0.28;

    // Studio vignette & center backlight bloom inside the sweeping liquid volume
    float centerGlow = exp(-pow(length((vUv - vec2(0.5, 0.46)) * vec2(1.25, 1.0)) * 1.35, 2.0)) * 0.26;
    vec3 shallowCol = mix(uHighlightColor, uLiquidColor, 0.48);
    vec3 bodyCol = mix(uDeepColor, shallowCol, transmittance);
    bodyCol = mix(bodyCol, uLiquidColor, 0.32);
    bodyCol += uHighlightColor * (caustic + centerGlow * (0.45 + 0.55 * transmittance.r));

    // Refract the real captured scene near the moving meniscus, with a stable
    // bounded optical displacement. The deep cover remains opaque during commit.
    vec2 flowOffset = vec2(flow1 - 0.5, flow2 - 0.5) * 0.058;
    vec2 sceneUv = clamp(vUv + flowOffset * exp(-depth * 3.0), vec2(0.004), vec2(0.996));
    vec4 refracted = texture2D(uScene, sceneUv);
    float sceneWeight = uSceneAvailable * refracted.a * exp(-depth * 5.0) * 0.52 * (1.0 - smoothstep(0.72, 0.97, uProgress));
    bodyCol = mix(bodyCol, refracted.rgb * transmittance + uLiquidColor * (1.0 - transmittance), sceneWeight);

    // Optical backlit specular meniscus sheen right along the leading liquid crest
    float slope = (liquidFront(vUv + vec2(0.008, 0.0), uProgress, uTime) - front) * 14.0;
    float rimGlint = exp(-pow((boundary - 0.012) * 52.0, 2.0)) * (0.48 + 0.52 * clamp(1.0 - abs(slope), 0.0, 1.0));
    float subBand = exp(-pow((boundary - 0.048) * 18.0, 2.0));
    bodyCol = mix(bodyCol, mix(uHighlightColor, vec3(1.0), 0.7), rimGlint * 0.38);
    bodyCol += uHighlightColor * subBand * 0.16;

    // Subtle effervescent champagne glints suspended below the surface
    float eff = microEffervescence(vUv, aspect, uTime) * smoothstep(0.02, 0.14, boundary);
    bodyCol += mix(uHighlightColor, vec3(1.0), 0.76) * eff * 0.42;

    // Deep subtle studio edge darkening for photographic depth
    float edgeDark = smoothstep(0.25, 0.95, length(vUv - 0.5));
    bodyCol = mix(bodyCol, uDeepColor * 0.72, edgeDark * 0.28);

    // Smooth optical translucency near leading crest, solid full cover at peak so swap is invisible
    float edgeOpacity = mix(0.76, 1.0, smoothstep(0.0, 0.26, boundary));
    float coverBoost = smoothstep(0.68, 0.95, uProgress);
    float finalAlpha = mask * mix(edgeOpacity, 1.0, coverBoost);

    gl_FragColor = vec4(bodyCol, clamp(finalAlpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

/**
 * Full-viewport GLSL optical liquid transition replacing the legacy striped 2D curtain.
 * Renders only while a transition is active (zero idle GPU cost).
 */
export const LiquidTransition: React.FC<LiquidTransitionProps> = ({ controllerRef }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let fallbackCanvas: HTMLCanvasElement | null = null;
    let fallbackCtx: CanvasRenderingContext2D | null = null;
    let material: THREE.ShaderMaterial | null = null;
    let geometry: THREE.PlaneGeometry | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.OrthographicCamera | null = null;
    const emptyScene = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    emptyScene.needsUpdate = true;
    let sceneTexture: THREE.CanvasTexture | null = null;
    let lastSceneVersion = -1;

    const uLiquidColor = new THREE.Color('#BC416E');
    const uDeepColor = new THREE.Color('#7A1F43');
    const uHighlightColor = new THREE.Color('#F09BB8');
    const uSpeckColor = new THREE.Color('#42152A');

    let initialized = false;
    const initialize = () => {
      if (initialized) return;
      initialized = true;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'high-performance',
        depth: false,
        stencil: false,
      });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const dom = renderer.domElement;
      dom.style.width = '100%';
      dom.style.height = '100%';
      dom.style.display = 'block';
      container.appendChild(dom);

      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      geometry = new THREE.PlaneGeometry(2, 2);
      material = new THREE.ShaderMaterial({
        vertexShader: VERT_SRC,
        fragmentShader: FRAG_SRC,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uProgress: { value: 0 },
          uTime: { value: 0 },
          uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
          uLiquidColor: { value: uLiquidColor },
          uDeepColor: { value: uDeepColor },
          uHighlightColor: { value: uHighlightColor },
          uSpeckColor: { value: uSpeckColor },
          uScene: { value: emptyScene },
          uSceneAvailable: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);
    } catch {
      // Clean 2D fallback without stripes or cartoon rings if WebGL is unavailable
      fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.style.width = '100%';
      fallbackCanvas.style.height = '100%';
      fallbackCanvas.style.display = 'block';
      container.appendChild(fallbackCanvas);
      fallbackCtx = fallbackCanvas.getContext('2d');
    }
    };

    const resize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25, Math.sqrt(1500000 / Math.max(1, w*h)));
      if (renderer && material) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        material.uniforms.uResolution.value.set(w, h);
      } else if (fallbackCanvas && fallbackCtx) {
        fallbackCanvas.width = Math.floor(w * dpr);
        fallbackCanvas.height = Math.floor(h * dpr);
        fallbackCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    window.addEventListener('resize', resize);

    let rafId = 0;
    let idleTimer = 0;
    let wasVisible = false;

    const draw = (now: number) => {
      const state = controllerRef.current;
      const isVisible = state.active && state.progress > 0.002;

      if (!isVisible) {
        if (wasVisible) {
          wasVisible = false;
          if (renderer) {
            renderer.clear();
          } else if (fallbackCtx && fallbackCanvas) {
            fallbackCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
          }
          container.style.visibility = 'hidden';
        }
        idleTimer = window.setTimeout(() => { rafId = requestAnimationFrame(draw); }, 55);
        return;
      }

      if (!initialized) { initialize(); resize(); }
      if (!wasVisible) {
        wasVisible = true;
        container.style.visibility = 'visible';
      }

      const product = PRODUCT_MAP[state.flavour];

      if (renderer && scene && camera && material) {
        uLiquidColor.set(product.liquid);
        uDeepColor.set(product.liquidDeep);
        uHighlightColor.set(product.liquidHighlight);
        uSpeckColor.set(product.ink);
        if (state.sceneFrame && state.sceneVersion !== lastSceneVersion) {
          if (!sceneTexture || sceneTexture.image !== state.sceneFrame) {
            sceneTexture?.dispose();
            sceneTexture = new THREE.CanvasTexture(state.sceneFrame);
            sceneTexture.colorSpace = THREE.SRGBColorSpace;
            sceneTexture.minFilter = THREE.LinearFilter;
            sceneTexture.generateMipmaps = false;
          }
          sceneTexture.needsUpdate = true;
          material.uniforms.uScene.value = sceneTexture;
          lastSceneVersion = state.sceneVersion ?? -1;
        }
        material.uniforms.uSceneAvailable.value = state.sceneFrame && sceneTexture ? 1 : 0;
        material.uniforms.uProgress.value = state.progress;
        material.uniforms.uTime.value = now * 0.001;
        renderer.render(scene, camera);
      } else if (fallbackCtx) {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        fallbackCtx.clearRect(0, 0, w, h);
        const topY = h * (1 - state.progress * 1.15);
        const grad = fallbackCtx.createLinearGradient(0, Math.max(0, topY), 0, h);
        grad.addColorStop(0, product.liquidHighlight);
        grad.addColorStop(0.28, product.liquid);
        grad.addColorStop(1, product.liquidDeep);
        fallbackCtx.fillStyle = grad;
        fallbackCtx.beginPath();
        fallbackCtx.moveTo(0, h + 2);
        fallbackCtx.lineTo(0, topY);
        const amplitude = Math.sin(Math.PI * state.progress) * h * 0.035;
        fallbackCtx.bezierCurveTo(w * .27, topY - amplitude, w * .62, topY + amplitude, w, topY - amplitude * .3);
        fallbackCtx.lineTo(w, h + 2);
        fallbackCtx.closePath();
        fallbackCtx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    container.style.visibility = 'hidden';
    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(idleTimer);
      window.removeEventListener('resize', resize);
      sceneTexture?.dispose();
      emptyScene.dispose();
      if (geometry) geometry.dispose();
      if (material) material.dispose();
      if (renderer) {
        const dom = renderer.domElement;
        renderer.dispose();
        if (dom.parentNode === container) container.removeChild(dom);
      }
      if (fallbackCanvas && fallbackCanvas.parentNode === container) {
        container.removeChild(fallbackCanvas);
      }
    };
  }, [controllerRef]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 h-full w-full"
    />
  );
};
