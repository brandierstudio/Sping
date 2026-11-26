import type { CanPhysicsParams } from '../types';

export const CAN_PHYSICS_DEFAULTS: CanPhysicsParams = {
  rotationSensitivity: 0.006,
  springStiffness: 110,
  damping: 18,
  maximumTilt: 0.5,
  idleFloatAmplitude: 0.035,
  idleFloatSpeed: 0.8,
};

export const TRANSITION_TIMING = {
  submergeDuration: 0.22,
  liquidRiseDuration: 0.45,
  themeHoldDuration: 0.28,
  revealDuration: 0.48,
  impactDuration: 0.34,
  settleDuration: 0.52,
} as const;

export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}
