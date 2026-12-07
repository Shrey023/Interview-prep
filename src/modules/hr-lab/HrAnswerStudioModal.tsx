import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Modal, Timer, useToast } from '../../components';
import {
  buildChatGptUrl,
  buildInterviewerPrompt,
  copyToClipboard,
} from '../../lib/prompts';
import {
  coachHrAnswerWithGemini,
  generateHrFollowUpProbes,
} from './geminiHr';
import {
  countWords,
  estimateSpeakingSeconds,
  getCombinedAnswerText,
} from './storage';
import type { HrQuestion } from './types';

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as new () => SpeechRecognitionLike) : null;
}

interface HrAnswerStudioModalProps {
  question: HrQuestion | null;
  onClose: () => void;
  onUpdateQuestion: (id: string, patch: Partial<HrQuestion>) => void;
}

export function HrAnswerStudioModal({
  question,
  onClose,
  onUpdateQuestion,
}: HrAnswerStudioModalProps) {
  const { showToast } = useToast();
  const [coachLoading, setCoachLoading] = useState(false);
  const [probesLoading, setProbesLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = useMemo(() => Boolean(getSpeechCtor()), []);

  useEffect(() => {
    return () => {
      recRef.current?.stop();
    };
  }, [question?.id]);

  if (!question) return null;

  const combinedText = getCombinedAnswerText(question);
  const words = countWords(combinedText);
  const estSecs = estimateSpeakingSeconds(combinedText);

  const chatGptPrompt = buildInterviewerPrompt({
    role: 'Software Developer / SDE',
    company: 'a tech company',
    type: 'HR / Behavioral',
    level: 'Placement / Entry-level',
    background: 'Developer building confidence in HR rounds',
    topics: `Specifically drill this question and realistic follow-ups: "${question.question}"`,
  });
  const chatGpt = buildChatGptUrl(chatGptPrompt);

  const handleAssembleStarToDraft = () => {
    const assembled = [
      question.starSituation.trim(),
      question.starTask.trim(),
      question.starAction.trim(),
      question.starResult.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    if (!assembled) {
      showToast('Fill in the STAR boxes first to assemble your spoken script.', {
        variant: 'info',
      });
      return;
    }
    onUpdateQuestion(question.id, { draftAnswer: assembled });
    showToast('Assembled STAR notes into your spoken draft.', { variant: 'success' });
  };

  const handleCoachWithGemini = async () => {
    const answerText = getCombinedAnswerText(question);
    if (answerText.length < 15) {
      showToast('Write or speak at least a rough draft first so Gemini can coach you.', {
        variant: 'info',
      });
      return;
    }
    setCoachLoading(true);
    try {
      const feedback = await coachHrAnswerWithGemini({
        question: question.question,
        answer: answerText,
        framework: question.framework,
      });
      onUpdateQuestion(question.id, { aiFeedback: feedback });
      showToast('HR confidence scorecard ready.', { variant: 'success' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not coach this answer right now.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleCoachWithGemini() },
      });
    } finally {
      setCoachLoading(false);
    }
  };

  const handleGenerateProbes = async () => {
    const answerText = getCombinedAnswerText(question);
    if (answerText.length < 15) {
      showToast('Add a draft answer first so follow-up probes match your story.', {
        variant: 'info',
      });
      return;
    }
    setProbesLoading(true);
    try {
      const probes = await generateHrFollowUpProbes({
        question: question.question,
        answer: answerText,
      });
      onUpdateQuestion(question.id, { followUpProbes: probes });
      showToast('Predicted 3 likely HR follow-up questions.', { variant: 'success' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not generate follow-up probes.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleGenerateProbes() },
      });
    } finally {
      setProbesLoading(false);
    }
  };

  const toggleVoice = () => {
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      let spoken = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          spoken += event.results[i][0].transcript + ' ';
        }
      }
      if (spoken.trim()) {
        const prev = question.draftAnswer;
        onUpdateQuestion(question.id, {
          draftAnswer: prev ? `${prev.trimEnd()} ${spoken.trim()}` : spoken.trim(),
        });
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  const handleLogRehearsal = () => {
    onUpdateQuestion(question.id, {
      practiceCount: question.practiceCount + 1,
      lastPracticedAt: new Date().toISOString(),
    });
    showToast('Rehearsal logged — repetition builds calm muscle memory.', {
      variant: 'success',
    });
  };

  return (
    <Modal
      open={Boolean(question)}
      onClose={() => {
        recRef.current?.stop();
        setListening(false);
        onClose();
      }}
      title={question.question}
      subtitle={`${question.category} · Framework: ${question.framework}`}
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Confidence:
            </span>
            {([1, 2, 3, 4, 5] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() =>
                  onUpdateQuestion(question.id, { confidenceRating: lvl })
                }
                className={`w-7 h-7 rounded-md text-xs font-mono font-semibold border transition-colors ${
                  question.confidenceRating === lvl
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLogRehearsal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Log Rehearsal ({question.practiceCount})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Done
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Intent & Pitfall Guide */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Why Interviewers Ask This
            </p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              {question.whyInterviewersAsk}
            </p>
          </div>
          <div className="p-3 rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-1">
            <p className="font-semibold text-amber-800 dark:text-amber-300">
              Common Pitfall to Avoid
            </p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              {question.commonPitfall}
            </p>
          </div>
        </div>

        {/* Timer & Speaking Pace Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Timer mode="countdown" initialSeconds={90} label="90s Speak Target" />

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {words} words · ~{estSecs}s aloud
            </span>

            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoice}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                  listening
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {listening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    Stop Voice
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Speak Answer
                  </>
                )}
              </button>
            )}

            {chatGpt.url ? (
              <a
                href={chatGpt.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium hover:underline"
              >
                Drill in ChatGPT
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(chatGptPrompt);
                  showToast('HR drill prompt copied for ChatGPT.', { variant: 'info' });
                }}
                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium hover:underline"
              >
                <Copy className="w-3 h-3" />
                Copy ChatGPT Prompt
              </button>
            )}
          </div>
        </div>

        {/* Optional STAR Breakdown Helper */}
        {question.framework === 'STAR' && (
          <div className="space-y-2.5 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                STAR Structure Builder
              </span>
              <button
                type="button"
                onClick={handleAssembleStarToDraft}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Combine into Spoken Draft
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  S — Situation (15%)
                </label>
                <textarea
                  rows={2}
                  value={question.starSituation}
                  onChange={(e) =>
                    onUpdateQuestion(question.id, { starSituation: e.target.value })
                  }
                  placeholder="Brief context..."
                  className="w-full p-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  T — Task (10%)
                </label>
                <textarea
                  rows={2}
                  value={question.starTask}
                  onChange={(e) =>
                    onUpdateQuestion(question.id, { starTask: e.target.value })
                  }
                  placeholder="Your specific goal or ownership..."
                  className="w-full p-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  A — Action (55% — use &quot;I&quot;, not just &quot;we&quot;)
                </label>
                <textarea
                  rows={2}
                  value={question.starAction}
                  onChange={(e) =>
                    onUpdateQuestion(question.id, { starAction: e.target.value })
                  }
                  placeholder="Exact steps YOU took..."
                  className="w-full p-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  R — Result & Learning (20%)
                </label>
                <textarea
                  rows={2}
                  value={question.starResult}
                  onChange={(e) =>
                    onUpdateQuestion(question.id, { starResult: e.target.value })
                  }
                  placeholder="Outcome, metric, and takeaway..."
                  className="w-full p-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        )}

        {/* Spoken Answer Draft */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
            Your Spoken Answer Draft
          </label>
          <textarea
            rows={5}
            value={question.draftAnswer}
            onChange={(e) =>
              onUpdateQuestion(question.id, { draftAnswer: e.target.value })
            }
            placeholder="Write how you would naturally say this out loud — or click Speak Answer above to practice aloud and transcribe..."
            className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {/* AI Coaching Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCoachWithGemini()}
            disabled={coachLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
          >
            {coachLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {coachLoading ? 'Coaching answer...' : 'Polish & Score Confidence with Gemini'}
          </button>

          <button
            type="button"
            onClick={() => void handleGenerateProbes()}
            disabled={probesLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
          >
            {probesLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <HelpCircle className="w-3.5 h-3.5" />
            )}
            Predict 3 Follow-Up Questions
          </button>
        </div>

        {/* Gemini Confidence Scorecard */}
        {question.aiFeedback && (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-4">
                <span>
                  Confidence:{' '}
                  <strong className="font-mono text-sm text-blue-600 dark:text-blue-400">
                    {question.aiFeedback.confidenceScore}/10
                  </strong>
                </span>
                <span>
                  Clarity:{' '}
                  <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">
                    {question.aiFeedback.clarityScore}/10
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCoachWithGemini()}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600"
              >
                <RotateCcw className="w-3 h-3" />
                Re-evaluate
              </button>
            </div>

            {question.aiFeedback.starCheck && (
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-900 dark:text-slate-100">
                  Structure Check:{' '}
                </strong>
                {question.aiFeedback.starCheck}
              </p>
            )}

            {question.aiFeedback.weakPhrases.length > 0 && (
              <div>
                <p className="font-semibold text-amber-800 dark:text-amber-300 mb-1">
                  Hesitant / Hedging Phrases to Replace:
                </p>
                <p className="text-slate-700 dark:text-slate-300">
                  {question.aiFeedback.weakPhrases.join('  ·  ')}
                </p>
              </div>
            )}

            {question.aiFeedback.strongerOpening && (
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">
                  Stronger Opening Line:
                </p>
                <p className="text-slate-700 dark:text-slate-300 italic">
                  &ldquo;{question.aiFeedback.strongerOpening}&rdquo;
                </p>
              </div>
            )}

            <div className="p-3 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Polished Spoken Version (~60–90s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateQuestion(question.id, {
                      draftAnswer: question.aiFeedback!.polishedAnswer,
                    });
                    showToast('Applied polished answer to your draft.', {
                      variant: 'success',
                    });
                  }}
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  Apply to My Draft
                </button>
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                {question.aiFeedback.polishedAnswer}
              </p>
            </div>

            {question.aiFeedback.deliveryTip && (
              <p className="text-blue-800 dark:text-blue-300">
                <strong>Delivery Tip: </strong>
                {question.aiFeedback.deliveryTip}
              </p>
            )}
          </div>
        )}

        {/* Predicted Follow-up Probes */}
        {question.followUpProbes && question.followUpProbes.length > 0 && (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Likely Follow-Up Questions to Prepare For
            </p>
            <div className="space-y-2">
              {question.followUpProbes.map((p, idx) => (
                <div
                  key={idx}
                  className="pt-2 border-t first:border-t-0 first:pt-0 border-slate-100 dark:border-slate-800"
                >
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {idx + 1}. {p.question}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    {p.guidance}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
