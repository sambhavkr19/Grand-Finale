import { calculateAngle2D, smoothValue } from '../../pose/angleUtils';
import { checkExerciseBodyVisibility, POSE_LANDMARKS } from '../../pose/landmarkUtils';
import {
  ExerciseAnalysisResult,
  ExerciseMetadata,
  ExerciseRepData,
  FormIssueDetail,
  IExerciseAnalyzer,
  JointAngles,
  Landmark,
  MovementPhase,
  PrimaryMetric,
} from '../types';

// ==========================================
// 1. TREE POSE (Vrksasana)
// ==========================================
export const TREE_POSE_METADATA: ExerciseMetadata = {
  id: 'treePose',
  name: 'Tree Pose (Vrksasana)',
  category: 'Yoga & Balance',
  description: 'Single-leg standing balance pose that builds hip stability, focus, and core posture.',
  instructions: [
    'Stand upright on one leg firmly rooted to the ground.',
    'Bend your opposite leg and place your foot against your inner thigh or calf.',
    'Bring hands together at heart center or reach palms overhead.',
    'Maintain a vertical spine and steady gaze. Hold for at least 5 seconds.',
  ],
  requiredJoints: ['Hips', 'Knees', 'Ankles', 'Shoulders'],
  iconName: 'Activity',
};

export class TreePoseAnalyzer implements IExerciseAnalyzer {
  public id = 'treePose' as const;
  public metadata = TREE_POSE_METADATA;

  private phase: MovementPhase = 'entering pose';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private poseHoldStartTime: number | null = null;
  private currentHoldDurationSec: number = 0;
  private holdCompleted: boolean = false;
  private prevLeftKneeAngle: number | null = null;
  private prevRightKneeAngle: number | null = null;
  private minFormScoreToCountRep: number = 70;
  private overallFormScore: number = 100;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  public reset(): void {
    this.phase = 'entering pose';
    this.repCount = 0;
    this.repHistory = [];
    this.poseHoldStartTime = null;
    this.currentHoldDurationSec = 0;
    this.holdCompleted = false;
    this.prevLeftKneeAngle = null;
    this.prevRightKneeAngle = null;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'treePose',
        exerciseName: 'Tree Pose (Vrksasana)',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'Step into camera frame showing your full body.',
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const requiredJoints = [
      { idx: POSE_LANDMARKS.LEFT_HIP, name: 'Left Hip' },
      { idx: POSE_LANDMARKS.RIGHT_HIP, name: 'Right Hip' },
      { idx: POSE_LANDMARKS.LEFT_KNEE, name: 'Left Knee' },
      { idx: POSE_LANDMARKS.RIGHT_KNEE, name: 'Right Knee' },
      { idx: POSE_LANDMARKS.LEFT_ANKLE, name: 'Left Ankle' },
      { idx: POSE_LANDMARKS.RIGHT_ANKLE, name: 'Right Ankle' },
    ];

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.4, 'Tree Pose');
    if (!visibilityCheck.isFullyVisible) {
      this.poseHoldStartTime = null;
      return {
        exerciseId: 'treePose',
        exerciseName: 'Tree Pose (Vrksasana)',
        phase: 'entering pose',
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position lower body and hips in frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];

    const rawLeftKnee = calculateAngle2D(leftHip, leftKnee, leftAnkle);
    const rawRightKnee = calculateAngle2D(rightHip, rightKnee, rightAnkle);

    const leftKneeAngle = smoothValue(rawLeftKnee, this.prevLeftKneeAngle, 0.3);
    const rightKneeAngle = smoothValue(rawRightKnee, this.prevRightKneeAngle, 0.3);
    this.prevLeftKneeAngle = leftKneeAngle;
    this.prevRightKneeAngle = rightKneeAngle;

    const isLeftStanding = leftKneeAngle > rightKneeAngle;
    const standingKneeAngle = isLeftStanding ? leftKneeAngle : rightKneeAngle;
    const bentKneeAngle = isLeftStanding ? rightKneeAngle : leftKneeAngle;
    const standingAnkle = isLeftStanding ? leftAnkle : rightAnkle;
    const liftedAnkle = isLeftStanding ? rightAnkle : leftAnkle;

    const standingLegStraight = standingKneeAngle >= 155;
    const legIsBent = bentKneeAngle <= 125;
    const footElevated = liftedAnkle.y < standingAnkle.y - 0.10;
    const standingUpright = Math.abs(leftHip.y - leftShoulder.y) > 0.16;
    const hipTiltDiff = Math.abs(leftHip.y - rightHip.y);
    const isBalanced = hipTiltDiff < 0.08 && standingLegStraight;

    const activeIssues: FormIssueDetail[] = [];
    if (!standingLegStraight) {
      activeIssues.push({
        id: 'BENT_STANDING_LEG',
        title: 'Bent Standing Leg',
        message: 'Lock and ground your standing leg firmly.',
        severity: 'warning',
      });
    }
    if (!legIsBent || !footElevated) {
      activeIssues.push({
        id: 'LIFTED_FOOT_LOW',
        title: 'Lift Opposite Foot',
        message: 'Lift your opposite foot up to your inner calf or thigh.',
        severity: 'warning',
      });
    }
    if (hipTiltDiff >= 0.08) {
      activeIssues.push({
        id: 'UNEVEN_HIPS',
        title: 'Level Your Hips',
        message: 'Keep both hips square and parallel to the floor.',
        severity: 'warning',
      });
    }

    // Dynamic Real-Time Posture Accuracy Calculation (0 - 100%)
    let realTimeFormScore = 100;
    if (!standingLegStraight) {
      realTimeFormScore -= Math.min(30, Math.round((160 - standingKneeAngle) * 1.5));
    }
    if (!legIsBent || !footElevated) {
      realTimeFormScore -= Math.min(25, Math.round((bentKneeAngle - 120) * 1.0) + 15);
    }
    if (hipTiltDiff >= 0.08) {
      realTimeFormScore -= Math.min(25, Math.round(hipTiltDiff * 250));
    }
    realTimeFormScore = Math.max(20, Math.min(100, realTimeFormScore));

    const isValidTreePose = standingLegStraight && legIsBent && footElevated && standingUpright;
    const now = Date.now();
    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    if (isValidTreePose) {
      if (!this.poseHoldStartTime) {
        this.poseHoldStartTime = now;
      }
      this.currentHoldDurationSec = Math.floor((now - this.poseHoldStartTime) / 1000);

      if (this.holdCompleted) {
        this.phase = 'pose held';
      } else {
        this.phase = 'holding pose';

        // Evaluate target 5 second hold
        if (this.currentHoldDurationSec >= 5) {
          if (realTimeFormScore >= this.minFormScoreToCountRep) {
            this.repCount += 1;
            this.holdCompleted = true;
            this.phase = 'pose held';

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: now,
              phase: 'pose held',
              totalScore: realTimeFormScore,
              issues: activeIssues.map((i) => i.id),
              feedback: activeIssues.length === 0 ? ['Flawless Tree Pose hold!'] : activeIssues.map((i) => i.message),
              metricsSummary: {
                holdSeconds: 5,
                standingKnee: Math.round(standingKneeAngle),
                bentKnee: Math.round(bentKneeAngle),
              },
            };
            this.repHistory.push(lastCompletedRep);
            const scores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
          } else {
            this.poseHoldStartTime = now;
            activeIssues.unshift({
              id: 'REJECTED_LOW_SCORE',
              title: 'Hold Rejected (Low Form)',
              message: `Form score (${realTimeFormScore}%) is below your required ${this.minFormScoreToCountRep}% threshold. Fix posture to count hold!`,
              severity: 'critical',
            });
          }
        }
      }
    } else {
      this.poseHoldStartTime = null;
      this.currentHoldDurationSec = 0;
      this.holdCompleted = false;
      this.phase = 'entering pose';
    }

