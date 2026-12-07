import React, { useState } from 'react';
import { CheckCircle2, Copy, Loader2, Sparkles } from 'lucide-react';
import { Card, MarkdownView, Timer, useToast } from '../../components';
import { copyToClipboard } from '../../lib/prompts';
import { polishElevatorPitchWithGemini } from './geminiHr';
import { countWords, estimateSpeakingSeconds } from './storage';
import type { PitchScript } from './types';

interface HrPitchRehearsalPaneProps {
  pitch: PitchScript;
  onUpdatePitch: (patch: Partial<PitchScript>) => void;
}

export function HrPitchRehearsalPane({
  pitch,
  onUpdatePitch,
}: HrPitchRehearsalPaneProps) {
  const { showToast } = useToast();
  const [polishing, setPolishing] = useState(false);

  const words = countWords(pitch.fullScript);
  const estSecs = estimateSpeakingSeconds(pitch.fullScript);
  const paceStatus =
    words === 0
      ? 'text-slate-400'
      : Math.abs(estSecs - pitch.targetSeconds) <= 15
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-amber-700 dark:text-amber-400';

  const handleAssemble = () => {
    const combined = [
      pitch.presentHook.trim(),
      pitch.pastHighlights.trim(),
      pitch.projectsProof.trim(),
      pitch.whyThisRole.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    if (!combined) {
      showToast('Fill in at least one building block first.', { variant: 'info' });
      return;
    }
    onUpdatePitch({ fullScript: combined });
    showToast('Combined your pitch sections into the rehearsal script.', {
      variant: 'success',
    });
  };

  const handlePolish = async () => {
    const draft =
      pitch.fullScript.trim() ||
      [
        pitch.presentHook,
        pitch.pastHighlights,
        pitch.projectsProof,
        pitch.whyThisRole,
      ]
        .filter(Boolean)
        .join('\n');

    if (draft.trim().length < 20) {
      showToast('Write a rough intro draft first so Gemini can polish it.', {
        variant: 'info',
      });
      return;
    }

    setPolishing(true);
    try {
      const md = await polishElevatorPitchWithGemini({
        targetSeconds: pitch.targetSeconds,
        draft,
      });
      onUpdatePitch({ polishedMarkdown: md });
      showToast('Polished pitch script ready.', { variant: 'success' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not polish your pitch right now.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handlePolish() },
      });
    } finally {
      setPolishing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Guided Builder */}
      <Card padding="md" className="lg:col-span-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              &ldquo;Tell Me About Yourself&rdquo; Builder
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Use Present → Past → Proof → Why This Role so your opening 60 seconds set a calm, confident tone.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {([30, 60, 90] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onUpdatePitch({ targetSeconds: sec })}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md ${
                  pitch.targetSeconds === sec
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              1. Present Hook (Who you are + core focus)
            </label>
            <textarea
              rows={2}
              value={pitch.presentHook}
              onChange={(e) => onUpdatePitch({ presentHook: e.target.value })}
              placeholder="e.g., I'm a final-year CS student focused on full-stack development with JavaScript, React, C++, and SQL..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              2. Key Projects & Proof (1–2 concrete builds with outcomes)
            </label>
            <textarea
              rows={2}
              value={pitch.projectsProof}
              onChange={(e) => onUpdatePitch({ projectsProof: e.target.value })}
              placeholder="e.g., Recently I built [Project], where I handled [role] and achieved [metric/outcome]..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              3. Past Highlights (Internships, hackathons, coursework strengths)
            </label>
            <textarea
              rows={2}
              value={pitch.pastHighlights}
              onChange={(e) => onUpdatePitch({ pastHighlights: e.target.value })}
              placeholder="e.g., During my internship/team project, I collaborated with 3 engineers and learned to ship clean, tested code..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              4. Why This Role (Forward-looking close)
            </label>
            <textarea
              rows={2}
              value={pitch.whyThisRole}
              onChange={(e) => onUpdatePitch({ whyThisRole: e.target.value })}
              placeholder="e.g., I'm excited about this SDE role because I want to grow in a strong engineering culture building reliable user-facing systems..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleAssemble}
          className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Combine Sections into Rehearsal Script →
        </button>
      </Card>

      {/* Right: Rehearsal Stage */}
      <Card padding="md" className="lg:col-span-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Timer
            mode="countdown"
            initialSeconds={pitch.targetSeconds}
            label={`${pitch.targetSeconds}s Pitch`}
          />
          <div className="text-right">
            <p className={`text-xs font-mono font-semibold tabular-nums ${paceStatus}`}>
              {words} words · ~{estSecs}s aloud
            </p>
            <p className="text-[11px] text-slate-400">
              Rehearsed {pitch.rehearsalCount} time{pitch.rehearsalCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Rehearsal Script
            </label>
            {pitch.fullScript && (
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(pitch.fullScript);
                  showToast('Pitch script copied.', { variant: 'success' });
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-blue-600"
              >
                <Copy className="w-3 h-3" />
                Copy
              </button>
            )}
          </div>
          <textarea
            rows={7}
            value={pitch.fullScript}
            onChange={(e) => onUpdatePitch({ fullScript: e.target.value })}
            placeholder="Your complete spoken intro script. Start the timer above and read it aloud slowly — aim for ~130 words per minute."
            className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handlePolish()}
            disabled={polishing}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
          >
            {polishing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {polishing ? 'Polishing pitch...' : `Polish ${pitch.targetSeconds}s Pitch with Gemini`}
          </button>

          <button
            type="button"
            onClick={() => {
              onUpdatePitch({
                rehearsalCount: pitch.rehearsalCount + 1,
                lastRehearsedAt: new Date().toISOString(),
              });
              showToast('Pitch rehearsal logged!', { variant: 'success' });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Log Out-Loud Rehearsal
          </button>
        </div>

        {pitch.polishedMarkdown && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <MarkdownView content={pitch.polishedMarkdown} />
          </div>
        )}
      </Card>
    </div>
  );
}
