'use client';

import React, { useState } from 'react';
import { X, Wand2, Loader2, Play, Volume2, AlertCircle } from 'lucide-react';
import type { ExperimentPlan } from '@/lib/circuit-types';

interface ExperimentGuideDrawerProps {
  open: boolean;
  plan: ExperimentPlan | null;
  currentStepIdx: number;
  isGenerating: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onGenerate: (prompt: string) => void;
  onJumpToStep: (idx: number) => void;
}

const QUICK_PROMPTS = [
  {
    label: 'NOR Gate (7432 + 7404)',
    prompt:
      'Build a NOR gate using 7432 OR gate and 7404 NOT gate on inputs I9 and I8 with output on LED O9, and verify all 4 truth table cases in Hindi.',
  },
  {
    label: 'Half Adder (7486 + 7408)',
    prompt:
      'Build a Half Adder circuit using 7486 XOR gate for Sum on O9 and 7408 AND gate for Carry on O8 with inputs I9 and I8.',
  },
  {
    label: "De Morgan's Law Verification",
    prompt:
      "Verify De Morgan's First Law NOT(A+B) = NOT(A)·NOT(B) using 7432, 7404, and 7408 on inputs I9 and I8 with outputs on O9 and O8.",
  },
  {
    label: 'XOR Using 4 NAND Gates (7400)',
    prompt:
      'Build an XOR gate using only a single 7400 quad NAND IC on inputs I9 and I8 with output on LED O9.',
  },
  {
    label: '3-Input Majority Logic (A·B + B·C)',
    prompt:
      'Build a 3-input digital circuit for Y = A·B + C using 7408 AND and 7432 OR on switches I9, I8, I7 with output LED O9.',
  },
];

export default function ExperimentGuideDrawer({
  open,
  plan,
  currentStepIdx,
  isGenerating,
  errorMsg,
  onClose,
  onGenerate,
  onJumpToStep,
}: ExperimentGuideDrawerProps) {
  const [prompt, setPrompt] = useState(
    'NOR gate banao using 7432 OR aur 7404 NOT gate, inputs I9 aur I8, output LED O9'
  );

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    onGenerate(prompt.trim());
  };

  return (
    <aside
      aria-label="Gemini Live Hindi Lab Guide"
      className="fixed right-3 top-14 bottom-20 z-30 flex w-[410px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-[#2a313c] bg-[#13171e] text-[#e8edf5] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[#232a35] px-4 py-3">
        <div className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-[#f97316]" />
          <h2 className="font-display text-base font-semibold tracking-wide text-white">
            AI Live Lab Guide (हिंदी TTS)
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI guide drawer"
          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#1f2631] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="lab-scroll flex-1 space-y-4 overflow-y-auto p-4">
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <label htmlFor="ai-circuit-prompt" className="block text-xs font-semibold text-slate-300">
            Describe any digital circuit or Boolean equation
          </label>
          <textarea
            id="ai-circuit-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Half Adder circuit banao, ya Y = NOT(A + B) ko 7432 aur 7404 se samjhao..."
            className="w-full resize-none rounded-lg border border-[#2d3543] bg-[#0d1016] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#f97316] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isGenerating || !prompt.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#f97316] px-4 py-2.5 text-sm font-semibold text-[#130a04] transition-colors hover:bg-[#fb923c] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating Circuit & Hindi Guide…
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                Start Live 3D Experiment Guide
              </>
            )}
          </button>
        </form>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-800/70 bg-rose-950/40 p-3 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Quick Prompts */}
        <section>
          <h3 className="mb-2 text-xs font-semibold text-slate-400">Popular CSE Lab Experiments</h3>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.label}
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  setPrompt(qp.prompt);
                  onGenerate(qp.prompt);
                }}
                className="rounded-md border border-[#28303d] bg-[#181d26] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#f97316] hover:text-white disabled:opacity-50"
              >
                {qp.label}
              </button>
            ))}
          </div>
        </section>

        {/* Active Step-by-Step Hindi Playlist */}
        {plan && (
          <section className="border-t border-[#232a35] pt-3">
            <div className="mb-2">
              <h3 className="text-sm font-semibold text-white">{plan.title}</h3>
              <p className="font-hindi text-xs text-[#fb923c]">{plan.titleHindi}</p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                Equation: {plan.equation} · {plan.steps.length} live steps
              </p>
            </div>

            <ol className="space-y-2">
              {plan.steps.map((step, idx) => {
                const isCurrent = idx === currentStepIdx;
                const isDone = idx < currentStepIdx;
                return (
                  <li key={step.stepNumber}>
                    <button
                      type="button"
                      onClick={() => onJumpToStep(idx)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        isCurrent
                          ? 'border-[#f97316] bg-[#241b16]'
                          : isDone
                            ? 'border-[#252d38] bg-[#141921] opacity-85 hover:border-slate-500'
                            : 'border-[#222833] bg-[#161b23] hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">
                          {idx + 1}. {step.title}
                        </span>
                        <span className="flex items-center gap-1 font-mono text-[10px] text-slate-400">
                          {isCurrent && <Play className="h-3 w-3 fill-[#f97316] text-[#f97316]" />}
                          {step.phase.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="font-hindi mt-1 text-xs leading-relaxed text-slate-300">
                        {step.narrationHindi}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </div>
    </aside>
  );
}