    const primaryFeedback =
      activeIssues.length > 0
        ? activeIssues[0].message
        : this.holdCompleted
        ? `5s Tree Pose Hold Complete (#${this.repCount})! Release pose or transition legs to start next hold.`
        : isValidTreePose
        ? `Holding Tree Pose! (${this.currentHoldDurationSec}s / 5s target)`
        : 'Root your standing leg and raise opposite foot to inner thigh.';

    return {
      exerciseId: 'treePose',
      exerciseName: 'Tree Pose (Vrksasana)',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore: realTimeFormScore,
      activeIssues,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getMetrics(
        this.currentHoldDurationSec,
        Math.round(standingKneeAngle),
        Math.round(bentKneeAngle)
      ),
      lastCompletedRep,
      angles: {
        leftKneeAngle: Math.round(leftKneeAngle),
        rightKneeAngle: Math.round(rightKneeAngle),
        primaryKneeAngle: Math.round(standingKneeAngle),
        torsoLeanAngle: Math.round(hipTiltDiff * 100),
        kneeValgusScore: isBalanced ? 100 : 80,
        hipHeightRelative: 0,
      },
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getMetrics(holdSec: number, standingAngle: number, bentAngle: number): PrimaryMetric[] {
    return [
      { id: 'holdTime', label: 'Hold Duration', value: `${holdSec}s`, target: '≥ 5s' },
      { id: 'standingLeg', label: 'Standing Leg', value: `${standingAngle}°`, target: '≥ 160°' },
      { id: 'bentLeg', label: 'Lifted Knee', value: `${bentAngle}°`, target: '≤ 120°' },
    ];
  }

  private getEmptyAngles(): JointAngles {
    return {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
    };
  }
}

// ==========================================
// 2. WARRIOR II (Virabhadrasana II)
// ==========================================
export const WARRIOR2_METADATA: ExerciseMetadata = {
  id: 'warrior2',
  name: 'Warrior II (Virabhadrasana II)',
  category: 'Yoga & Balance',
  description: 'Powerful standing pose opening hips and strengthening legs and shoulders.',
  instructions: [
    'Take a wide stance with feet about 3–4 feet apart.',
    'Bend your front knee to a 90-degree angle directly over your ankle.',
    'Keep your rear leg straight and pressed firmly into the mat.',
    'Extend arms parallel to the floor, reaching actively in opposite directions.',
  ],
  requiredJoints: ['Shoulders', 'Elbows', 'Hips', 'Knees', 'Ankles'],
  iconName: 'Activity',
};

export class Warrior2Analyzer implements IExerciseAnalyzer {
  public id = 'warrior2' as const;
  public metadata = WARRIOR2_METADATA;

