export const waterVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uAmplitude;
  uniform float uFrequency;
  uniform vec4 uImpacts[6]; // xy = world xz, z = age (sec), w = strength
  uniform vec2 uCanPosition;
  uniform float uCanVelocity;
  uniform mat4 uReflectMatrix;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vElevation;
  varying float vCanDist;
  varying vec4 vReflectClip;
  varying vec4 vScreenClip;

  float impactRipple(vec2 p, vec4 imp) {
    float age = imp.z;
    float strength = imp.w;
    if (age < 0.0 || age > 3.2 || strength <= 0.001) return 0.0;
    float r = length(p - imp.xy);
    float speed = 2.35;
    float front = r - speed * age;
    float envelope = exp(-abs(front) * 1.85) * exp(-age * 1.45) * smoothstep(0.0, 0.14, r);
    return strength * sin(front * 12.5) * envelope * 0.085;
  }

  float computeElevation(vec2 p) {
    float t = uTime;
    // Calm tabletop studio capillary ripples (subtle realistic height, no ocean swells)
    float w1 = sin(p.x * (2.2 * uFrequency) + t * 1.25) * 0.014;
    float w2 = cos(p.y * (1.85 * uFrequency) - t * 0.95) * 0.011;
    float w3 = sin((p.x * 1.35 - p.y * 1.55) * uFrequency + t * 1.7) * 0.007;
    float w4 = cos((p.x * 3.1 + p.y * 2.7) * uFrequency - t * 2.2) * 0.0035;
    float baseWave = (w1 + w2 + w3 + w4) * uAmplitude;

    // Evaluate fixed 6-slot impact ripple pool
    float ripple = 0.0;
    ripple += impactRipple(p, uImpacts[0]);
    ripple += impactRipple(p, uImpacts[1]);
    ripple += impactRipple(p, uImpacts[2]);
    ripple += impactRipple(p, uImpacts[3]);
    ripple += impactRipple(p, uImpacts[4]);
    ripple += impactRipple(p, uImpacts[5]);

    // Interactive wake around the soda can
    float distCan = length(p - uCanPosition);
    float wake = sin(distCan * 16.0 - t * 6.8) * exp(-distCan * 2.4) * clamp(uCanVelocity, 0.0, 1.5) * 0.032;

    // Capillary meniscus slight lift right where water wets the can wall (radius ~0.515)
    float meniscus = exp(-pow(max(distCan - 0.525, 0.0) * 7.8, 2.0)) * 0.022;

    return baseWave + ripple + wake + meniscus;
  }

  void main() {
    vUv = uv;
    vec4 worldBase = modelMatrix * vec4(position, 1.0);
    vec2 p = worldBase.xz;

    float h = computeElevation(p);
    float eps = 0.045;
    float hx = computeElevation(p + vec2(eps, 0.0));
    float hz = computeElevation(p + vec2(0.0, eps));

    vec3 displaced = position;
    // PlaneGeometry is rotated -PI/2 on X, so local +Z maps to world +Y
    displaced.z += h;

    vec3 worldNormal = normalize(vec3(h - hx, eps, h - hz));
    vNormal = worldNormal;
    vElevation = h;
    vCanDist = length(p - uCanPosition);

    vec4 finalWorld = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = finalWorld.xyz;

    vReflectClip = uReflectMatrix * finalWorld;
    vec4 clipPos = projectionMatrix * viewMatrix * finalWorld;
    vScreenClip = clipPos;
    gl_Position = clipPos;
  }
