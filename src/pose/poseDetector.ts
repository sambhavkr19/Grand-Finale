import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { Landmark } from '../exercises/types';

export interface PoseDetectorOptions {
  onResults?: (landmarks: Landmark[] | null, timestampMs: number) => void;
  onError?: (error: Error) => void;
}

export class PoseDetectorService {
  private poseLandmarker: PoseLandmarker | null = null;
  private isInitializing = false;
  private isReady = false;

  async initialize(): Promise<boolean> {
    if (this.isReady && this.poseLandmarker) return true;
    if (this.isInitializing) return false;

    this.isInitializing = true;

    try {
      // Load vision WASM module from JSDelivr CDN matching current version
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
      );

      const modelAssetPath =
        'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

      // Attempt initialization with GPU delegate first
      try {
        this.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch (gpuError) {
        console.warn('MediaPipe GPU initialization failed, falling back to CPU:', gpuError);
        this.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }

      this.isReady = true;
      this.isInitializing = false;
      return true;
    } catch (error) {
      this.isInitializing = false;
      this.isReady = false;
      console.error('Failed to initialize PoseLandmarker:', error);
      throw error;
    }
  }

  private lastTimestampMs = -1;

  detectForVideo(videoElement: HTMLVideoElement, timestampMs: number): Landmark[] | null {
    if (!this.poseLandmarker || !this.isReady) return null;
    if (videoElement.readyState < 2) return null; // Ensure video metadata and frames are ready

    try {
      let ts = Math.round(timestampMs);
      if (ts <= this.lastTimestampMs) {
        ts = this.lastTimestampMs + 1;
      }
      this.lastTimestampMs = ts;

      const result = this.poseLandmarker.detectForVideo(videoElement, ts);
      if (result.landmarks && result.landmarks.length > 0) {
        return result.landmarks[0] as Landmark[];
      }
      return null;
    } catch (err) {
      console.warn('Pose estimation frame detection error:', err);
      return null;
    }
  }

  getIsReady(): boolean {
    return this.isReady;
  }

  close(): void {
    if (this.poseLandmarker) {
      this.poseLandmarker.close();
      this.poseLandmarker = null;
    }
    this.isReady = false;
  }
}

export const poseDetectorService = new PoseDetectorService();