  private phase: MovementPhase = 'entering pose';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private poseHoldStartTime: number | null = null;
  private currentHoldDurationSec: number = 0;
  private holdCompleted: boolean = false;
  private prevLeftKneeAngle: number | null = null;
  private prevRightKneeAngle: number | null = null;
  private minFormScoreToCountRep: number = 70;
  private overallFormScore: number = 100;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  public reset(): void {
    this.phase = 'entering pose';
    this.repCount = 0;
    this.repHistory = [];
    this.poseHoldStartTime = null;
    this.currentHoldDurationSec = 0;
    this.holdCompleted = false;
    this.prevLeftKneeAngle = null;
    this.prevRightKneeAngle = null;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'warrior2',
        exerciseName: 'Warrior II',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'Step into camera frame showing full body and arms.',
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const requiredJoints = [
      { idx: POSE_LANDMARKS.LEFT_SHOULDER, name: 'Left Shoulder' },
      { idx: POSE_LANDMARKS.RIGHT_SHOULDER, name: 'Right Shoulder' },
      { idx: POSE_LANDMARKS.LEFT_HIP, name: 'Left Hip' },
      { idx: POSE_LANDMARKS.RIGHT_HIP, name: 'Right Hip' },
      { idx: POSE_LANDMARKS.LEFT_KNEE, name: 'Left Knee' },
      { idx: POSE_LANDMARKS.RIGHT_KNEE, name: 'Right Knee' },
      { idx: POSE_LANDMARKS.LEFT_ANKLE, name: 'Left Ankle' },
      { idx: POSE_LANDMARKS.RIGHT_ANKLE, name: 'Right Ankle' },
    ];

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.4, 'Warrior II');
    if (!visibilityCheck.isFullyVisible) {
      this.poseHoldStartTime = null;
      return {
        exerciseId: 'warrior2',
        exerciseName: 'Warrior II',
        phase: 'entering pose',
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position body in frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
    const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];

    const rawLeftKnee = calculateAngle2D(leftHip, leftKnee, leftAnkle);
    const rawRightKnee = calculateAngle2D(rightHip, rightKnee, rightAnkle);

    const leftKneeAngle = smoothValue(rawLeftKnee, this.prevLeftKneeAngle, 0.3);
    const rightKneeAngle = smoothValue(rawRightKnee, this.prevRightKneeAngle, 0.3);
    this.prevLeftKneeAngle = leftKneeAngle;
    this.prevRightKneeAngle = rightKneeAngle;

    const isLeftFront = leftKneeAngle < rightKneeAngle;
    const frontKneeAngle = isLeftFront ? leftKneeAngle : rightKneeAngle;
    const rearKneeAngle = isLeftFront ? rightKneeAngle : leftKneeAngle;

    const frontKneeBent = frontKneeAngle >= 75 && frontKneeAngle <= 120;
    const rearLegStraight = rearKneeAngle >= 155;

    const leftArmLevel = Math.abs(leftWrist.y - leftShoulder.y) < 0.15;
    const rightArmLevel = Math.abs(rightWrist.y - rightShoulder.y) < 0.15;
    const armsExtended = leftArmLevel && rightArmLevel;

    const wideStance = Math.abs(leftAnkle.x - rightAnkle.x) >= 0.28;
    const standingUpright = Math.abs(leftHip.y - leftShoulder.y) > 0.16;

    const activeIssues: FormIssueDetail[] = [];
    if (!wideStance) {
      activeIssues.push({
        id: 'NARROW_STANCE',
        title: 'Step Wider',
        message: 'Step feet about 3–4 feet apart into a wider stance.',
        severity: 'warning',
      });
    }
    if (!frontKneeBent) {
      activeIssues.push({
        id: 'SHALLOW_FRONT_KNEE',
        title: 'Bend Front Knee',
        message: 'Sink deeper until front thigh is nearly parallel to floor (~90° bend).',
        severity: 'warning',
      });
    }
    if (!rearLegStraight) {
      activeIssues.push({
        id: 'BENT_REAR_LEG',
        title: 'Straighten Back Leg',
        message: 'Press firmly into rear heel to straighten back knee.',
        severity: 'warning',
      });
    }
    if (!armsExtended) {
      activeIssues.push({
        id: 'ARMS_NOT_LEVEL',
        title: 'Extend Arms Level',
        message: 'Reach arms horizontally at shoulder height.',
        severity: 'warning',
      });
    }

    let realTimeFormScore = 100;
    if (!wideStance) realTimeFormScore -= 20;
    if (!frontKneeBent) {
      realTimeFormScore -= Math.min(30, Math.abs(frontKneeAngle - 90) * 0.8);
    }
    if (!rearLegStraight) {
      realTimeFormScore -= Math.min(25, (160 - rearKneeAngle) * 1.2);
    }
    if (!armsExtended) {
      realTimeFormScore -= 20;
    }
    realTimeFormScore = Math.max(20, Math.min(100, Math.round(realTimeFormScore)));

    const isValidWarrior = frontKneeBent && rearLegStraight && wideStance && standingUpright;
    const now = Date.now();
    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    if (isValidWarrior) {
      if (!this.poseHoldStartTime) {
        this.poseHoldStartTime = now;
      }
      this.currentHoldDurationSec = Math.floor((now - this.poseHoldStartTime) / 1000);

      if (this.holdCompleted) {
        this.phase = 'pose held';
      } else {
        this.phase = 'holding pose';

        if (this.currentHoldDurationSec >= 5) {
          if (realTimeFormScore >= this.minFormScoreToCountRep) {
            this.repCount += 1;
            this.holdCompleted = true;
            this.phase = 'pose held';

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: now,
              phase: 'pose held',
              totalScore: realTimeFormScore,
              issues: activeIssues.map((i) => i.id),
              feedback: activeIssues.length === 0 ? ['Solid Warrior II hold!'] : activeIssues.map((i) => i.message),
              metricsSummary: {
                holdSeconds: 5,
                frontKnee: Math.round(frontKneeAngle),
                rearKnee: Math.round(rearKneeAngle),
              },
            };
            this.repHistory.push(lastCompletedRep);
            const scores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
          } else {
            this.poseHoldStartTime = now;
            activeIssues.unshift({
              id: 'REJECTED_LOW_SCORE',
              title: 'Hold Rejected (Low Form)',
              message: `Form score (${realTimeFormScore}%) is below your required ${this.minFormScoreToCountRep}% threshold. Fix posture to count hold!`,
              severity: 'critical',
            });
          }
        }
      }
    } else {
      this.poseHoldStartTime = null;
      this.currentHoldDurationSec = 0;
      this.holdCompleted = false;
      this.phase = 'entering pose';
    }

    const primaryFeedback =
      activeIssues.length > 0
        ? activeIssues[0].message
        : this.holdCompleted
        ? `5s Warrior II Hold Complete (#${this.repCount})! Transition or step together to start next hold.`
        : isValidWarrior
        ? `Holding Warrior II! (${this.currentHoldDurationSec}s / 5s target)`
        : 'Step wide, bend front knee to 90°, and extend arms wide.';

    return {
      exerciseId: 'warrior2',
      exerciseName: 'Warrior II',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore: realTimeFormScore,
      activeIssues,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getMetrics(
        this.currentHoldDurationSec,
        Math.round(frontKneeAngle),
        Math.round(rearKneeAngle)
      ),
      lastCompletedRep,
      angles: {
        leftKneeAngle: Math.round(leftKneeAngle),
        rightKneeAngle: Math.round(rightKneeAngle),
        primaryKneeAngle: Math.round(frontKneeAngle),
        torsoLeanAngle: Math.round(Math.abs(leftShoulder.x - rightShoulder.x) * 100),
        kneeValgusScore: 100,
        hipHeightRelative: 0,
      },
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getMetrics(holdSec: number, frontAngle: number, rearAngle: number): PrimaryMetric[] {
    return [
      { id: 'holdTime', label: 'Hold Duration', value: `${holdSec}s`, target: '≥ 5s' },
      { id: 'frontKnee', label: 'Front Knee Bend', value: `${frontAngle}°`, target: '80°–100°' },
      { id: 'rearKnee', label: 'Back Leg Extension', value: `${rearAngle}°`, target: '≥ 160°' },
    ];
  }

  private getEmptyAngles(): JointAngles {
    return {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
    };
  }
}

// ==========================================
// 3. DOWNWARD-FACING DOG (Adho Mukha Svanasana)
// ==========================================
export const DOWNWARD_DOG_METADATA: ExerciseMetadata = {
  id: 'downwardDog',
  name: 'Downward-Facing Dog',
  category: 'Yoga & Balance',
  description: 'Inverted V-shape pose stretching hamstrings, calves, and strengthening shoulders.',
  instructions: [
    'Place hands and feet on the ground in an inverted V-shape posture.',
    'Press hips high and back toward the ceiling.',
    'Keep arms and legs fully extended with heels sinking toward floor.',
    'Align head between arms in a neutral neck position.',
  ],
  requiredJoints: ['Wrists', 'Elbows', 'Shoulders', 'Hips', 'Knees', 'Ankles'],
  iconName: 'Activity',
};

export class DownwardDogAnalyzer implements IExerciseAnalyzer {
  public id = 'downwardDog' as const;
  public metadata = DOWNWARD_DOG_METADATA;

