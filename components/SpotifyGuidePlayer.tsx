'use client';

import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Volume2,
  VolumeX,
  Undo2,
  Trash2,
  Wand2,
  Loader2,
  X,
  MessageCircleQuestion,
} from 'lucide-react';
import type { ExperimentPlan, LogicLevel, WireColorName } from '@/lib/circuit-types';
import { WIRE_COLOR_CSS, nodeLabel } from '@/lib/kit-geometry';

interface SpotifyGuidePlayerProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  // Normal bench controls
  hoveredNodeId: string | null;
  hoveredLogicLevel: LogicLevel;
  wireColor: WireColorName;
  onSelectWireColor: (c: WireColorName) => void;
  canUndo: boolean;
  onUndo: () => void;
  onClearBoard: () => void;
  onOpenGuide: () => void;
  onAskDoubt: () => void;
  // Spotify-style AI Live Guide playback state
  plan: ExperimentPlan | null;
  currentStepIdx: number;
  activeActionText: string | null;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  audioProgress: number; // 0..1 within current step
  activeSentenceIdx?: number;
  playbackRate: number;
  ttsMuted: boolean;
  onTogglePlay: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onReplayStep: () => void;
  onJumpStep: (idx: number) => void;
  onCycleRate: () => void;
  onToggleTtsMute: () => void;
  onExitPlan: () => void;
}

const QUICK_COLORS: WireColorName[] = [
  'red',
  'black',
  'blue',
  'green',
  'yellow',
  'orange',
  'white',
  'purple',
];

