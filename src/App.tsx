import { useState, useMemo } from 'react';
import {
  Activity,
  ShieldAlert,
  Sliders,
  Dumbbell,
  Dna,
  Camera,
  Layers,
  Cpu,
  CheckCircle2,
  Zap,
} from 'lucide-react';
import { exerciseRegistry, ALL_EXERCISES } from './exercises/exerciseRegistry';
import { ExerciseAnalysisResult, ExerciseId, ExerciseMetadata } from './exercises/types';
import { CameraView } from './components/CameraView';
import { WorkoutMetrics } from './components/WorkoutMetrics';
import { FeedbackPanel } from './components/FeedbackPanel';
import { PersonalMovementDNA } from './components/PersonalMovementDNA';
import { ThresholdsModal } from './components/ThresholdsModal';
import { DEFAULT_SQUAT_THRESHOLDS, SquatThresholds } from './config/thresholds';
import { audioService } from './utils/audio';
import { sessionStorage } from './utils/sessionStorage';

export default function App() {
  const [activeTab, setActiveTab] = useState<'workout' | 'dna'>('workout');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | 'Strength' | 'Yoga'>('ALL');
  const [activeExerciseId, setActiveExerciseId] = useState<ExerciseId>('squat');
  const [thresholds, setThresholds] = useState<SquatThresholds>(DEFAULT_SQUAT_THRESHOLDS);
  const [isThresholdsOpen, setIsThresholdsOpen] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [dnaRefreshKey, setDnaRefreshKey] = useState<number>(0);

  // Active exercise analyzer instance from exerciseRegistry
  const activeAnalyzer = useMemo(() => {
    const analyzer = exerciseRegistry.getAnalyzer(activeExerciseId);
    if (activeExerciseId === 'squat' && analyzer.updateThresholds) {
      analyzer.updateThresholds(thresholds);
    }
    return analyzer;
  }, [activeExerciseId, thresholds]);

  const activeMetadata: ExerciseMetadata = activeAnalyzer.metadata;

  // Filter exercises by selected category
  const filteredExercises = useMemo(() => {
    if (selectedCategory === 'Strength') {
      return ALL_EXERCISES.filter((ex) => ex.category !== 'Yoga & Balance');
    }
    if (selectedCategory === 'Yoga') {
      return ALL_EXERCISES.filter((ex) => ex.category === 'Yoga & Balance');
    }
    return ALL_EXERCISES;
  }, [selectedCategory]);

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
    if (newAnalyzer.updateThresholds) {
      newAnalyzer.updateThresholds(thresholds);
    }

    setAnalysisResult({
      exerciseId: newExerciseId,
      exerciseName: newAnalyzer.metadata.name,
      phase:
        newExerciseId === 'pushup'
          ? 'top'
          : newExerciseId === 'bicepCurl'
          ? 'arm extended'
          : newExerciseId === 'shoulderPress'
          ? 'starting position'
          : newExerciseId.includes('Pose') || newExerciseId === 'warrior2' || newExerciseId === 'downwardDog'
          ? 'entering pose'
          : 'standing',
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

  const handleSaveCurrentSession = () => {
    const repHistory = activeAnalyzer.getRepHistory();
    if (repHistory.length === 0) return;
    sessionStorage.saveSession(activeExerciseId, activeMetadata.name, repHistory);
    activeAnalyzer.reset();
    setAnalysisResult((prev) => ({
      ...prev,
      repCount: 0,
      liveFormScore: null,
      activeIssues: [],
      primaryFeedback: 'Workout set saved to Movement DNA history! Ready for next set.',
    }));
    setDnaRefreshKey((prev) => prev + 1);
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans antialiased selection:bg-emerald-500 selection:text-slate-950 bg-grid-pattern relative">
      <div className="absolute inset-0 bg-radial-glow pointer-events-none"></div>

      {/* Top Main Enterprise Header */}
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Brand Logo & Tagline */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-600 p-0.5 shadow-lg shadow-emerald-500/20 flex items-center justify-center">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center text-emerald-400">
                <Zap className="w-5 h-5" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black tracking-wider uppercase text-white font-mono">
                  KINETIC<span className="text-sky-400 font-extrabold">.VISION</span>
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  ENTERPRISE AI
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block font-medium">
                Real-Time Computer Vision Posture Engine &amp; Movement Analytics
              </p>
            </div>
          </div>

          {/* Engine Status & Control Actions */}
          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs font-mono text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span className="font-bold text-emerald-400">VISION ENGINE ONLINE</span>
              <span className="text-slate-500">|</span>
              <span className="text-slate-400">MediaPipe 30 FPS</span>
            </div>

            <button
              onClick={() => setIsThresholdsOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-300 hover:text-white transition-all border border-slate-800 shadow-sm cursor-pointer"
              title="Tune Pose Detection Thresholds"
            >
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Sensors Tuning</span>
            </button>
          </div>
        </div>
      </header>

      {/* Top Feature Switcher & Exercise Category Navigation */}
      <div className="border-b border-slate-800/80 bg-slate-900/80 backdrop-blur-xl sticky top-16 z-30 shadow-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Main Workspace Mode Segmented Control */}
          <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800/90 shrink-0">
            <button
              onClick={() => setActiveTab('workout')}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold tracking-wider uppercase transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'workout'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-md shadow-emerald-500/25 font-black'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Live Studio</span>
            </button>

            <button
              onClick={() => setActiveTab('dna')}
              className={`px-4 py-2 rounded-lg text-xs font-extrabold tracking-wider uppercase transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'dna'
                  ? 'bg-gradient-to-r from-sky-400 to-indigo-500 text-slate-950 shadow-md shadow-sky-500/25 font-black'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Dna className="w-4 h-4" />
              <span>Movement DNA</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-950 text-sky-300 border border-sky-800 hidden sm:inline-block">
                Day-By-Day
              </span>
            </button>
          </div>

          {/* Exercise Filter Category Segmented Buttons */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800/80 text-xs font-bold text-slate-400 mr-1">
              <button
                onClick={() => setSelectedCategory('ALL')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'hover:text-slate-200'
                }`}
              >
                All ({ALL_EXERCISES.length})
              </button>
              <button
                onClick={() => setSelectedCategory('Strength')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  selectedCategory === 'Strength'
                    ? 'bg-slate-800 text-emerald-400 shadow-sm'
                    : 'hover:text-slate-200'
                }`}
              >
                Strength (5)
              </button>
              <button
                onClick={() => setSelectedCategory('Yoga')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  selectedCategory === 'Yoga'
                    ? 'bg-slate-800 text-sky-400 shadow-sm'
                    : 'hover:text-slate-200'
                }`}
              >
                Yoga &amp; Balance (6)
              </button>
            </div>

            {/* Quick Exercise Switcher Scrollable Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 max-w-full">
              {filteredExercises.map((ex) => {
                const isSelected = ex.id === activeExerciseId;
                const isYoga = ex.category === 'Yoga & Balance';
                return (
                  <button
                    key={ex.id}
                    onClick={() => {
                      handleSelectExercise(ex.id);
                      if (activeTab !== 'workout') setActiveTab('workout');
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      isSelected
                        ? isYoga
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-500/60 shadow-md shadow-sky-500/10'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/60 shadow-md shadow-emerald-500/10'
                        : 'text-slate-400 hover:text-white bg-slate-950/80 border border-slate-800/80 hover:bg-slate-900'
                    }`}
                  >
                    <Dumbbell className={`w-3.5 h-3.5 ${isYoga ? 'text-sky-400' : 'text-emerald-400'}`} />
                    <span>{ex.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'dna' ? (
          <div className="flex flex-col gap-6">
            {/* Action Switch Bar */}
            <div className="flex flex-wrap items-center justify-between bg-slate-900/80 p-4 rounded-2xl border border-slate-800 text-xs gap-3 shadow-xl backdrop-blur-md">
              <div className="flex items-center gap-3 text-slate-300">
                <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400">
                  <Dna className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-extrabold text-white text-sm">Personal Movement DNA Analytics</div>
                  <div className="text-slate-400">Historical performance trends, stability score index, &amp; session logs</div>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('workout')}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs transition-all shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/30 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Switch to Live Studio</span>
              </button>
            </div>

            <PersonalMovementDNA
              key={dnaRefreshKey}
              currentExerciseId={activeExerciseId}
              currentExerciseName={activeMetadata.name}
              currentRepHistory={activeAnalyzer.getRepHistory()}
              onResetCurrentSession={handleResetSession}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: AI Camera HUD Viewport */}
            <section className="lg:col-span-7 flex flex-col gap-4">
              <div className="w-full aspect-[4/3] sm:aspect-[16/10] min-h-[440px]">
                <CameraView
                  key={activeExerciseId}
                  analyzer={activeAnalyzer}
                  onAnalysisUpdate={setAnalysisResult}
                  isMuted={isMuted}
                />
              </div>

              {/* Enterprise System Specs Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-900/70 backdrop-blur-md border border-slate-800 text-slate-400">
                  <div className="flex items-center gap-1.5 font-extrabold text-slate-200 mb-1">
                    <Cpu className="w-4 h-4 text-emerald-400" />
                    <span>On-Device Vision</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-normal">
                    MediaPipe 33 keypoint 3D skeleton pose tracking running locally in browser.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-900/70 backdrop-blur-md border border-slate-800 text-slate-400">
                  <div className="flex items-center gap-1.5 font-extrabold text-slate-200 mb-1">
                    <Layers className="w-4 h-4 text-sky-400" />
                    <span>Stateful Validation</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-normal">
                    Real-time angular state machine preventing double-counting or partial reps.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-900/70 backdrop-blur-md border border-slate-800 text-slate-400">
                  <div className="flex items-center gap-1.5 font-extrabold text-slate-200 mb-1">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                    <span>Voice Coach AI</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-normal">
                    Google Maps style turn-by-turn auditory alerts as form deteriorates.
                  </p>
                </div>
              </div>
            </section>

            {/* Right Column: Real-Time Metrics & AI Feedback Panels */}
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
                onSaveSession={handleSaveCurrentSession}
                exerciseName={activeMetadata.name}
                instructions={activeMetadata.instructions}
                liveFormScore={analysisResult.liveFormScore}
              />
            </section>

            {/* Full-Width Movement DNA Dashboard */}
            <section className="lg:col-span-12 mt-4">
              <PersonalMovementDNA
                key={dnaRefreshKey}
                currentExerciseId={activeExerciseId}
                currentExerciseName={activeMetadata.name}
                currentRepHistory={activeAnalyzer.getRepHistory()}
                onResetCurrentSession={handleResetSession}
              />
            </section>
          </div>
        )}
      </main>

      {/* Footer Disclaimer */}
      <footer className="border-t border-slate-800/80 bg-slate-950/90 py-5 px-4 text-center text-slate-500 text-xs mt-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-slate-400">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>KINETIC.VISION Enterprise Pose AI is intended for training guidance and posture feedback. Not for medical diagnosis.</span>
          </div>
          <div className="font-mono text-slate-400">© {new Date().getFullYear()} KINETIC VISION INC. ALL RIGHTS RESERVED.</div>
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