  private phase: MovementPhase = 'entering pose';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private poseHoldStartTime: number | null = null;
  private currentHoldDurationSec: number = 0;
  private holdCompleted: boolean = false;
  private minFormScoreToCountRep: number = 70;
  private overallFormScore: number = 100;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  public reset(): void {
    this.phase = 'entering pose';
    this.repCount = 0;
    this.repHistory = [];
    this.poseHoldStartTime = null;
    this.currentHoldDurationSec = 0;
    this.holdCompleted = false;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'downwardDog',
        exerciseName: 'Downward-Facing Dog',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'Step into camera frame showing full body on mat.',
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const requiredJoints = [
      { idx: POSE_LANDMARKS.LEFT_WRIST, name: 'Left Wrist' },
      { idx: POSE_LANDMARKS.RIGHT_WRIST, name: 'Right Wrist' },
      { idx: POSE_LANDMARKS.LEFT_SHOULDER, name: 'Left Shoulder' },
      { idx: POSE_LANDMARKS.RIGHT_SHOULDER, name: 'Right Shoulder' },
      { idx: POSE_LANDMARKS.LEFT_HIP, name: 'Left Hip' },
      { idx: POSE_LANDMARKS.RIGHT_HIP, name: 'Right Hip' },
      { idx: POSE_LANDMARKS.LEFT_KNEE, name: 'Left Knee' },
      { idx: POSE_LANDMARKS.RIGHT_KNEE, name: 'Right Knee' },
    ];

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.4, 'Downward Dog');
    if (!visibilityCheck.isFullyVisible) {
      this.poseHoldStartTime = null;
      return {
        exerciseId: 'downwardDog',
        exerciseName: 'Downward-Facing Dog',
        phase: 'entering pose',
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position body in frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
    const leftElbow = landmarks[POSE_LANDMARKS.LEFT_ELBOW];
    const rightElbow = landmarks[POSE_LANDMARKS.RIGHT_ELBOW];
    const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
    const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];

    const leftKneeAngle = calculateAngle2D(leftHip, leftKnee, leftAnkle);
    const rightKneeAngle = calculateAngle2D(rightHip, rightKnee, rightAnkle);
    const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

    const leftElbowAngle = calculateAngle2D(leftShoulder, leftElbow, leftWrist);
    const rightElbowAngle = calculateAngle2D(rightShoulder, rightElbow, rightWrist);
    const avgElbowAngle = (leftElbowAngle + rightElbowAngle) / 2;

    const midHipY = (leftHip.y + rightHip.y) / 2;
    const midShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    const midKneeY = (leftKnee.y + rightKnee.y) / 2;
    const hipsElevated = midHipY < midShoulderY - 0.06 && midHipY < midKneeY - 0.06;

    const legsStraight = avgKneeAngle >= 145;
    const armsStraight = avgElbowAngle >= 145;

    const activeIssues: FormIssueDetail[] = [];
    if (!hipsElevated) {
      activeIssues.push({
        id: 'HIPS_NOT_ELEVATED',
        title: 'Lift Hips High',
        message: 'Push your hips back and up toward the ceiling in an inverted V.',
        severity: 'warning',
      });
    }
    if (!legsStraight) {
      activeIssues.push({
        id: 'BENT_KNEES_DOG',
        title: 'Extend Knees',
        message: 'Press heels back to lengthen hamstrings.',
        severity: 'warning',
      });
    }
    if (!armsStraight) {
      activeIssues.push({
        id: 'BENT_ELBOWS_DOG',
        title: 'Straighten Arms',
        message: 'Press firmly through palms to straighten arms.',
        severity: 'warning',
      });
    }

    let realTimeFormScore = 100;
    if (!hipsElevated) realTimeFormScore -= 30;
    if (!legsStraight) realTimeFormScore -= Math.min(25, (155 - avgKneeAngle) * 1.0);
    if (!armsStraight) realTimeFormScore -= Math.min(25, (155 - avgElbowAngle) * 1.0);
    realTimeFormScore = Math.max(20, Math.min(100, Math.round(realTimeFormScore)));

    const isValidDog = hipsElevated && legsStraight && armsStraight;
    const now = Date.now();
    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    if (isValidDog) {
      if (!this.poseHoldStartTime) {
        this.poseHoldStartTime = now;
      }
      this.currentHoldDurationSec = Math.floor((now - this.poseHoldStartTime) / 1000);

      if (this.holdCompleted) {
        this.phase = 'pose held';
      } else {
        this.phase = 'holding pose';

        if (this.currentHoldDurationSec >= 5) {
          if (realTimeFormScore >= this.minFormScoreToCountRep) {
            this.repCount += 1;
            this.holdCompleted = true;
            this.phase = 'pose held';

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: now,
              phase: 'pose held',
              totalScore: realTimeFormScore,
              issues: activeIssues.map((i) => i.id),
              feedback: activeIssues.length === 0 ? ['Excellent Downward Dog hold!'] : activeIssues.map((i) => i.message),
              metricsSummary: {
                holdSeconds: 5,
                kneeAngle: Math.round(avgKneeAngle),
                elbowAngle: Math.round(avgElbowAngle),
              },
            };
            this.repHistory.push(lastCompletedRep);
            const scores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
          } else {
            this.poseHoldStartTime = now;
            activeIssues.unshift({
              id: 'REJECTED_LOW_SCORE',
              title: 'Hold Rejected (Low Form)',
              message: `Form score (${realTimeFormScore}%) is below your required ${this.minFormScoreToCountRep}% threshold. Fix posture to count hold!`,
              severity: 'critical',
            });
          }
        }
      }
    } else {
      this.poseHoldStartTime = null;
      this.currentHoldDurationSec = 0;
      this.holdCompleted = false;
      this.phase = 'entering pose';
    }

