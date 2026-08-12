import { Landmark } from '../exercises/types';

/**
 * Calculates 2D interior angle in degrees formed at point p2 by line segments (p1-p2) and (p3-p2).
 * Returns angle in range [0, 180].
 */
export function calculateAngle2D(p1: Landmark, p2: Landmark, p3: Landmark): number {
  const radians =
    Math.atan2(p3.y - p2.y, p3.x - p2.x) - Math.atan2(p1.y - p2.y, p1.x - p2.x);
  let angle = Math.abs((radians * 180.0) / Math.PI);

  if (angle > 180.0) {
    angle = 360.0 - angle;
  }

  return angle;
}

/**
 * Calculates angle (in degrees) of a segment (pBottom -> pTop) relative to the vertical line (0, -1).
 * Used for Torso Lean calculation (Hip -> Shoulder vs vertical axis).
 */
export function calculateAngleWithVertical(pBottom: Landmark, pTop: Landmark): number {
  const dx = pTop.x - pBottom.x;
  const dy = pTop.y - pBottom.y; // Y increases downwards in screen coordinates

  // Vector pointing up from pBottom in screen space is (0, -1)
  // dy in screen space is negative when pTop is above pBottom
  const torsoDx = dx;
  const torsoDy = -dy; // Invert dy so upwards vector is positive Y

  const magnitude = Math.sqrt(torsoDx * torsoDx + torsoDy * torsoDy);
  if (magnitude < 1e-6) return 0;

  // Dot product with vertical unit vector (0, 1)
  const dotProduct = torsoDy / magnitude;
  const clampedDot = Math.max(-1.0, Math.min(1.0, dotProduct));

  const angleRad = Math.acos(clampedDot);
  return (angleRad * 180.0) / Math.PI;
}

/**
 * Evaluates Knee Valgus (knee caving inward).
 * Compares knee separation distance relative to ankle and hip separation.
 * Returns a score from 0 (extreme inward caving) to 100 (optimal knee tracking).
 */
export function calculateKneeValgusScore(
  leftHip: Landmark,
  rightHip: Landmark,
  leftKnee: Landmark,
  rightKnee: Landmark,
  leftAnkle: Landmark,
  rightAnkle: Landmark
): number {
  const hipWidth = Math.abs(leftHip.x - rightHip.x);
  const ankleWidth = Math.abs(leftAnkle.x - rightAnkle.x);
  const kneeWidth = Math.abs(leftKnee.x - rightKnee.x);

  if (hipWidth < 1e-4 || ankleWidth < 1e-4) {
    // If user is standing strictly profile/side view, front valgus is hard to measure,
    // return neutral high score unless asymmetry exists.
    return 85;
  }

  // Target knee width is typically close to or slightly larger than ankle/hip width during a squat stance.
  // If knees cave inward, kneeWidth drops relative to ankleWidth.
  const kneeToAnkleRatio = kneeWidth / Math.max(ankleWidth, 0.05);

  // Normal ratio is around 0.8 to 1.1+. Ratio < 0.65 indicates knees collapsing inward relative to feet.
  if (kneeToAnkleRatio >= 0.85) {
    return 100;
  } else if (kneeToAnkleRatio >= 0.7) {
    // Moderate alignment
    return Math.round(70 + ((kneeToAnkleRatio - 0.7) / 0.15) * 30);
  } else {
    // Caving inward
    const val = Math.max(0, Math.round((kneeToAnkleRatio / 0.7) * 70));
    return val;
  }
}

/**
 * Exponential Moving Average smoothing filter for noisy pose values.
 */
export function smoothValue(currentVal: number, prevVal: number | null, factor: number): number {
  if (prevVal === null || isNaN(prevVal)) return currentVal;
  return prevVal + factor * (currentVal - prevVal);
}
