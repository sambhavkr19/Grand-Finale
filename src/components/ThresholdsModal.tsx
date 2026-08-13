import React, { useState } from 'react';
import { X, Sliders, RotateCcw, Check } from 'lucide-react';
import { DEFAULT_SQUAT_THRESHOLDS, SquatThresholds } from '../config/thresholds';

interface ThresholdsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentThresholds: SquatThresholds;
  onSaveThresholds: (updated: SquatThresholds) => void;
}

export const ThresholdsModal: React.FC<ThresholdsModalProps> = ({
  isOpen,
  onClose,
  currentThresholds,
  onSaveThresholds,
}) => {
  const [config, setConfig] = useState<SquatThresholds>({ ...currentThresholds });

  if (!isOpen) return null;

  const handleChange = (key: keyof SquatThresholds, val: number) => {
    setConfig((prev) => ({
      ...prev,
      [key]: val,
    }));
  };

  const handleReset = () => {
    setConfig({ ...DEFAULT_SQUAT_THRESHOLDS });
  };

  const handleSave = () => {
    onSaveThresholds(config);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl text-slate-100 flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-sky-400" />
            <h2 className="text-base font-bold text-white">Squat Thresholds Configuration</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Tune transparent rule-based threshold parameters for geometric angle calculations and form issue detection.
        </p>

        {/* Form Controls */}
        <div className="flex flex-col gap-4 text-xs">
          {/* Min Form Score Required to Count Rep/Hold */}
          <div className="flex flex-col gap-1.5 bg-gradient-to-r from-emerald-950/80 to-teal-950/80 p-4 rounded-xl border border-emerald-500/40 shadow-lg">
            <div className="flex justify-between items-center font-bold">
              <span className="text-white text-sm flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                Min Form Score Required to Count Rep/Hold
              </span>
              <span className="text-emerald-400 font-black text-base">{config.minFormScoreToCountRep}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="95"
              step="5"
              value={config.minFormScoreToCountRep}
              onChange={(e) => handleChange('minFormScoreToCountRep', Number(e.target.value))}
              className="accent-emerald-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
            />
            <span className="text-[11px] text-emerald-300 font-medium leading-relaxed">
              Quantify accuracy quality threshold: Reps or pose holds scoring below {config.minFormScoreToCountRep}% will be rejected and NOT counted in reps.
            </span>
          </div>

          {/* Bottom Depth Angle Target */}
          <div className="flex flex-col gap-1.5 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            <div className="flex justify-between font-bold">
              <span>Target Depth Knee Angle</span>
              <span className="text-sky-400 font-extrabold">{config.bottomKneeAngleTarget}°</span>
            </div>
            <input
              type="range"
              min="75"
              max="110"
              step="1"
              value={config.bottomKneeAngleTarget}
              onChange={(e) => handleChange('bottomKneeAngleTarget', Number(e.target.value))}
              className="accent-sky-400"
            />
            <span className="text-[11px] text-slate-500">
              Knee angle threshold for satisfactory squat depth.
            </span>
          </div>

          {/* Depth Warning Threshold */}
          <div className="flex flex-col gap-1.5 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            <div className="flex justify-between font-bold">
              <span>Depth Warning Angle Threshold</span>
              <span className="text-amber-400 font-extrabold">{config.depthWarningThreshold}°</span>
            </div>
            <input
              type="range"
              min="85"
              max="120"
              step="1"
              value={config.depthWarningThreshold}
              onChange={(e) => handleChange('depthWarningThreshold', Number(e.target.value))}
              className="accent-amber-400"
            />
            <span className="text-[11px] text-slate-500">
              Knee angle above which &quot;Insufficient Depth&quot; warning triggers.
            </span>
          </div>

          {/* Max Allowed Torso Lean */}
          <div className="flex flex-col gap-1.5 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            <div className="flex justify-between font-bold">
              <span>Max Allowed Torso Lean Angle</span>
              <span className="text-amber-400 font-extrabold">{config.maxAllowedTorsoLean}°</span>
            </div>
            <input
              type="range"
              min="25"
              max="60"
              step="1"
              value={config.maxAllowedTorsoLean}
              onChange={(e) => handleChange('maxAllowedTorsoLean', Number(e.target.value))}
              className="accent-amber-400"
            />
            <span className="text-[11px] text-slate-500">
              Forward lean angle relative to vertical above which &quot;Excessive Lean&quot; triggers.
            </span>
          </div>

          {/* Knee Valgus Warning Score */}
          <div className="flex flex-col gap-1.5 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            <div className="flex justify-between font-bold">
              <span>Knee Valgus Alignment Score Threshold</span>
              <span className="text-emerald-400 font-extrabold">{config.kneeValgusWarningScore}</span>
            </div>
            <input
              type="range"
              min="40"
              max="90"
              step="1"
              value={config.kneeValgusWarningScore}
              onChange={(e) => handleChange('kneeValgusWarningScore', Number(e.target.value))}
              className="accent-emerald-400"
            />
            <span className="text-[11px] text-slate-500">
              Frontal alignment score below which knee inward collapse is flagged.
            </span>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-800">
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>

          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs shadow-lg shadow-sky-500/20 transition-colors"
          >
            <Check className="w-4 h-4" />
            Apply Settings
          </button>
        </div>
      </div>
    </div>
  );
};