    const primaryFeedback =
      activeIssues.length > 0
        ? activeIssues[0].message
        : this.holdCompleted
        ? `5s Downward Dog Hold Complete (#${this.repCount})! Release pose or transition to start next hold.`
        : isValidDog
        ? `Holding Downward Dog! (${this.currentHoldDurationSec}s / 5s target)`
        : 'Form inverted V-shape: push hips up & press heels down.';

    return {
      exerciseId: 'downwardDog',
      exerciseName: 'Downward-Facing Dog',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore: realTimeFormScore,
      activeIssues,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getMetrics(
        this.currentHoldDurationSec,
        Math.round(avgKneeAngle),
        Math.round(avgElbowAngle)
      ),
      lastCompletedRep,
      angles: {
        leftKneeAngle: Math.round(leftKneeAngle),
        rightKneeAngle: Math.round(rightKneeAngle),
        primaryKneeAngle: Math.round(avgKneeAngle),
        torsoLeanAngle: Math.round((midShoulderY - midHipY) * 100),
        kneeValgusScore: 100,
        hipHeightRelative: Math.round(midHipY * 100),
      },
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getMetrics(holdSec: number, kneeAngle: number, elbowAngle: number): PrimaryMetric[] {
    return [
      { id: 'holdTime', label: 'Hold Duration', value: `${holdSec}s`, target: '≥ 5s' },
      { id: 'kneeExtension', label: 'Leg Extension', value: `${kneeAngle}°`, target: '≥ 155°' },
      { id: 'elbowExtension', label: 'Arm Extension', value: `${elbowAngle}°`, target: '≥ 155°' },
    ];
  }

  private getEmptyAngles(): JointAngles {
    return {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
    };
  }
}

// ==========================================
// 4. COBRA POSE (Bhujangasana)
// ==========================================
export const COBRA_POSE_METADATA: ExerciseMetadata = {
  id: 'cobraPose',
  name: 'Cobra Pose (Bhujangasana)',
  category: 'Yoga & Balance',
  description: 'Gentle backbend pose expanding chest and strengthening spinal extensors.',
  instructions: [
    'Lie prone facing mat with hands under shoulders.',
    'Press palms down and lift chest upward off the ground.',
    'Keep hips grounded on mat and shoulders relaxed away from ears.',
    'Gaze forward or slightly up, maintaining a smooth lumbar arch.',
  ],
  requiredJoints: ['Shoulders', 'Elbows', 'Wrists', 'Hips'],
  iconName: 'Activity',
};

export class CobraPoseAnalyzer implements IExerciseAnalyzer {
  public id = 'cobraPose' as const;
  public metadata = COBRA_POSE_METADATA;

  private phase: MovementPhase = 'entering pose';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private poseHoldStartTime: number | null = null;
  private currentHoldDurationSec: number = 0;
  private holdCompleted: boolean = false;
  private minFormScoreToCountRep: number = 70;
  private overallFormScore: number = 100;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  public reset(): void {
    this.phase = 'entering pose';
    this.repCount = 0;
    this.repHistory = [];
    this.poseHoldStartTime = null;
    this.currentHoldDurationSec = 0;
    this.holdCompleted = false;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'cobraPose',
        exerciseName: 'Cobra Pose',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'Position upper body on mat in camera view.',
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const requiredJoints = [
      { idx: POSE_LANDMARKS.LEFT_SHOULDER, name: 'Left Shoulder' },
      { idx: POSE_LANDMARKS.RIGHT_SHOULDER, name: 'Right Shoulder' },
      { idx: POSE_LANDMARKS.LEFT_HIP, name: 'Left Hip' },
      { idx: POSE_LANDMARKS.RIGHT_HIP, name: 'Right Hip' },
      { idx: POSE_LANDMARKS.LEFT_ELBOW, name: 'Left Elbow' },
      { idx: POSE_LANDMARKS.RIGHT_ELBOW, name: 'Right Elbow' },
    ];

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.35, 'Cobra Pose');
    if (!visibilityCheck.isFullyVisible) {
      this.poseHoldStartTime = null;
      return {
        exerciseId: 'cobraPose',
        exerciseName: 'Cobra Pose',
        phase: 'entering pose',
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position torso and shoulders in frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftElbow = landmarks[POSE_LANDMARKS.LEFT_ELBOW];
    const rightElbow = landmarks[POSE_LANDMARKS.RIGHT_ELBOW];
    const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
    const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];

    const midShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    const midHipY = (leftHip.y + rightHip.y) / 2;

    const chestElevation = midHipY - midShoulderY;
    const isChestElevated = chestElevation > 0.08;
    const isProneOnMat = midHipY > 0.38 && midShoulderY > 0.28;

    const leftElbowAngle = calculateAngle2D(leftShoulder, leftElbow, leftWrist);
    const rightElbowAngle = calculateAngle2D(rightShoulder, rightElbow, rightWrist);
    const avgElbowAngle = (leftElbowAngle + rightElbowAngle) / 2;

    const activeIssues: FormIssueDetail[] = [];
    if (!isProneOnMat) {
      activeIssues.push({
        id: 'NOT_PRONE_ON_MAT',
        title: 'Lie Down on Mat',
        message: 'Lie face down on your mat to perform Cobra pose.',
        severity: 'warning',
      });
    }
    if (!isChestElevated) {
      activeIssues.push({
        id: 'CHEST_LOW_COBRA',
        title: 'Lift Chest Up',
        message: 'Press into hands and lift chest off the mat.',
        severity: 'warning',
      });
    }

    let realTimeFormScore = 100;
    if (!isProneOnMat) realTimeFormScore -= 40;
    if (!isChestElevated) {
      realTimeFormScore -= Math.min(45, Math.round((0.08 - chestElevation) * 350));
    }
    realTimeFormScore = Math.max(20, Math.min(100, Math.round(realTimeFormScore)));

    const isValidCobra = isChestElevated && isProneOnMat;
    const now = Date.now();
    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    if (isValidCobra) {
      if (!this.poseHoldStartTime) {
        this.poseHoldStartTime = now;
      }
      this.currentHoldDurationSec = Math.floor((now - this.poseHoldStartTime) / 1000);

      if (this.holdCompleted) {
        this.phase = 'pose held';
      } else {
        this.phase = 'holding pose';

        if (this.currentHoldDurationSec >= 5) {
          if (realTimeFormScore >= this.minFormScoreToCountRep) {
            this.repCount += 1;
            this.holdCompleted = true;
            this.phase = 'pose held';

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: now,
              phase: 'pose held',
              totalScore: realTimeFormScore,
              issues: activeIssues.map((i) => i.id),
              feedback: activeIssues.length === 0 ? ['Beautiful Cobra backbend!'] : activeIssues.map((i) => i.message),
              metricsSummary: {
                holdSeconds: 5,
                chestLift: Math.round(chestElevation * 100),
              },
            };
            this.repHistory.push(lastCompletedRep);
            const scores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
          } else {
            this.poseHoldStartTime = now;
            activeIssues.unshift({
              id: 'REJECTED_LOW_SCORE',
              title: 'Hold Rejected (Low Form)',
              message: `Form score (${realTimeFormScore}%) is below your required ${this.minFormScoreToCountRep}% threshold. Fix posture to count hold!`,
              severity: 'critical',
            });
          }
        }
      }
    } else {
      this.poseHoldStartTime = null;
      this.currentHoldDurationSec = 0;
      this.holdCompleted = false;
      this.phase = 'entering pose';
    }

