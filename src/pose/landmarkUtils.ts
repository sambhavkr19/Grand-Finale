import { Landmark } from '../exercises/types';

export const POSE_LANDMARKS = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
};

export interface BodyVisibilityCheck {
  isFullyVisible: boolean;
  missingJoints: string[];
  isTooClose: boolean;
  isOutsideFrame: boolean;
  errorMessage?: string;
}

export interface JointCheckConfig {
  idx: number;
  name: string;
}

/**
 * Flexible visibility check for any set of key joints required by an exercise.
 */
export function checkExerciseBodyVisibility(
  landmarks: Landmark[],
  requiredJoints: JointCheckConfig[],
  minVisibility: number = 0.5,
  exerciseName: string = 'Exercise'
): BodyVisibilityCheck {
  if (!landmarks || landmarks.length < 25) {
    return {
      isFullyVisible: false,
      missingJoints: ['Full Body'],
      isTooClose: false,
      isOutsideFrame: false,
      errorMessage: 'No human pose detected in frame. Step into view.',
    };
  }

  const missingJoints: string[] = [];
  let outsideCount = 0;

  for (const joint of requiredJoints) {
    const lm = landmarks[joint.idx];
    if (!lm) {
      missingJoints.push(joint.name);
      continue;
    }

    if (lm.visibility !== undefined && lm.visibility < minVisibility) {
      missingJoints.push(joint.name);
    }

    const margin = 0.01;
    if (lm.x < margin || lm.x > 1 - margin || lm.y < margin || lm.y > 1 - margin) {
      outsideCount++;
    }
  }

  const isOutsideFrame = outsideCount >= 2;
  const isFullyVisible = missingJoints.length === 0 && !isOutsideFrame;

  let errorMessage: string | undefined;
  if (!isFullyVisible) {
    if (isOutsideFrame) {
      errorMessage = `Move back so required body parts for ${exerciseName} are in frame.`;
    } else if (missingJoints.length > 0) {
      errorMessage = `Ensure your ${missingJoints.slice(0, 3).join(', ')} are clearly visible to the camera.`;
    }
  }

  return {
    isFullyVisible,
    missingJoints,
    isTooClose: isOutsideFrame,
    isOutsideFrame,
    errorMessage,
  };
}

/**
 * Checks if lower and upper body landmarks are present for Squat & Lunge.
 */
export function checkSquatBodyVisibility(
  landmarks: Landmark[],
  minVisibility: number = 0.5
): BodyVisibilityCheck {
  const squatJoints: JointCheckConfig[] = [
    { idx: POSE_LANDMARKS.LEFT_SHOULDER, name: 'Left Shoulder' },
    { idx: POSE_LANDMARKS.RIGHT_SHOULDER, name: 'Right Shoulder' },
    { idx: POSE_LANDMARKS.LEFT_HIP, name: 'Left Hip' },
    { idx: POSE_LANDMARKS.RIGHT_HIP, name: 'Right Hip' },
    { idx: POSE_LANDMARKS.LEFT_KNEE, name: 'Left Knee' },
    { idx: POSE_LANDMARKS.RIGHT_KNEE, name: 'Right Knee' },
    { idx: POSE_LANDMARKS.LEFT_ANKLE, name: 'Left Ankle' },
    { idx: POSE_LANDMARKS.RIGHT_ANKLE, name: 'Right Ankle' },
  ];

  return checkExerciseBodyVisibility(landmarks, squatJoints, minVisibility, 'Squat');
}

/**
 * Calculates average midpoint between two landmarks.
 */
export function getMidpoint(lm1: Landmark, lm2: Landmark): Landmark {
  return {
    x: (lm1.x + lm2.x) / 2,
    y: (lm1.y + lm2.y) / 2,
    z: (lm1.z + lm2.z) / 2,
    visibility: Math.min(lm1.visibility ?? 1, lm2.visibility ?? 1),
  };
}
