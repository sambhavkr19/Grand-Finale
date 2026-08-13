/**
 * Configurable thresholds for Squat form detection and scoring.
 * Keeping thresholds in a dedicated config file allows tuning and easy extension.
 */

export interface SquatThresholds {
  // Required Minimum Form Score to Count Rep/Hold (%)
  minFormScoreToCountRep: number; // e.g. 70%

  // Movement Phase Angle Thresholds (degrees)
  standingKneeAngle: number;    // Knee angle >= 155° -> Standing
  descendingKneeAngle: number;  // Knee angle < 145° -> Descending transition
  bottomKneeAngleTarget: number; // Knee angle <= 95° -> Satisfactory depth

  // Form Rule Thresholds
  depthWarningThreshold: number;  // Knee angle > 100° at bottom triggers "Go deeper"
  idealDepthAngle: number;        // Knee angle <= 85° gives 100% depth score

  maxAllowedTorsoLean: number;    // Torso angle > 42° relative to vertical triggers forward lean warning
  idealTorsoLeanMax: number;      // Torso angle <= 25° gives 100% torso score

  kneeValgusWarningScore: number; // Knee alignment score < 70 triggers knee inward warning
  idealKneeValgusScore: number;   // Knee alignment >= 85 gives 100% knee score

  // Visibility & Detection Thresholds
  minLandmarkVisibility: number;  // Minimum visibility confidence for body keypoints (0-1)
  smoothingFactor: number;        // Exponential moving average factor for angle smoothing (0.1 - 0.5)

  // Weighted Scoring Weights (must sum to 1.0)
  scoringWeights: {
    depth: number;
    torso: number;
    kneeAlignment: number;
  };
}

export const DEFAULT_SQUAT_THRESHOLDS: SquatThresholds = {
  minFormScoreToCountRep: 70,
  standingKneeAngle: 155,
  descendingKneeAngle: 145,
  bottomKneeAngleTarget: 95,

  depthWarningThreshold: 100,
  idealDepthAngle: 85,

  maxAllowedTorsoLean: 42,
  idealTorsoLeanMax: 25,

  kneeValgusWarningScore: 70,
  idealKneeValgusScore: 85,

  minLandmarkVisibility: 0.5,
  smoothingFactor: 0.3,

  scoringWeights: {
    depth: 0.45,
    torso: 0.30,
    kneeAlignment: 0.25,
  },
};