    const primaryFeedback =
      activeIssues.length > 0
        ? activeIssues[0].message
        : this.holdCompleted
        ? `5s Cobra Pose Hold Complete (#${this.repCount})! Lower chest to mat to start next hold.`
        : isValidCobra
        ? `Holding Cobra Pose! (${this.currentHoldDurationSec}s / 5s target)`
        : 'Lie on mat, press palms down, and lift chest.';

    return {
      exerciseId: 'cobraPose',
      exerciseName: 'Cobra Pose',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore: realTimeFormScore,
      activeIssues,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getMetrics(
        this.currentHoldDurationSec,
        Math.round(chestElevation * 100),
        Math.round(avgElbowAngle)
      ),
      lastCompletedRep,
      angles: {
        leftKneeAngle: 180,
        rightKneeAngle: 180,
        primaryKneeAngle: 180,
        torsoLeanAngle: Math.round(chestElevation * 100),
        kneeValgusScore: 100,
        hipHeightRelative: Math.round(midHipY * 100),
      },
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getMetrics(holdSec: number, liftIndex: number, elbowAngle: number): PrimaryMetric[] {
    return [
      { id: 'holdTime', label: 'Hold Duration', value: `${holdSec}s`, target: '≥ 5s' },
      { id: 'chestLift', label: 'Spine Extension', value: `${liftIndex}`, target: '≥ 10' },
      { id: 'elbowAngle', label: 'Elbow Support', value: `${elbowAngle}°`, target: '100°–160°' },
    ];
  }

  private getEmptyAngles(): JointAngles {
    return {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
    };
  }
}

// ==========================================
// 5. CHAIR POSE (Utkatasana)
// ==========================================
export const CHAIR_POSE_METADATA: ExerciseMetadata = {
  id: 'chairPose',
  name: 'Chair Pose (Utkatasana)',
  category: 'Yoga & Balance',
  description: 'Strengthens quadriceps, glutes, and shoulders while improving spinal posture.',
  instructions: [
    'Stand with feet together or hip-width apart.',
    'Inhale and bend knees as if sitting back into an imaginary chair.',
    'Extend arms straight overhead alongside ears.',
    'Keep weight in heels and chest open. Hold for 5 seconds.',
  ],
  requiredJoints: ['Hips', 'Knees', 'Ankles', 'Shoulders', 'Wrists'],
  iconName: 'Activity',
};

export class ChairPoseAnalyzer implements IExerciseAnalyzer {
  public id = 'chairPose' as const;
  public metadata = CHAIR_POSE_METADATA;

  private phase: MovementPhase = 'entering pose';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private poseHoldStartTime: number | null = null;
  private currentHoldDurationSec: number = 0;
  private holdCompleted: boolean = false;
  private prevKneeAngle: number | null = null;
  private minFormScoreToCountRep: number = 70;
  private overallFormScore: number = 100;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  public reset(): void {
    this.phase = 'entering pose';
    this.repCount = 0;
    this.repHistory = [];
    this.poseHoldStartTime = null;
    this.currentHoldDurationSec = 0;
    this.holdCompleted = false;
    this.prevKneeAngle = null;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'chairPose',
        exerciseName: 'Chair Pose',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'Step into camera frame showing full body.',
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const requiredJoints = [
      { idx: POSE_LANDMARKS.LEFT_HIP, name: 'Left Hip' },
      { idx: POSE_LANDMARKS.RIGHT_HIP, name: 'Right Hip' },
      { idx: POSE_LANDMARKS.LEFT_KNEE, name: 'Left Knee' },
      { idx: POSE_LANDMARKS.RIGHT_KNEE, name: 'Right Knee' },
      { idx: POSE_LANDMARKS.LEFT_ANKLE, name: 'Left Ankle' },
      { idx: POSE_LANDMARKS.RIGHT_ANKLE, name: 'Right Ankle' },
      { idx: POSE_LANDMARKS.LEFT_SHOULDER, name: 'Left Shoulder' },
      { idx: POSE_LANDMARKS.RIGHT_SHOULDER, name: 'Right Shoulder' },
    ];

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.4, 'Chair Pose');
    if (!visibilityCheck.isFullyVisible) {
      this.poseHoldStartTime = null;
      return {
        exerciseId: 'chairPose',
        exerciseName: 'Chair Pose',
        phase: 'entering pose',
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position body in frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
    const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
    const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];
    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];

    const rawLeftKnee = calculateAngle2D(leftHip, leftKnee, leftAnkle);
    const rawRightKnee = calculateAngle2D(rightHip, rightKnee, rightAnkle);

    const primaryKneeAngle = smoothValue((rawLeftKnee + rawRightKnee) / 2, this.prevKneeAngle, 0.3);
    this.prevKneeAngle = primaryKneeAngle;