`;

export const waterFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uLiquidColor;
  uniform vec3 uLiquidDeepColor;
  uniform vec3 uHighlightColor;
  uniform vec3 uBgColor;
  uniform vec2 uCanPosition;
  uniform vec4 uImpacts[6];
  uniform float uOpacity;
  uniform sampler2D uReflectionMap;
  uniform sampler2D uRefractionMap;
  uniform float uHasReflection;
  uniform float uHasRefraction;
  uniform float uFrontZ;
  uniform float uNightMood;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vElevation;
  varying float vCanDist;
  varying vec4 vReflectClip;
  varying vec4 vScreenClip;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fresnelSchlick(float cosTheta) {
    float f0 = 0.0204; // air-to-water normal incidence reflectance
    return f0 + (1.0 - f0) * pow(1.0 - clamp(cosTheta, 0.0, 1.0), 5.0);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Fine capillary surface shimmer
    float n1 = noise(vWorldPos.xz * 4.2 + vec2(uTime * 0.34, -uTime * 0.26));
    float n2 = noise(vWorldPos.xz * 8.4 - vec2(uTime * 0.42, uTime * 0.31));
    N = normalize(N + vec3((n1 - 0.5) * 0.055, 0.0, (n2 - 0.5) * 0.055));

    float NdotV = max(dot(N, V), 0.0);
    float F = fresnelSchlick(NdotV);

    // Photographic studio softbox specular reflections (crisp key glint + grazing rim sheen)
    vec3 keyDir = normalize(vec3(3.4, 6.4, 4.9));
    vec3 rimDir = normalize(vec3(-4.4, 4.6, -3.4));
    vec3 H1 = normalize(keyDir + V);
    vec3 H2 = normalize(rimDir + V);
    float specSharp = pow(max(dot(N, H1), 0.0), 320.0) * 1.85;
    float specSoft = pow(max(dot(N, H1), 0.0), 34.0) * 0.14;
    float specRim = pow(max(dot(N, H2), 0.0), 110.0) * 0.68;

    // Beer-Lambert optical absorption based on viewing angle & optical path length
    float pathLen = mix(0.42, 2.35, 1.0 - NdotV);
    vec3 absorptionCoeff = max(vec3(1.0) - uLiquidColor, vec3(0.08)) * 1.48;
    vec3 transmittance = exp(-absorptionCoeff * pathLen);

    // Environment reflection color (crisp studio backdrop + soft highlight tint)
    vec3 envReflect = mix(uHighlightColor * 0.98, uBgColor * 1.08, 0.74);
    vec3 reflectionColor = envReflect;

    if (uHasReflection > 0.5) {
      vec2 reflUv = (vReflectClip.xy / max(vReflectClip.w, 0.0001)) * 0.5 + 0.5;
      reflUv += N.xz * 0.038;
      reflUv = clamp(reflUv, vec2(0.004), vec2(0.996));
      vec4 reflSample = texture2D(uReflectionMap, reflUv);
      // Crisp mirrored 3D can & botanicals over the studio backdrop reflection
      reflectionColor = mix(envReflect, reflSample.rgb, clamp(reflSample.a * 0.96, 0.0, 0.96));
    }

    // Organic caustic light network on shallow surface
    float caustic = pow(
      0.5 + 0.5 * sin(vWorldPos.x * 5.8 + uTime * 1.35 + n1 * 3.2) *
      cos(vWorldPos.z * 5.2 - uTime * 1.05 + n2 * 2.9),
      4.0
    ) * 0.16;

    // Subtle wetting meniscus collar right where the soda can meets the liquid + expanding ripple foam
    float meniscusFoam = exp(-pow((vCanDist - 0.53) * 16.0, 2.0)) * 0.42;
    float impactFoam = 0.0;
    for (int i = 0; i < 6; i++) {
      float age = uImpacts[i].z;
      float str = uImpacts[i].w;
      if (age >= 0.0 && age < 1.65 && str > 0.15) {
        float d = length(vWorldPos.xz - uImpacts[i].xy);
        impactFoam += exp(-pow((d - (0.54 + age * 2.28)) * 6.0, 2.0)) * exp(-age * 2.2) * str * 0.44;
      }
    }
    float foam = clamp(meniscusFoam + impactFoam, 0.0, 0.82);

    // Seamless front transition without any horizontal bright stripe
    float frontRim = 0.0;

    // Soft studio horizon fade at rear/side edges so liquid merges cleanly into studio cyclorama
    float backFade = smoothstep(-2.2, -5.4, vWorldPos.z);
    float sideFade = smoothstep(5.4, 8.8, abs(vWorldPos.x));
    float horizonFade = clamp(max(backFade, sideFade), 0.0, 1.0);

    vec3 specTint = mix(vec3(1.0, 0.99, 0.98), vec3(1.0, 0.89, 0.74), uNightMood * 0.7);
    vec3 foamTint = mix(mix(uHighlightColor, vec3(1.0), 0.68), mix(uHighlightColor, vec3(1.0, 0.9, 0.8), 0.5), uNightMood);

    vec3 finalColor;
    float finalAlpha;

    if (uHasRefraction > 0.5) {
      vec2 screenUv = (vScreenClip.xy / max(vScreenClip.w, 0.0001)) * 0.5 + 0.5;
      screenUv += N.xz * 0.032;
      screenUv = clamp(screenUv, vec2(0.004), vec2(0.996));
      vec4 refrSample = texture2D(uRefractionMap, screenUv);

      // Composite submerged scene behind water through Beer-Lambert absorption (solid submerged can)
      vec3 bgUnder = mix(uBgColor * mix(0.92, 0.72, uNightMood), uLiquidColor, 0.44);
      vec3 underScene = mix(bgUnder, refrSample.rgb, clamp(refrSample.a, 0.0, 1.0));
      vec3 transmitted = underScene * mix(vec3(1.0), transmittance, 0.68) + uLiquidColor * (1.0 - transmittance) * 0.30;

      float reflectWeight = clamp(F * 1.65 + mix(0.12, 0.20, uNightMood), 0.0, 0.85);
      finalColor = mix(transmitted, reflectionColor, reflectWeight);
      finalColor += uHighlightColor * (caustic * mix(0.9, 1.15, uNightMood) + frontRim);
      finalColor += specTint * (specSharp + specSoft + specRim);
      finalColor = mix(finalColor, foamTint, foam * 0.52);
      finalColor = mix(finalColor, uBgColor, horizonFade * 0.96);
      finalAlpha = mix(0.94, 0.0, horizonFade);
    } else {
      vec3 scatterColor = mix(uLiquidColor, uLiquidDeepColor, smoothstep(-0.02, 0.03, -vElevation) * 0.36);
      float reflectWeight = clamp(F * 1.55 + mix(0.16, 0.24, uNightMood), 0.0, 0.82);
      finalColor = mix(scatterColor, reflectionColor, reflectWeight);
      finalColor += uHighlightColor * (caustic * mix(0.9, 1.15, uNightMood) + frontRim);
      finalColor += specTint * (specSharp + specSoft + specRim);
      finalColor = mix(finalColor, foamTint, foam * 0.56);
      finalColor = mix(finalColor, uBgColor, horizonFade * 0.94);

      float baseAlpha = mix(uOpacity * 0.36, uOpacity * 0.58, clamp(F * 1.35, 0.0, 1.0));
      finalAlpha = mix(baseAlpha, 0.0, horizonFade);
      finalAlpha = clamp(finalAlpha + foam * 0.18 + specSharp * 0.32, 0.0, 0.88);
    }

    gl_FragColor = vec4(finalColor, finalAlpha);
  }
`;

