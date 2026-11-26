import { CAN_PHYSICS_DEFAULTS } from '../../lib/animation';
import type { CanPhysicsParams } from '../../types';

export type EntryDropPhase = 'none' | 'poised' | 'falling' | 'settling';

export interface CanPhysicsState {
  rotX: number;
  rotY: number;
  rotZ: number;
  velRotX: number;
  velRotY: number;
  velRotZ: number;

  posX: number;
  posY: number;
  posZ: number;
  velPosX: number;
  velPosY: number;

  targetRotX: number;
  targetRotY: number;
  targetPosX: number;
  targetPosY: number;

  isDragging: boolean;
  lastPointerX: number;
  lastPointerY: number;
  dragSpeed: number;

  // Flavour transition override offset driven by GSAP timeline
  transitionY: number;
  transitionRotZ: number;
  transitionRotX: number;
  transitionRotY: number;
  transitionActive: boolean;

  // V5 physical gravity-driven hero entry drop (single physics owner, zero GSAP overlap)
  entryPhase: EntryDropPhase;
  entryImpactArmed: boolean;
  entryPrevBottomDist: number;
  entrySettleElapsed: number;
  entryElapsed: number;
}

export const REST_CAN_Y = 0.08;
/**
 * Hero entry poise height: positions the 2.52-unit tall can cleanly ABOVE the water surface
 * (waterLevel = -0.42 -> bottom rim at ~+1.16, visibly suspended at upper hero stage before drop).
 */
export const ENTRY_ABOVE_WATER_Y = 2.20;
/**
 * Gravity in scene units/s²: a 330ml can (0.146m tall) is 2.52 scene units tall (~17.26 units/m).
 * Physical 9.81 m/s² scaled to ~0.11x slow-motion commercial cinematography yields ~17.5 units/s²,
 * giving a weighty ~0.50–0.56s downward drop into water impact with zero artificial upward pre-drop.
 */
export const ENTRY_GRAVITY_UNITS = 12.8;

export function createCanPhysicsState(): CanPhysicsState {
  return {
    rotX: 0.05,
    rotY: -0.14,
    rotZ: 0,
    velRotX: 0,
    velRotY: 0,
    velRotZ: 0,

    posX: 0,
    posY: REST_CAN_Y,
    posZ: 0,
    velPosX: 0,
    velPosY: 0,

    targetRotX: 0.05,
    targetRotY: -0.14,
    targetPosX: 0,
    targetPosY: REST_CAN_Y,

    isDragging: false,
    lastPointerX: 0,
    lastPointerY: 0,
    dragSpeed: 0,

    transitionY: 0,
    transitionRotZ: 0,
    transitionRotX: 0,
    transitionRotY: 0,
    transitionActive: false,

    entryPhase: 'none',
    entryImpactArmed: false,
    entryPrevBottomDist: 2.0,
    entrySettleElapsed: 0,
    entryElapsed: 0,
  };
}

/**
 * Places the hero can directly ABOVE the water BEFORE revealing the hero frame.
 * Prevents any visible upward leap from submerged idle pose.
 */
export function prepareEntryAboveWater(state: CanPhysicsState): void {
  state.transitionActive = false;
  state.transitionY = 0;
  state.transitionRotX = 0;
  state.transitionRotY = 0;
  state.transitionRotZ = 0;

  state.posX = 0;
  state.posY = ENTRY_ABOVE_WATER_Y;
  state.posZ = 0;
  state.velPosX = 0;
  state.velPosY = 0;

  state.rotX = 0.08;
  state.rotY = -0.26;
  state.rotZ = -0.21;
  state.velRotX = 0;
  state.velRotY = 0;
  state.velRotZ = 0;

  state.entryPhase = 'poised';
  state.entryImpactArmed = false;
  state.entryPrevBottomDist = ENTRY_ABOVE_WATER_Y - 1.26 - -0.42;
  state.entrySettleElapsed = 0;
  state.entryElapsed = 0;
  state.isDragging = false;
  state.dragSpeed = 0;
}

/**
 * Releases the poised hero can into physical downward acceleration toward the water surface.
 */