    const isKneeBent = primaryKneeAngle >= 85 && primaryKneeAngle <= 140;
    const handsAboveShoulders = (leftWrist.y + rightWrist.y) / 2 < (leftShoulder.y + rightShoulder.y) / 2;
    const isStandingPosition = Math.abs(leftHip.y - leftShoulder.y) > 0.15;

    const activeIssues: FormIssueDetail[] = [];
    if (!isKneeBent) {
      activeIssues.push({
        id: 'SHALLOW_CHAIR_SIT',
        title: 'Sit Deeper',
        message: 'Bend knees and sit hips back into a squat posture.',
        severity: 'warning',
      });
    }
    if (!handsAboveShoulders) {
      activeIssues.push({
        id: 'ARMS_LOW_CHAIR',
        title: 'Raise Arms Overhead',
        message: 'Reach hands straight up alongside ears.',
        severity: 'warning',
      });
    }

    let realTimeFormScore = 100;
    if (!isKneeBent) {
      realTimeFormScore -= Math.min(30, Math.abs(primaryKneeAngle - 110) * 0.8);
    }
    if (!handsAboveShoulders) {
      realTimeFormScore -= 20;
    }
    if (!isStandingPosition) {
      realTimeFormScore -= 30;
    }
    realTimeFormScore = Math.max(20, Math.min(100, Math.round(realTimeFormScore)));

    const isValidChair = isKneeBent && handsAboveShoulders && isStandingPosition;
    const now = Date.now();
    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    if (isValidChair) {
      if (!this.poseHoldStartTime) {
        this.poseHoldStartTime = now;
      }
      this.currentHoldDurationSec = Math.floor((now - this.poseHoldStartTime) / 1000);

      if (this.holdCompleted) {
        this.phase = 'pose held';
      } else {
        this.phase = 'holding pose';

        if (this.currentHoldDurationSec >= 5) {
          if (realTimeFormScore >= this.minFormScoreToCountRep) {
            this.repCount += 1;
            this.holdCompleted = true;
            this.phase = 'pose held';

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: now,
              phase: 'pose held',
              totalScore: realTimeFormScore,
              issues: activeIssues.map((i) => i.id),
              feedback: activeIssues.length === 0 ? ['Strong Chair Pose hold!'] : activeIssues.map((i) => i.message),
              metricsSummary: {
                holdSeconds: 5,
                kneeBend: Math.round(primaryKneeAngle),
              },
            };
            this.repHistory.push(lastCompletedRep);
            const scores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
          } else {
            this.poseHoldStartTime = now;
            activeIssues.unshift({
              id: 'REJECTED_LOW_SCORE',
              title: 'Hold Rejected (Low Form)',
              message: `Form score (${realTimeFormScore}%) is below your required ${this.minFormScoreToCountRep}% threshold. Fix posture to count hold!`,
              severity: 'critical',
            });
          }
        }
      }
    } else {
      this.poseHoldStartTime = null;
      this.currentHoldDurationSec = 0;
      this.holdCompleted = false;
      this.phase = 'entering pose';
    }

    const primaryFeedback =
      activeIssues.length > 0
        ? activeIssues[0].message
        : this.holdCompleted
        ? `5s Chair Pose Hold Complete (#${this.repCount})! Stand upright to reset for next hold.`
        : isValidChair
        ? `Holding Chair Pose! (${this.currentHoldDurationSec}s / 5s target)`
        : 'Bend knees, sit hips back, and reach hands overhead.';

    return {
      exerciseId: 'chairPose',
      exerciseName: 'Chair Pose',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore: realTimeFormScore,
      activeIssues,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getMetrics(
        this.currentHoldDurationSec,
        Math.round(primaryKneeAngle),
        handsAboveShoulders ? 100 : 50
      ),
      lastCompletedRep,
      angles: {
        leftKneeAngle: Math.round(rawLeftKnee),
        rightKneeAngle: Math.round(rawRightKnee),
        primaryKneeAngle: Math.round(primaryKneeAngle),
        torsoLeanAngle: 0,
        kneeValgusScore: 100,
        hipHeightRelative: 0,
      },
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getMetrics(holdSec: number, kneeAngle: number, armScore: number): PrimaryMetric[] {
    return [
      { id: 'holdTime', label: 'Hold Duration', value: `${holdSec}s`, target: '≥ 5s' },
      { id: 'kneeBend', label: 'Knee Sit Angle', value: `${kneeAngle}°`, target: '90°–130°' },
      { id: 'armElevation', label: 'Overhead Reach', value: armScore === 100 ? 'High' : 'Low', target: 'High' },
    ];
  }

  private getEmptyAngles(): JointAngles {
    return {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
    };
  }
}

// ==========================================
// 6. TRIANGLE POSE (Trikonasana)
// ==========================================
export const TRIANGLE_POSE_METADATA: ExerciseMetadata = {
  id: 'trianglePose',
  name: 'Triangle Pose (Trikonasana)',
  category: 'Yoga & Balance',
  description: 'Lateral stretch expanding chest, lengthening hamstrings, and strengthening legs.',
  instructions: [
    'Stand with feet wide apart and arms extended wide to sides.',
    'Hinge laterally at your hip, reaching front hand down toward shin or foot.',
    'Extend top hand straight up toward ceiling in vertical alignment.',
    'Keep both legs straight and chest open. Hold for 5 seconds.',
  ],
  requiredJoints: ['Shoulders', 'Elbows', 'Hips', 'Knees', 'Ankles', 'Wrists'],
  iconName: 'Activity',
};

export class TrianglePoseAnalyzer implements IExerciseAnalyzer {
  public id = 'trianglePose' as const;
  public metadata = TRIANGLE_POSE_METADATA;