export const volumeVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uAmplitude;
  uniform float uFrequency;
  uniform vec4 uImpacts[6];
  uniform vec2 uCanPosition;
  uniform float uCanVelocity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vScreenClip;

  float impactRipple(vec2 p, vec4 imp) {
    float age = imp.z;
    float strength = imp.w;
    if (age < 0.0 || age > 3.2 || strength <= 0.001) return 0.0;
    float r = length(p - imp.xy);
    float front = r - 2.35 * age;
    float envelope = exp(-abs(front) * 1.85) * exp(-age * 1.45) * smoothstep(0.0, 0.14, r);
    return strength * sin(front * 12.5) * envelope * 0.085;
  }

  float computeSurfaceHeight(vec2 p) {
    float t = uTime;
    float w1 = sin(p.x * (2.2 * uFrequency) + t * 1.25) * 0.014;
    float w2 = cos(p.y * (1.85 * uFrequency) - t * 0.95) * 0.011;
    float w3 = sin((p.x * 1.35 - p.y * 1.55) * uFrequency + t * 1.7) * 0.007;
    float w4 = cos((p.x * 3.1 + p.y * 2.7) * uFrequency - t * 2.2) * 0.0035;
    float baseWave = (w1 + w2 + w3 + w4) * uAmplitude;

    float ripple = 0.0;
    ripple += impactRipple(p, uImpacts[0]);
    ripple += impactRipple(p, uImpacts[1]);
    ripple += impactRipple(p, uImpacts[2]);
    ripple += impactRipple(p, uImpacts[3]);
    ripple += impactRipple(p, uImpacts[4]);
    ripple += impactRipple(p, uImpacts[5]);

    float distCan = length(p - uCanPosition);
    float wake = sin(distCan * 16.0 - t * 6.8) * exp(-distCan * 2.4) * clamp(uCanVelocity, 0.0, 1.5) * 0.032;
    return baseWave + ripple + wake;
  }

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    // Top edge vertices (vUv.y == 1.0) lock seamlessly to the exact animated water surface height
    float topMask = smoothstep(0.92, 1.0, uv.y);
    wp.y += computeSurfaceHeight(wp.xz) * topMask;

    vWorldPos = wp.xyz;
    vec4 clip = projectionMatrix * viewMatrix * wp;
    vScreenClip = clip;
    gl_Position = clip;
  }