export function releaseEntryDrop(state: CanPhysicsState, initialBottomDistance: number): void {
  state.entryPhase = 'falling';
  state.entryImpactArmed = true;
  state.entryPrevBottomDist = Math.max(0.05, initialBottomDistance);
  state.entrySettleElapsed = 0;
  // Immediate slight downward velocity so there is zero hang or upward drift
  state.entryElapsed = 0;
  state.velPosY = -0.65;
  state.velRotZ = -0.40;
  state.velRotX = -0.05;
  state.velRotY = 0.24;
}

/**
 * Cancels any active entry drop and restores canonical upright resting pose immediately.
 */
export function restoreCanonicalIdlePose(state: CanPhysicsState): void {
  state.entryPhase = 'none';
  state.entryImpactArmed = false;
  state.entrySettleElapsed = 0;
  state.entryElapsed = 0;
  state.isDragging = false;
  state.dragSpeed = 0;
  state.targetPosX = 0;
  state.targetPosY = REST_CAN_Y;
  state.targetRotX = 0.05;
  state.targetRotY = -0.14;

  state.transitionActive = false;
  state.transitionY = 0;
  state.transitionRotX = 0;
  state.transitionRotY = 0;
  state.transitionRotZ = 0;

  state.posX = 0;
  state.posY = REST_CAN_Y;
  state.posZ = 0;
  state.velPosX = 0;
  state.velPosY = 0;

  state.rotX = 0.05;
  state.rotY = -0.14;
  state.rotZ = 0;
  state.velRotX = 0;
  state.velRotY = 0;
  state.velRotZ = 0;
}

/**
 * Detects exact single downward crossing of the transformed bottom rim through the water plane.
 */
export function detectEntryImpact(
  state: CanPhysicsState,
  bottomY: number,
  waterY: number,
  onImpact: (impactSpeed: number) => void,
): boolean {
  const distance = bottomY - waterY;
  let impacted = false;

  if (
    state.entryImpactArmed &&
    state.entryPrevBottomDist > 0 &&
    distance <= 0 &&
    state.velPosY < 0
  ) {
    state.entryImpactArmed = false;
    impacted = true;
    const impactSpeed = Math.abs(state.velPosY);
    onImpact(impactSpeed);

    // Transition seamlessly from free-fall into water buoyancy damping
    state.entryPhase = 'settling';
    state.entrySettleElapsed = 0;
    // Apply water entry drag impulse while preserving real downward plunge momentum
    state.velPosY = Math.max(-5.2, state.velPosY * 0.56);
    state.velRotZ += 2.25;
    state.velRotX -= 0.26;
  }

  state.entryPrevBottomDist = distance;
  return impacted;
}