  private phase: MovementPhase = 'entering pose';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private poseHoldStartTime: number | null = null;
  private currentHoldDurationSec: number = 0;
  private holdCompleted: boolean = false;
  private minFormScoreToCountRep: number = 70;
  private overallFormScore: number = 100;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  public reset(): void {
    this.phase = 'entering pose';
    this.repCount = 0;
    this.repHistory = [];
    this.poseHoldStartTime = null;
    this.currentHoldDurationSec = 0;
    this.holdCompleted = false;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'trianglePose',
        exerciseName: 'Triangle Pose',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'Step into camera frame showing full body.',
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const requiredJoints = [
      { idx: POSE_LANDMARKS.LEFT_HIP, name: 'Left Hip' },
      { idx: POSE_LANDMARKS.RIGHT_HIP, name: 'Right Hip' },
      { idx: POSE_LANDMARKS.LEFT_KNEE, name: 'Left Knee' },
      { idx: POSE_LANDMARKS.RIGHT_KNEE, name: 'Right Knee' },
      { idx: POSE_LANDMARKS.LEFT_ANKLE, name: 'Left Ankle' },
      { idx: POSE_LANDMARKS.RIGHT_ANKLE, name: 'Right Ankle' },
      { idx: POSE_LANDMARKS.LEFT_WRIST, name: 'Left Wrist' },
      { idx: POSE_LANDMARKS.RIGHT_WRIST, name: 'Right Wrist' },
    ];

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.4, 'Triangle Pose');
    if (!visibilityCheck.isFullyVisible) {
      this.poseHoldStartTime = null;
      return {
        exerciseId: 'trianglePose',
        exerciseName: 'Triangle Pose',
        phase: 'entering pose',
        repCount: this.repCount,
        liveFormScore: 100,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position body in frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getMetrics(0, 0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
    const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
    const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];

    const leftKneeAngle = calculateAngle2D(leftHip, leftKnee, leftAnkle);
    const rightKneeAngle = calculateAngle2D(rightHip, rightKnee, rightAnkle);
    const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

    const legsStraight = avgKneeAngle >= 150;
    const wristVerticalSep = Math.abs(leftWrist.y - rightWrist.y);
    const isLateralHinge = wristVerticalSep > 0.25;
    const wideStance = Math.abs(leftAnkle.x - rightAnkle.x) >= 0.28;

    const activeIssues: FormIssueDetail[] = [];
    if (!wideStance) {
      activeIssues.push({
        id: 'NARROW_STANCE_TRIANGLE',
        title: 'Step Feet Wider',
        message: 'Step feet wide apart (~3 feet) to create a triangle base.',
        severity: 'warning',
      });
    }
    if (!legsStraight) {
      activeIssues.push({
        id: 'BENT_KNEES_TRIANGLE',
        title: 'Keep Both Legs Straight',
        message: 'Engage thighs and straighten both knees.',
        severity: 'warning',
      });
    }
    if (!isLateralHinge) {
      activeIssues.push({
        id: 'SHALLOW_SIDE_HINGE',
        title: 'Hinge at Hips',
        message: 'Reach lower hand down toward shin while reaching top hand high.',
        severity: 'warning',
      });
    }

    let realTimeFormScore = 100;
    if (!wideStance) realTimeFormScore -= 20;
    if (!legsStraight) {
      realTimeFormScore -= Math.min(25, (155 - avgKneeAngle) * 1.0);
    }
    if (!isLateralHinge) {
      realTimeFormScore -= 25;
    }
    realTimeFormScore = Math.max(20, Math.min(100, Math.round(realTimeFormScore)));

    const isValidTriangle = legsStraight && isLateralHinge && wideStance;
    const now = Date.now();
    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    if (isValidTriangle) {
      if (!this.poseHoldStartTime) {
        this.poseHoldStartTime = now;
      }
      this.currentHoldDurationSec = Math.floor((now - this.poseHoldStartTime) / 1000);

      if (this.holdCompleted) {
        this.phase = 'pose held';
      } else {
        this.phase = 'holding pose';

        if (this.currentHoldDurationSec >= 5) {
          if (realTimeFormScore >= this.minFormScoreToCountRep) {
            this.repCount += 1;
            this.holdCompleted = true;
            this.phase = 'pose held';

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: now,
              phase: 'pose held',
              totalScore: realTimeFormScore,
              issues: activeIssues.map((i) => i.id),
              feedback: activeIssues.length === 0 ? ['Perfect Triangle Pose hold!'] : activeIssues.map((i) => i.message),
              metricsSummary: {
                holdSeconds: 5,
                kneeAngle: Math.round(avgKneeAngle),
              },
            };
            this.repHistory.push(lastCompletedRep);
            const scores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
          } else {
            this.poseHoldStartTime = now;
            activeIssues.unshift({
              id: 'REJECTED_LOW_SCORE',
              title: 'Hold Rejected (Low Form)',
              message: `Form score (${realTimeFormScore}%) is below your required ${this.minFormScoreToCountRep}% threshold. Fix posture to count hold!`,
              severity: 'critical',
            });
          }
        }
      }
    } else {
      this.poseHoldStartTime = null;
      this.currentHoldDurationSec = 0;
      this.holdCompleted = false;
      this.phase = 'entering pose';
    }

    const primaryFeedback =
      activeIssues.length > 0
        ? activeIssues[0].message
        : this.holdCompleted
        ? `5s Triangle Pose Hold Complete (#${this.repCount})! Stand upright to reset for next hold.`
        : isValidTriangle
        ? `Holding Triangle Pose! (${this.currentHoldDurationSec}s / 5s target)`
        : 'Wide stance, hinge laterally at hip, and stack arms vertically.';

    return {
      exerciseId: 'trianglePose',
      exerciseName: 'Triangle Pose',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore: realTimeFormScore,
      activeIssues,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getMetrics(
        this.currentHoldDurationSec,
        Math.round(avgKneeAngle),
        Math.round(wristVerticalSep * 100)
      ),
      lastCompletedRep,
      angles: {
        leftKneeAngle: Math.round(leftKneeAngle),
        rightKneeAngle: Math.round(rightKneeAngle),
        primaryKneeAngle: Math.round(avgKneeAngle),
        torsoLeanAngle: Math.round(wristVerticalSep * 100),
        kneeValgusScore: 100,
        hipHeightRelative: 0,
      },
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getMetrics(holdSec: number, kneeAngle: number, armStack: number): PrimaryMetric[] {
    return [
      { id: 'holdTime', label: 'Hold Duration', value: `${holdSec}s`, target: '≥ 5s' },
      { id: 'legExtension', label: 'Leg Straightness', value: `${kneeAngle}°`, target: '≥ 155°' },
      { id: 'armStack', label: 'Arm Vertical Stack', value: `${armStack}`, target: '≥ 25' },
    ];
  }

  private getEmptyAngles(): JointAngles {
    return {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
    };
  }
}