`;

export const volumeFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uLiquidColor;
  uniform vec3 uLiquidDeepColor;
  uniform vec3 uHighlightColor;
  uniform float uOpacity;
  uniform sampler2D uRefractionMap;
  uniform float uHasRefraction;
  uniform float uNightMood;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vScreenClip;

  void main() {
    // depth = 0 at top cutaway meniscus, 1 at bottom of viewport
    float depth = 1.0 - vUv.y;

    // Gentle underwater caustic light shafts descending from surface waves
    float ray1 = pow(0.5 + 0.5 * sin(vWorldPos.x * 2.8 + vUv.y * 2.5 + uTime * 0.95), 4.0);
    float ray2 = pow(0.5 + 0.5 * cos(vWorldPos.x * 4.5 - vUv.y * 2.1 - uTime * 0.72), 5.0);
    float rays = (ray1 * 0.58 + ray2 * 0.42) * (1.0 - depth * 0.85) * mix(0.2, 0.28, uNightMood);

    // Soft feathered optical waterline edge so there is zero hard horizontal cutaway bar
    float topSoftFeather = smoothstep(1.0, 0.945, vUv.y);
    float meniscusSub = smoothstep(0.93, 0.985, vUv.y) * (1.0 - smoothstep(0.985, 1.0, vUv.y)) * 0.035;

    // Beer-Lambert color attenuation with depth
    vec3 absorptionCoeff = max(vec3(1.0) - uLiquidColor, vec3(0.08)) * 1.32;
    vec3 T = exp(-absorptionCoeff * (0.22 + depth * 1.15));
    vec3 volumeTint = mix(uLiquidColor, uLiquidDeepColor, smoothstep(0.0, 0.88, depth));

    if (uHasRefraction > 0.5) {
      // 5-tap refractive underwater sampling keeping submerged lower can solid & legible
      vec2 screenUv = (vScreenClip.xy / max(vScreenClip.w, 0.0001)) * 0.5 + 0.5;
      float waveOffsetX = sin(vWorldPos.y * 8.5 + vWorldPos.x * 2.4 + uTime * 2.05) * 0.0044 * (0.35 + depth);
      float waveOffsetY = cos(vWorldPos.x * 6.2 - uTime * 1.65) * 0.0024;
      vec2 baseUv = clamp(screenUv + vec2(waveOffsetX, waveOffsetY), vec2(0.006), vec2(0.994));

      float blurR = 0.0014 + depth * 0.0034;
      vec4 c0 = texture2D(uRefractionMap, baseUv);
      vec4 c1 = texture2D(uRefractionMap, clamp(baseUv + vec2(blurR, 0.0), vec2(0.004), vec2(0.996)));
      vec4 c2 = texture2D(uRefractionMap, clamp(baseUv - vec2(blurR, 0.0), vec2(0.004), vec2(0.996)));
      vec4 c3 = texture2D(uRefractionMap, clamp(baseUv + vec2(0.0, blurR), vec2(0.004), vec2(0.996)));
      vec4 c4 = texture2D(uRefractionMap, clamp(baseUv - vec2(0.0, blurR), vec2(0.004), vec2(0.996)));
      vec4 under = c0 * 0.48 + (c1 + c2 + c3 + c4) * 0.13;

      vec3 bgTint = mix(volumeTint * mix(1.04, 0.84, uNightMood), uLiquidDeepColor, depth * 0.62);
      vec3 refracted = mix(bgTint, under.rgb * mix(vec3(1.0), T, 0.52) + volumeTint * (1.0 - T) * 0.30, clamp(under.a, 0.0, 1.0));
      vec3 col = mix(refracted, volumeTint, smoothstep(0.12, 0.96, depth) * 0.30);
      col += uHighlightColor * (rays + meniscusSub);

      float edgeAlpha = mix(0.28, 0.92, topSoftFeather);
      gl_FragColor = vec4(col, clamp(edgeAlpha + depth * 0.06, 0.0, 0.95));
    } else {
      // Crystal-clear transparent alpha cross-section (software WebGL / LOW tier)
      vec3 col = volumeTint;
      col += uHighlightColor * (rays + meniscusSub);

      float alpha = mix(uOpacity * 0.32, uOpacity * 0.74, smoothstep(0.0, 0.9, depth)) * mix(0.35, 1.0, topSoftFeather);
      alpha = clamp(alpha + rays * 0.08, 0.0, 0.82);
      gl_FragColor = vec4(col, alpha);
    }
  }
`;

