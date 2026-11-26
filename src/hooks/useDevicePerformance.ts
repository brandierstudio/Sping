import { useEffect, useState } from 'react';
import type { QualityTier } from '../types';

export interface DevicePerformanceProfile {
  webglSupported: boolean;
  isSoftwareGl: boolean;
  isMobile: boolean;
  tier: QualityTier;
  maxDpr: number;
  splashBudget: number;
  bubbleCount: number;
}

let cachedProfile: DevicePerformanceProfile | null = null;

export function detectDevicePerformance(): DevicePerformanceProfile {
  if (cachedProfile) return cachedProfile;

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      webglSupported: true,
      isSoftwareGl: false,
      isMobile: false,
      tier: 'HIGH',
      maxDpr: 1.8,
      splashBudget: 220,
      bubbleCount: 130,
    };
  }

  let webglSupported = false;
  let isSoftwareGl = false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      webglSupported = true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    webglSupported = false;
  }

  const isMobile =
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;

  let tier: QualityTier = 'HIGH';
  if (!webglSupported) {
    tier = 'FALLBACK';
  } else if (isSoftwareGl || (isMobile && cores <= 4)) {
    tier = 'LOW';
  } else if (isMobile || cores <= 4) {
    tier = 'MEDIUM';
  }

  const deviceDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const maxDprCap = isSoftwareGl
    ? 1
    : tier === 'HIGH'
      ? 1.8
      : tier === 'MEDIUM'
        ? 1.4
        : 1.15;

  cachedProfile = {
    webglSupported,
    isSoftwareGl,
    isMobile,
    tier,
    maxDpr: Math.min(deviceDpr, maxDprCap),
    splashBudget: tier === 'HIGH' ? 220 : tier === 'MEDIUM' ? 110 : 50,
    bubbleCount: tier === 'HIGH' ? 130 : tier === 'MEDIUM' ? 75 : 40,
  };

  return cachedProfile;
}

export function useDevicePerformance(): DevicePerformanceProfile {
  const [profile, setProfile] = useState<DevicePerformanceProfile>(() =>
    detectDevicePerformance(),
  );

  useEffect(() => {
    setProfile(detectDevicePerformance());
  }, []);

  return profile;
}
