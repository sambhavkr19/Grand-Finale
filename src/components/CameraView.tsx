import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, CameraOff, RefreshCw, FlipHorizontal, AlertCircle, Sparkles, Mic, MicOff, Navigation } from 'lucide-react';
import { poseDetectorService } from '../pose/poseDetector';
import { ExerciseAnalysisResult, IExerciseAnalyzer, JointAngles, Landmark, MovementPhase } from '../exercises/types';
import { PoseOverlay } from './PoseOverlay';
import { audioService, VoiceCoachStatus } from '../utils/audio';

interface CameraViewProps {
  analyzer: IExerciseAnalyzer;
  onAnalysisUpdate: (result: ExerciseAnalysisResult) => void;
  isMuted: boolean;
}

export const CameraView: React.FC<CameraViewProps> = ({
  analyzer,
  onAnalysisUpdate,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isCameraStarted, setIsCameraStarted] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isMirrored, setIsMirrored] = useState<boolean>(true);

  // Active pose frame data
  const [landmarks, setLandmarks] = useState<Landmark[] | null>(null);
  const [angles, setAngles] = useState<JointAngles>({
    leftKneeAngle: 0,
    rightKneeAngle: 0,
    primaryKneeAngle: 0,
    torsoLeanAngle: 0,
    kneeValgusScore: 100,
    hipHeightRelative: 0,
  });
  const [phase, setPhase] = useState<MovementPhase>('standing');
  const [activeIssues, setActiveIssues] = useState<string[]>([]);
  const [bodyErrorMessage, setBodyErrorMessage] = useState<string | null>(null);

  // Voice Assistant state
  const [voiceCoachStatus, setVoiceCoachStatus] = useState<VoiceCoachStatus>({
    isSpeaking: false,
    lastSpokenText: null,
    voiceEnabled: true,
  });

  // Container Dimensions for overlay alignment
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 640,
    height: 480,
  });

  const animFrameIdRef = useRef<number | null>(null);
  const prevRepCountRef = useRef<number>(0);

  // Subscribe to Voice Coach Status
  useEffect(() => {
    const unsubscribe = audioService.subscribeVoice((status) => {
      setVoiceCoachStatus(status);
    });
    return unsubscribe;
  }, []);

  // Sync container size dynamically
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect) {
          setDimensions({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Frame Processing Animation Loop
  const processFrame = useCallback(() => {
    const video = videoRef.current;
    if (video && video.readyState >= 2 && poseDetectorService.getIsReady()) {
      const timestamp = performance.now();
      const detectedLandmarks = poseDetectorService.detectForVideo(video, timestamp);

      setLandmarks(detectedLandmarks);

      // Pass landmarks to active exercise analyzer
      const result = analyzer.analyzeFrame(detectedLandmarks);

      setAngles(result.angles);
      setPhase(result.phase);
      setActiveIssues(result.activeIssues.map((i) => i.id));
      setBodyErrorMessage(result.bodyVisible ? null : result.visibilityError || null);

      // 1. Rep completed voice alert
      if (result.repCount > prevRepCountRef.current) {
        prevRepCountRef.current = result.repCount;
        audioService.playRepSuccessSound();
        audioService.speakGuidance(`Rep ${result.repCount} complete. Good form!`, true, 1800);
      } else if (result.activeIssues.length > 0 && !result.activeIssues.some((i) => i.id === 'GOOD_FORM')) {
        // 2. Posture deteriorating voice alert (Google Maps turn-by-turn guidance style)
        const primaryIssue = result.activeIssues[0];
        const adviceMessage = primaryIssue.message || result.primaryFeedback;
        
        audioService.playWarningSound();
        audioService.speakGuidance(`Posture deteriorating! ${adviceMessage}`, false, 3600);
      }

      // Bubble up analysis result to parent App component
      onAnalysisUpdate(result);
    }

    animFrameIdRef.current = requestAnimationFrame(processFrame);
  }, [analyzer, onAnalysisUpdate]);

  const startCamera = async () => {
    setIsLoading(true);
    setCameraError(null);

    try {
      // 1. Initialize MediaPipe PoseLandmarker model
      await poseDetectorService.initialize();

      // 2. Request webcam access
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setIsCameraStarted(true);
      setIsLoading(false);

      // Announce voice coach active on camera start
      audioService.speakGuidance(`AI Voice Coach active for ${analyzer.metadata.name}. Get into starting position.`, true, 1000);

      // Start processing loop
      animFrameIdRef.current = requestAnimationFrame(processFrame);
    } catch (err: unknown) {
      setIsLoading(false);
      setIsCameraStarted(false);
      console.error('Camera initialization error:', err);

      const error = err as Error;
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setCameraError('Webcam permission denied. Please allow camera access in browser settings and try again.');
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        setCameraError('No webcam device found on your system.');
      } else {
        setCameraError(`Failed to access camera: ${error.message || 'Unknown error'}`);
      }
    }
  };

  const stopCamera = () => {
    if (animFrameIdRef.current) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }

    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }

    setIsCameraStarted(false);
    setLandmarks(null);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const toggleVoiceCoach = () => {
    const enabled = audioService.toggleVoice();
    if (enabled) {
      audioService.speakGuidance('AI Voice Assistant enabled.', true, 500);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[440px] bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden flex flex-col items-center justify-center shadow-2xl group"
    >
      {/* Video Feed */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`w-full h-full object-cover ${
          isMirrored ? 'scale-x-[-1]' : ''
        } ${!isCameraStarted ? 'hidden' : 'block'}`}
      />

      {/* Skeleton Overlay */}
      {isCameraStarted && (
        <PoseOverlay
          landmarks={landmarks}
          angles={angles}
          phase={phase}
          issues={activeIssues}
          width={dimensions.width}
          height={dimensions.height}
          isMirrored={isMirrored}
        />
      )}

      {/* Landing / Camera Off UI */}
      {!isCameraStarted && (
        <div className="flex flex-col items-center justify-center p-8 text-center max-w-md z-10">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-6 shadow-lg shadow-emerald-500/10">
            <Camera className="w-8 h-8" />
          </div>

          <h2 className="text-2xl font-black text-white tracking-tight mb-2">
            Real-Time {analyzer.metadata.name} Form Analysis
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed mb-6">
            Position your camera so your body is clearly visible in the frame. Includes Google Maps style voice navigation posture guidance.
          </p>

          {cameraError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs flex items-start gap-2.5 text-left">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>{cameraError}</div>
            </div>
          )}

          <button
            onClick={startCamera}
            disabled={isLoading}
            className="w-full py-3.5 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-sm tracking-wide shadow-xl shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Initializing AI Model &amp; Camera...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Start Camera
              </>
            )}
          </button>
        </div>
      )}

      {/* Camera Running Controls & Badges */}
      {isCameraStarted && (
        <>
          {/* Top Left Status Badge */}
          <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 backdrop-blur-md border border-slate-700/80 text-xs font-bold text-emerald-400 shadow-md">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              LIVE FEED • {analyzer.metadata.name.toUpperCase()}
            </span>
          </div>

          {/* Top Center: Google Maps Style Voice Navigation Banner Overlay */}
          {voiceCoachStatus.lastSpokenText && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 w-[90%] max-w-md bg-gradient-to-r from-sky-950/95 via-slate-900/95 to-indigo-950/95 backdrop-blur-md border border-sky-500/50 p-2.5 rounded-2xl shadow-2xl flex items-center gap-3 transition-all">
              <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-400 shrink-0">
                <Navigation className={`w-4 h-4 ${voiceCoachStatus.isSpeaking ? 'animate-spin' : ''}`} />
              </div>
              <div className="flex-1 min-w-0 text-left">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full bg-sky-400 ${voiceCoachStatus.isSpeaking ? 'animate-ping' : ''}`}></span>
                  AI Voice Assistant Guidance
                </div>
                <div className="text-xs font-bold text-white truncate mt-0.5">
                  "{voiceCoachStatus.lastSpokenText}"
                </div>
              </div>
            </div>
          )}

          {/* Top Right Controls */}
          <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
            <button
              onClick={toggleVoiceCoach}
              className={`p-2 rounded-xl backdrop-blur-md border shadow-md transition-all ${
                voiceCoachStatus.voiceEnabled
                  ? 'bg-sky-950/80 hover:bg-sky-900 text-sky-300 border-sky-700/80'
                  : 'bg-slate-900/80 hover:bg-slate-800 text-slate-500 border-slate-700/80'
              }`}
              title={voiceCoachStatus.voiceEnabled ? 'Mute AI Voice Assistant' : 'Enable AI Voice Assistant'}
            >
              {voiceCoachStatus.voiceEnabled ? <Mic className="w-4 h-4 text-sky-400 animate-pulse" /> : <MicOff className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setIsMirrored(!isMirrored)}
              className="p-2 rounded-xl bg-slate-900/80 backdrop-blur-md hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 shadow-md transition-all"
              title="Flip Camera View"
            >
              <FlipHorizontal className="w-4 h-4" />
            </button>
            <button
              onClick={stopCamera}
              className="p-2 rounded-xl bg-rose-950/80 backdrop-blur-md hover:bg-rose-900 text-rose-300 border border-rose-800/80 shadow-md transition-all"
              title="Stop Camera"
            >
              <CameraOff className="w-4 h-4" />
            </button>
          </div>

          {/* Body Visibility Warning Overlay Banner */}
          {bodyErrorMessage && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 w-[90%] max-w-md bg-amber-950/90 backdrop-blur-md border border-amber-500/80 p-3 rounded-xl text-amber-200 text-xs font-bold flex items-center justify-center gap-2 shadow-2xl text-center animate-bounce">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{bodyErrorMessage}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
};