export default function SpotifyGuidePlayer({
  collapsed,
  onToggleCollapse,
  hoveredNodeId,
  hoveredLogicLevel,
  wireColor,
  onSelectWireColor,
  canUndo,
  onUndo,
  onClearBoard,
  onOpenGuide,
  onAskDoubt,
  plan,
  currentStepIdx,
  activeActionText,
  isPlaying,
  isLoadingAudio,
  audioProgress,
  activeSentenceIdx = 0,
  playbackRate,
  ttsMuted,
  onTogglePlay,
  onPrevStep,
  onNextStep,
  onReplayStep,
  onJumpStep,
  onCycleRate,
  onToggleTtsMute,
  onExitPlan,
}: SpotifyGuidePlayerProps) {
  const step = plan?.steps[currentStepIdx] ?? null;

  const levelText =
    hoveredLogicLevel === 1
      ? 'HIGH 1'
      : hoveredLogicLevel === 0
        ? 'LOW 0'
        : hoveredLogicLevel === 'X'
          ? 'CLASH'
          : 'FLOAT';

  const levelColor =
    hoveredLogicLevel === 1
      ? 'text-[#fb923c]'
      : hoveredLogicLevel === 0
        ? 'text-emerald-400'
        : hoveredLogicLevel === 'X'
          ? 'text-rose-400'
          : 'text-slate-400';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center px-3">
      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto mb-1 flex items-center gap-1 rounded-t-lg border border-b-0 border-[#2b323e] bg-[#13171e] px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:text-white"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" /> Show Controls
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" /> Hide Controls
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full max-w-[940px] overflow-hidden rounded-xl border border-[#2b323e] bg-[#12161d] px-3 py-2.5 text-[#e8edf5] shadow-2xl sm:px-4">
          {plan && step ? (
            /* SPOTIFY-STYLE LIVE HINDI EXPERIMENT PLAYER */
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                    <span className="font-mono font-semibold text-[#fb923c] whitespace-nowrap">
                      Step {currentStepIdx + 1} / {plan.steps.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate font-medium text-slate-200">{step.title}</span>
                    {activeActionText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate font-mono text-[11px] text-emerald-300">
                          {activeActionText}
                        </span>
                      </>
                    )}
                  </div>
                  {step.narrationPairs && step.narrationPairs.length > 0 ? (
                    <p className="mt-1 line-clamp-2 text-sm leading-snug text-slate-200">
                      {step.narrationPairs.map((pair, sIdx) => (
                        <span
                          key={sIdx}
                          className={
                            isPlaying && sIdx === activeSentenceIdx
                              ? 'text-white font-medium underline decoration-[#f97316]/70 underline-offset-2'
                              : 'text-slate-300'
                          }
                        >
                          {pair.caption}
                          {sIdx < step.narrationPairs!.length - 1 ? ' ' : ''}
                        </span>
                      ))}
                    </p>
                  ) : (
                    <p className="mt-1 line-clamp-2 text-sm leading-snug text-white">
                      {step.narrationCaption || step.narrationHindi}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onExitPlan}
                  title="Close live guide player"
                  aria-label="Close live guide player"
                  className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-[#1f2631] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Segmented Spotify-style Step Timeline Scrubber */}
              <div className="flex items-center gap-1" role="group" aria-label="Experiment timeline">
                {plan.steps.map((s, idx) => {
                  const fillPct =
                    idx < currentStepIdx
                      ? 100
                      : idx === currentStepIdx
                        ? Math.max(8, Math.round(audioProgress * 100))
                        : 0;
                  return (
                    <button
                      key={s.stepNumber}
                      type="button"
                      title={`Jump to Step ${idx + 1}: ${s.title}`}
                      onClick={() => onJumpStep(idx)}
                      className="group relative h-2 flex-1 overflow-hidden rounded-full bg-[#242b36] transition-all hover:h-2.5"
                    >
                      <div
                        className="h-full rounded-full bg-[#f97316] transition-[width] duration-150"
                        style={{ width: `${fillPct}%` }}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Transport Controls + Pause & Ask Doubt */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="hidden min-w-0 items-center gap-2 font-mono text-xs text-slate-400 sm:flex">
                  <span className="max-w-[180px] truncate">
                    {hoveredNodeId ? nodeLabel(hoveredNodeId) : plan.title}
                  </span>
                  {hoveredNodeId && <span className={`font-semibold ${levelColor}`}>{levelText}</span>}
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={onPrevStep}
                    disabled={currentStepIdx === 0}
                    title="Previous step (rewind)"
                    aria-label="Previous step"
                    className="rounded-full p-2 text-slate-200 transition-colors hover:bg-[#222935] disabled:opacity-35"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onTogglePlay}
                    title={isPlaying ? 'Pause live guide' : 'Play / Resume live guide'}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#0d1016] transition-transform hover:scale-105"
                  >
                    {isLoadingAudio ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-4 w-4 fill-current" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onNextStep}
                    disabled={currentStepIdx >= plan.steps.length - 1}
                    title="Next step"
                    aria-label="Next step"
                    className="rounded-full p-2 text-slate-200 transition-colors hover:bg-[#222935] disabled:opacity-35"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onReplayStep}
                    title="Replay this step narration"
                    aria-label="Replay step"
                    className="rounded-full p-2 text-slate-300 transition-colors hover:bg-[#222935] hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={onAskDoubt}
                    title="Pause live assembly and ask AI a doubt"
                    className="flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-[#152233] px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 hover:bg-[#1b2d44] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <MessageCircleQuestion className="h-3.5 w-3.5 text-sky-400" />
                    Ask Doubt
                  </button>

                  <button
                    type="button"
                    onClick={onCycleRate}
                    className="rounded-md border border-[#2a323f] bg-[#181d26] px-2 py-1 font-mono text-xs text-slate-200 hover:border-[#f97316]"
                  >
                    {playbackRate}x
                  </button>
                  <button
                    type="button"
                    onClick={onToggleTtsMute}
                    aria-label={ttsMuted ? 'Unmute Hindi TTS' : 'Mute Hindi TTS'}
                    className="rounded-md border border-[#2a323f] bg-[#181d26] p-1.5 text-slate-200 hover:border-[#f97316]"
                  >
                    {ttsMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* COMPACT UNIFIED BENCH DOCK */
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-1 sm:justify-start sm:gap-4">
                {/* Live Logic Probe Readout */}
                <div className="flex min-w-0 items-center gap-2 font-mono text-xs">
                  <span className="shrink-0 text-slate-400">Probe:</span>
                  <span className="max-w-[165px] truncate text-slate-100">
                    {hoveredNodeId ? nodeLabel(hoveredNodeId) : 'Hover any hole'}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    /
                  </span>
                  <span className={`shrink-0 font-semibold ${levelColor}`}>
                    {hoveredNodeId ? levelText : '—'}
                  </span>
                </div>

                {/* Quick Jumper Wire Color Swatches */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      title={`${c} jumper wire`}
                      aria-label={`${c} wire`}
                      onClick={() => onSelectWireColor(c)}
                      className={`h-5 w-5 rounded-full border transition-transform ${
                        c === wireColor
                          ? 'scale-110 border-white ring-2 ring-[#f97316]'
                          : 'border-[#333c4a] hover:scale-105'
                      }`}
                      style={{ backgroundColor: WIRE_COLOR_CSS[c] }}
                    />
                  ))}
                </div>
              </div>

              {/* Quick Actions + AI Doubt & Guide Launch — 2x2 grid on phones so zero overflow */}
              <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={!canUndo}
                  title="Undo (Ctrl+Z)"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#2a323f] bg-[#181d26] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#f97316] disabled:opacity-40 whitespace-nowrap"
                >
                  <Undo2 className="h-3.5 w-3.5 shrink-0" /> Undo
                </button>
                <button
                  type="button"
                  onClick={onClearBoard}
                  title="Clear breadboard"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[#2a323f] bg-[#181d26] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-rose-500 hover:text-rose-300 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" /> Clear
                </button>
                <button
                  type="button"
                  onClick={onAskDoubt}
                  title="Ask AI tutor about your current circuit"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/45 bg-[#152233] px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 hover:text-white whitespace-nowrap"
                >
                  <MessageCircleQuestion className="h-3.5 w-3.5 shrink-0 text-sky-400" /> Ask Doubt
                </button>
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-[#f97316] px-2.5 py-1.5 text-xs font-semibold text-[#130a04] transition-colors hover:bg-[#fb923c] whitespace-nowrap"
                >
                  <Wand2 className="h-3.5 w-3.5 shrink-0" /> AI Hindi Guide
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
