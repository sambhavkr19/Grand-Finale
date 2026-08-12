import { useState, useMemo } from 'react';
import { Activity, ShieldAlert, Sparkles, Sliders, Dumbbell } from 'lucide-react';
import { exerciseRegistry, ALL_EXERCISES } from './exercises/exerciseRegistry';
import { ExerciseAnalysisResult, ExerciseId, ExerciseMetadata } from './exercises/types';
import { CameraView } from './components/CameraView';
import { WorkoutMetrics } from './components/WorkoutMetrics';
import { FeedbackPanel } from './components/FeedbackPanel';
import { ThresholdsModal } from './components/ThresholdsModal';
import { DEFAULT_SQUAT_THRESHOLDS, SquatThresholds } from './config/thresholds';
import { audioService } from './utils/audio';

export default function App() {
  const [activeExerciseId, setActiveExerciseId] = useState<ExerciseId>('squat');
  const [thresholds, setThresholds] = useState<SquatThresholds>(DEFAULT_SQUAT_THRESHOLDS);
  const [isThresholdsOpen, setIsThresholdsOpen] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Active exercise analyzer instance from exerciseRegistry
  const activeAnalyzer = useMemo(() => {
    const analyzer = exerciseRegistry.getAnalyzer(activeExerciseId);
    if (activeExerciseId === 'squat' && analyzer.updateThresholds) {
      analyzer.updateThresholds(thresholds);
    }
    return analyzer;
  }, [activeExerciseId, thresholds]);

  const activeMetadata: ExerciseMetadata = activeAnalyzer.metadata;

  // Live analysis frame state
  const [analysisResult, setAnalysisResult] = useState<ExerciseAnalysisResult>({
    exerciseId: activeExerciseId,
    exerciseName: activeMetadata.name,
    phase: 'standing',
    repCount: 0,
    liveFormScore: null,
    activeIssues: [],
    primaryFeedback: 'Click "Start Camera" to begin real-time pose analysis.',
    bodyVisible: false,
    primaryMetrics: [
      { id: '1', label: 'Primary Joint', value: '--' },
      { id: '2', label: 'Posture Line', value: '--' },
      { id: '3', label: 'Alignment', value: '--' },
    ],
    angles: {
      leftKneeAngle: 0,
      rightKneeAngle: 0,
      primaryKneeAngle: 0,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
    },
  });

  const handleSelectExercise = (newExerciseId: ExerciseId) => {
    if (newExerciseId === activeExerciseId) return;

    setActiveExerciseId(newExerciseId);
    const newAnalyzer = exerciseRegistry.getAnalyzer(newExerciseId);
    newAnalyzer.reset();

    setAnalysisResult({
      exerciseId: newExerciseId,
      exerciseName: newAnalyzer.metadata.name,
      phase: newExerciseId === 'pushup' ? 'top' : newExerciseId === 'bicepCurl' ? 'arm extended' : newExerciseId === 'shoulderPress' ? 'starting position' : 'standing',
      repCount: 0,
      liveFormScore: null,
      activeIssues: [],
      primaryFeedback: `Switched to ${newAnalyzer.metadata.name}. Get into starting position.`,
      bodyVisible: false,
      primaryMetrics: [
        { id: '1', label: 'Primary Joint', value: '--' },
        { id: '2', label: 'Posture Line', value: '--' },
        { id: '3', label: 'Alignment', value: '--' },
      ],
      angles: {
        leftKneeAngle: 0,
        rightKneeAngle: 0,
        primaryKneeAngle: 0,
        torsoLeanAngle: 0,
        kneeValgusScore: 100,
        hipHeightRelative: 0,
      },
    });
  };

  const handleSaveThresholds = (updated: SquatThresholds) => {
    setThresholds(updated);
    if (activeAnalyzer.updateThresholds) {
      activeAnalyzer.updateThresholds(updated);
    }
  };

  const handleResetSession = () => {
    activeAnalyzer.reset();
    setAnalysisResult((prev) => ({
      ...prev,
      repCount: 0,
      liveFormScore: null,
      activeIssues: [],
      primaryFeedback: 'Session reset. Ready for next set.',
    }));
  };

  const toggleMute = () => {
    const muted = audioService.toggleMute();
    setIsMuted(muted);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans antialiased selection:bg-emerald-500 selection:text-slate-950">
      {/* Top Navigation Header */}
      <header className="border-b border-slate-800/80 bg-slate-900/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-sky-500 p-0.5 shadow-lg shadow-emerald-500/20">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center text-emerald-400">
                <Activity className="w-5 h-5" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black tracking-tight text-white">AI Posture Coach</h1>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Multi-Exercise AI Movement Framework &amp; Rep Tracker
              </p>
            </div>
          </div>

          {/* Quick Exercise Selector Buttons */}
          <div className="hidden lg:flex items-center gap-1.5 bg-slate-950/80 p-1.5 rounded-2xl border border-slate-800">
            {ALL_EXERCISES.map((ex) => {
              const isSelected = ex.id === activeExerciseId;
              return (
                <button
                  key={ex.id}
                  onClick={() => handleSelectExercise(ex.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Dumbbell className="w-3.5 h-3.5" />
                  <span>{ex.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsThresholdsOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors border border-slate-700/60"
            >
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Tuning</span>
            </button>

            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Shared MediaPipe Pose Pipeline</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Live Camera Feed */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          <div className="w-full aspect-[4/3] sm:aspect-[16/10] min-h-[420px]">
            <CameraView
              key={activeExerciseId}
              analyzer={activeAnalyzer}
              onAnalysisUpdate={setAnalysisResult}
              isMuted={isMuted}
            />
          </div>

          {/* Feature Badge Cards */}
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-slate-400">
              <span className="font-bold text-slate-200 block mb-0.5">1. Single Pose Pipeline</span>
              One shared MediaPipe instance for all 5 exercises.
            </div>
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-slate-400">
              <span className="font-bold text-slate-200 block mb-0.5">2. Specialized Rules</span>
              Exercise-specific angle math &amp; state machines.
            </div>
            <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-slate-400">
              <span className="font-bold text-slate-200 block mb-0.5">3. Zero Double Count</span>
              Stateful phase validation per repetition.
            </div>
          </div>
        </section>

        {/* Right Column: Real-Time Metrics & Feedback Panels */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          <WorkoutMetrics
            exerciseMetadata={activeMetadata}
            allExercises={ALL_EXERCISES}
            onSelectExercise={handleSelectExercise}
            repCount={analysisResult.repCount}
            liveFormScore={analysisResult.liveFormScore}
            phase={analysisResult.phase}
            activeIssues={analysisResult.activeIssues}
            primaryMetrics={analysisResult.primaryMetrics}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            onOpenThresholds={() => setIsThresholdsOpen(true)}
          />

          <FeedbackPanel
            primaryFeedback={analysisResult.primaryFeedback}
            activeIssues={analysisResult.activeIssues}
            repHistory={activeAnalyzer.getRepHistory()}
            onResetSession={handleResetSession}
            exerciseName={activeMetadata.name}
            instructions={activeMetadata.instructions}
            liveFormScore={analysisResult.liveFormScore}
          />
        </section>
      </main>

      {/* Footer Disclaimer */}
      <footer className="border-t border-slate-800/80 bg-slate-950/80 py-4 px-4 text-center text-slate-500 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-slate-400">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>AI Posture Coach is designed for fitness guidance and posture feedback. Does NOT provide medical diagnosis or injury prevention advice.</span>
          </div>
          <div>© {new Date().getFullYear()} AI Posture Coach</div>
        </div>
      </footer>

      {/* Threshold Config Modal */}
      <ThresholdsModal
        isOpen={isThresholdsOpen}
        onClose={() => setIsThresholdsOpen(false)}
        currentThresholds={thresholds}
        onSaveThresholds={handleSaveThresholds}
      />
    </div>
  );
}
