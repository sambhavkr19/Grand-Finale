import { BicepCurlAnalyzer, BICEP_CURL_METADATA } from './bicepCurl/bicepCurlDetector';
import { LungeAnalyzer, LUNGE_METADATA } from './lunge/lungeDetector';
import { PushupAnalyzer, PUSHUP_METADATA } from './pushup/pushupDetector';
import { ShoulderPressAnalyzer, SHOULDER_PRESS_METADATA } from './shoulderPress/shoulderPressDetector';
import { SquatAnalyzer, SQUAT_METADATA } from './squat/squatDetector';
import { ExerciseId, ExerciseMetadata, IExerciseAnalyzer } from './types';

export const ALL_EXERCISES: ExerciseMetadata[] = [
  SQUAT_METADATA,
  PUSHUP_METADATA,
  BICEP_CURL_METADATA,
  LUNGE_METADATA,
  SHOULDER_PRESS_METADATA,
];

class ExerciseRegistry {
  private analyzers: Map<ExerciseId, IExerciseAnalyzer> = new Map();

  constructor() {
    this.analyzers.set('squat', new SquatAnalyzer());
    this.analyzers.set('pushup', new PushupAnalyzer());
    this.analyzers.set('bicepCurl', new BicepCurlAnalyzer());
    this.analyzers.set('lunge', new LungeAnalyzer());
    this.analyzers.set('shoulderPress', new ShoulderPressAnalyzer());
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