function stepCanPhysicsSubstep(
  state: CanPhysicsState,
  time: number,
  dt: number,
  reducedMotion: boolean,
  params: CanPhysicsParams = CAN_PHYSICS_DEFAULTS,
): { waterDisturbance: number; shakeEnergy: number; entrySettledJustNow: boolean } {
  const clampedDt = Math.min(dt, 0.04);
  let entrySettledJustNow = false;

  // 1. Poised cleanly above water waiting for gravity release (zero upward jump)
  if (state.entryPhase === 'poised') {
    state.dragSpeed = 0;
    return { waterDisturbance: 0, shakeEnergy: 0, entrySettledJustNow: false };
  }

  // 2. Physical gravity free-fall downward into liquid
  if (state.entryPhase === 'falling') {
    state.entryElapsed += clampedDt;
    // Recover even when a missed contact sample, GPU pause or invalid pose prevented impact.
    if (state.entryElapsed > 1.45 || !Number.isFinite(state.posY) || state.posY < REST_CAN_Y - 2.0) {
      restoreCanonicalIdlePose(state);
      return { waterDisturbance: 0, shakeEnergy: 0, entrySettledJustNow: true };
    }
    state.velPosY -= ENTRY_GRAVITY_UNITS * clampedDt;
    state.posY += state.velPosY * clampedDt;
    state.rotZ += state.velRotZ * clampedDt;
    state.rotX += state.velRotX * clampedDt;
    state.rotY += state.velRotY * clampedDt;
    state.dragSpeed = 0;
    return { waterDisturbance: 0, shakeEnergy: 0.15, entrySettledJustNow: false };
  }

  // 3. Buoyant settling after water impact OR normal interactive spring-damper floating
  const k = state.entryPhase === 'settling' ? params.springStiffness * 0.68 : params.springStiffness;
  const c = state.entryPhase === 'settling' ? params.damping * 0.64 : params.damping;

  const idleBob = reducedMotion
    ? 0
    : Math.sin(time * params.idleFloatSpeed) * params.idleFloatAmplitude;
  const idleTiltZ = reducedMotion ? 0 : Math.cos(time * params.idleFloatSpeed * 0.72) * 0.022;
  const idleYaw = reducedMotion ? -0.12 : -0.12 + Math.sin(time * 0.42) * 0.11;

  const goalRotX = state.isDragging ? state.targetRotX : 0.05;
  const goalRotY = state.isDragging ? state.targetRotY : idleYaw;
  const goalRotZ = state.isDragging
    ? Math.max(-params.maximumTilt, Math.min(params.maximumTilt, -state.velPosX * 0.16))
    : idleTiltZ;

  const goalPosX = state.isDragging ? state.targetPosX : 0;
  const goalPosY = state.isDragging ? state.targetPosY : REST_CAN_Y + idleBob;

  // Second-order spring buoyancy kinematics
  const accRotX = k * (goalRotX - state.rotX) - c * state.velRotX;
  const accRotY = k * 0.85 * (goalRotY - state.rotY) - c * 0.9 * state.velRotY;
  const accRotZ = k * (goalRotZ - state.rotZ) - c * state.velRotZ;

  const accPosX = k * 0.9 * (goalPosX - state.posX) - c * state.velPosX;
  const accPosY = k * 0.9 * (goalPosY - state.posY) - c * state.velPosY;

  state.velRotX += accRotX * clampedDt;
  state.velRotY += accRotY * clampedDt;
  state.velRotZ += accRotZ * clampedDt;
  state.velPosX += accPosX * clampedDt;
  state.velPosY += accPosY * clampedDt;

  state.rotX += state.velRotX * clampedDt;
  state.rotY += state.velRotY * clampedDt;
  state.rotZ += state.velRotZ * clampedDt;
  state.posX += state.velPosX * clampedDt;
  state.posY += state.velPosY * clampedDt;

  if (state.entryPhase === 'settling') {
    state.entrySettleElapsed += clampedDt;
    // Allow natural settling to continue after HUD becomes interactive (~0.62s post-impact)
    if (state.entrySettleElapsed >= 0.95) {
      state.entryPhase = 'none';
      entrySettledJustNow = true;
    }
  }

  state.dragSpeed *= Math.exp(-7.5 * clampedDt);

  const motionMag =
    Math.hypot(state.velPosX, state.velPosY) * 0.45 +
    Math.hypot(state.velRotX, state.velRotY) * 0.25 +
    state.dragSpeed * 0.08;

  const shakeEnergy = Math.min(
    1,
    state.dragSpeed * 0.025 + Math.hypot(state.velPosX, state.velPosY) * 0.18,
  );

  return { waterDisturbance: Math.min(1.5, motionMag), shakeEnergy, entrySettledJustNow };
}

/** Bounded substeps preserve wall-clock motion at low frame rates without unstable springs. */
export function stepCanPhysics(state: CanPhysicsState, time: number, dt: number, reducedMotion: boolean, params: CanPhysicsParams = CAN_PHYSICS_DEFAULTS): { waterDisturbance: number; shakeEnergy: number; entrySettledJustNow: boolean } {
  const elapsed = Math.min(0.16, Math.max(0, Number.isFinite(dt) ? dt : 0));
  const steps = Math.max(1, Math.ceil(elapsed / 0.016));
  let result = { waterDisturbance: 0, shakeEnergy: 0, entrySettledJustNow: false };
  for (let i = 0; i < steps; i++) {
    const next = stepCanPhysicsSubstep(state, time - elapsed + (i + 1) * elapsed / steps, elapsed / steps, reducedMotion, params);
    result = { waterDisturbance: Math.max(result.waterDisturbance, next.waterDisturbance), shakeEnergy: Math.max(result.shakeEnergy, next.shakeEnergy), entrySettledJustNow: result.entrySettledJustNow || next.entrySettledJustNow };
  }
  return result;
}
