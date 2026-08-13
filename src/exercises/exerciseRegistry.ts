import { BicepCurlAnalyzer, BICEP_CURL_METADATA } from './bicepCurl/bicepCurlDetector';
import { LungeAnalyzer, LUNGE_METADATA } from './lunge/lungeDetector';
import { PushupAnalyzer, PUSHUP_METADATA } from './pushup/pushupDetector';
import { ShoulderPressAnalyzer, SHOULDER_PRESS_METADATA } from './shoulderPress/shoulderPressDetector';
import { SquatAnalyzer, SQUAT_METADATA } from './squat/squatDetector';
import {
  ChairPoseAnalyzer,
  CHAIR_POSE_METADATA,
  CobraPoseAnalyzer,
  COBRA_POSE_METADATA,
  DownwardDogAnalyzer,
  DOWNWARD_DOG_METADATA,
  TreePoseAnalyzer,
  TREE_POSE_METADATA,
  TrianglePoseAnalyzer,
  TRIANGLE_POSE_METADATA,
  Warrior2Analyzer,
  WARRIOR2_METADATA,
} from './yoga/yogaDetectors';
import { ExerciseId, ExerciseMetadata, IExerciseAnalyzer } from './types';

export const ALL_EXERCISES: ExerciseMetadata[] = [
  SQUAT_METADATA,
  PUSHUP_METADATA,
  BICEP_CURL_METADATA,
  LUNGE_METADATA,
  SHOULDER_PRESS_METADATA,
  TREE_POSE_METADATA,
  WARRIOR2_METADATA,
  DOWNWARD_DOG_METADATA,
  COBRA_POSE_METADATA,
  CHAIR_POSE_METADATA,
  TRIANGLE_POSE_METADATA,
];

class ExerciseRegistry {
  private analyzers: Map<ExerciseId, IExerciseAnalyzer> = new Map();

  constructor() {
    this.analyzers.set('squat', new SquatAnalyzer());
    this.analyzers.set('pushup', new PushupAnalyzer());
    this.analyzers.set('bicepCurl', new BicepCurlAnalyzer());
    this.analyzers.set('lunge', new LungeAnalyzer());
    this.analyzers.set('shoulderPress', new ShoulderPressAnalyzer());
    this.analyzers.set('treePose', new TreePoseAnalyzer());
    this.analyzers.set('warrior2', new Warrior2Analyzer());
    this.analyzers.set('downwardDog', new DownwardDogAnalyzer());
    this.analyzers.set('cobraPose', new CobraPoseAnalyzer());
    this.analyzers.set('chairPose', new ChairPoseAnalyzer());
    this.analyzers.set('trianglePose', new TrianglePoseAnalyzer());
  }

  public getAnalyzer(id: ExerciseId): IExerciseAnalyzer {
    const analyzer = this.analyzers.get(id);
    if (!analyzer) {
      throw new Error(`Exercise analyzer for '${id}' not found.`);
    }
    return analyzer;
  }

  public getAllMetadata(): ExerciseMetadata[] {
    return ALL_EXERCISES;
  }
}

export const exerciseRegistry = new ExerciseRegistry();