export const splashCrownVertexShader = /* glsl */ `
  uniform float uProgress; // 0 -> 1 over splash lifetime
  uniform vec2 uBiasDir;   // normalized xz direction of can plunge asymmetry
  uniform float uIntensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vFingerMask;

  float hash(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  void main() {
    vUv = uv;
    float angle = uv.x * 6.2831853;
    float h = uv.y; // 0 = base on water surface, 1 = upper curling lip

    // Multi-frequency organic irregular crown fingers around circumference
    float fingerWave =
      0.55 +
      0.24 * sin(angle * 7.0 + 0.6) +
      0.18 * cos(angle * 11.0 - 1.3) +
      0.14 * sin(angle * 17.0 + 2.1) +
      0.09 * cos(angle * 23.0 + 0.4);

    // Directional asymmetry along tilted plunge direction
    vec2 radialDir = vec2(cos(angle), sin(angle));
    float asym = 1.0 + 0.52 * dot(radialDir, uBiasDir);

    // Rise rapidly, peak at progress ~0.36, curl outward & fall back under gravity
    float rise = sin(clamp(uProgress * 1.45, 0.0, 1.0) * 3.14159);
    float expand = smoothstep(0.0, 1.0, uProgress);

    float baseRadius = 0.52 + expand * 0.34;
    float flareRadius = baseRadius + h * (0.32 + expand * 0.68) * asym * (0.75 + 0.35 * fingerWave);
    // Outward lip curl near the top edge of the liquid fan
    float curl = pow(h, 2.2) * expand * 0.38;

    float height = h * rise * (0.92 * uIntensity) * fingerWave * asym - curl * 0.42;

    vec3 pos = vec3(
      radialDir.x * (flareRadius + curl),
      max(-0.04, height),
      radialDir.y * (flareRadius + curl)
    );

    // Approximate outward-upward liquid sheet normal
    vNormal = normalize(vec3(radialDir.x, 0.55 - h * 0.45, radialDir.y));
    vFingerMask = fingerWave;

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const splashCrownFragmentShader = /* glsl */ `
  uniform float uProgress;
  uniform vec3 uLiquidColor;
  uniform vec3 uHighlightColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vFingerMask;

  void main() {
    float angle = vUv.x * 6.2831853;
    float h = vUv.y;

    // Break upper sheet into organic liquid tendrils/fingers as splash expands
    float breakup =
      0.5 +
      0.32 * sin(angle * 13.0 + h * 3.5) +
      0.24 * cos(angle * 19.0 - h * 4.2);
    float tearThreshold = smoothstep(0.32, 0.95, h) * (0.35 + uProgress * 0.85);
    if (breakup * vFingerMask < tearThreshold) discard;

    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.9);

    vec3 lightDir = normalize(vec3(3.2, 6.4, 4.6));
    vec3 H = normalize(lightDir + V);
    float spec = pow(max(abs(dot(N, H)), 0.0), 120.0) * 1.65;

    // Crisp backlit glass-clear liquid fan with bright specular ridges & fine translucent tips
    vec3 col = mix(uLiquidColor * 1.02, uHighlightColor, clamp(fresnel * 0.72 + h * 0.36, 0.0, 1.0));
    col += vec3(1.0) * (spec + smoothstep(0.72, 1.0, h) * 0.42);

    float fadeIn = smoothstep(0.0, 0.07, uProgress);
    float fadeOut = 1.0 - smoothstep(0.52, 1.0, uProgress);
    float baseSoft = smoothstep(0.0, 0.16, h);
    float alpha = clamp((0.28 + fresnel * 0.5 + spec * 0.34) * fadeIn * fadeOut * baseSoft, 0.0, 0.84);

    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const bubblesVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uWaterLevel;
  uniform float uBurstBoost;

  attribute float aScale;
  attribute float aSpeed;
  attribute float aPhase;

  varying float vAlpha;
  varying float vDepth;

  void main() {
    vec3 pos = position;
    float span = 2.65;
    float speed = aSpeed * (1.0 + uBurstBoost * 0.55);
    float cycle = fract((pos.y + 3.1 + uTime * speed) / span);

    // Strictly confined BELOW uWaterLevel — never leaks into upper dry background!
    pos.y = (uWaterLevel - span) + cycle * (span - 0.04);
    pos.x += sin(uTime * 1.5 + aPhase) * 0.055;
    pos.z += cos(uTime * 1.2 + aPhase * 1.3) * 0.045;

    // Pop cleanly right before crossing the water meniscus
    vAlpha = smoothstep(0.0, 0.12, cycle) * (1.0 - smoothstep(0.88, 1.0, cycle));
    vDepth = 1.0 - cycle;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    // Delicate pinpoint realistic champagne micro-bubble sizes (never cartoon circle rings)
    gl_PointSize = clamp(aScale * uPixelRatio * (52.0 / max(-mvPosition.z, 1.2)), 1.5, 8.6);
  }
`;

export const bubblesFragmentShader = /* glsl */ `
  uniform vec3 uTintColor;
  uniform vec3 uDeepColor;
  uniform float uOpacity;

  varying float vAlpha;
  varying float vDepth;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;

    // Fine refractive champagne gas micro-bubble: ultra-thin rim + crisp pinpoint specular glint
    float outerRim = smoothstep(0.36, 0.48, r) * (1.0 - smoothstep(0.48, 0.5, r));
    float spec = exp(-pow(length(uv - vec2(-0.16, -0.16)) * 8.5, 2.0));
    float bodySoft = (1.0 - smoothstep(0.0, 0.46, r)) * 0.22;
    float lowerShade = smoothstep(-0.08, 0.42, uv.y) * (1.0 - smoothstep(0.38, 0.5, r)) * 0.32;

    vec3 col = mix(uDeepColor * 0.82, uTintColor, 0.48 + 0.52 * (1.0 - lowerShade));
    col = mix(col, vec3(1.0), clamp(outerRim * 0.58 + spec * 1.4, 0.0, 1.0));

    float alpha = (outerRim * 0.44 + spec * 0.96 + bodySoft + lowerShade * 0.2) * vAlpha * uOpacity * (1.0 - vDepth * 0.32);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.84));
  }
`;
