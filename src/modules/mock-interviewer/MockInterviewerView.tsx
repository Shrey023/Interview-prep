import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Flag,
  History,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Tabs,
  Timer,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import {
  buildChatGptUrl,
  buildInterviewerPrompt,
  copyToClipboard,
} from '../../lib/prompts';
import type { ProjectsSlice } from '../projects/types';
import {
  evaluateMockAnswer,
  generateFirstMockQuestion,
  generateMockFinalReport,
} from './geminiMock';
import {
  computeSessionAverageScore,
  createInitialMockInterviewerSlice,
  createMockSession,
  MOCK_DIFFICULTIES,
  MOCK_INTERVIEW_TYPES,
} from './storage';
import type {
  MockDifficulty,
  MockInterviewerSlice,
  MockInterviewSession,
  MockInterviewType,
} from './types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  const ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
  return typeof ctor === 'function'
    ? (ctor as new () => SpeechRecognitionLike)
    : null;
}

export function MockInterviewerView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<MockInterviewerSlice>(
    moduleId,
    createInitialMockInterviewerSlice()
  );
  const sessions = slice?.sessions ?? [];

  const projectsSlice = getModuleSlice<ProjectsSlice>('projects', { items: [] });
  const projects = projectsSlice?.items ?? [];

  const [activeTab, setActiveTab] = useState<'setup' | 'session' | 'history'>('setup');

  // Setup Form State
  const [roundType, setRoundType] = useState<MockInterviewType>('HR / Behavioral');
  const [difficulty, setDifficulty] = useState<MockDifficulty>('Entry-level / Placement');
  const [role, setRole] = useState('Software Development Engineer (SDE)');
  const [company, setCompany] = useState('');
  const [topics, setTopics] = useState(MOCK_INTERVIEW_TYPES[0].defaultTopics);
  const [maxQuestions, setMaxQuestions] = useState<number>(10);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

  // Active Session State
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    sessions.find((s) => s.status === 'active')?.id ?? null
  );
  const [answerDraft, setAnswerDraft] = useState('');
  const [startingSession, setStartingSession] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [lastErrorAction, setLastErrorAction] = useState<(() => void) | null>(null);
  const [lastErrorMsg, setLastErrorMsg] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Voice Input (Web Speech API)
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId),
    [projects, selectedProjectId]
  );

  const activeSessionProject = useMemo(
    () =>
      activeSession?.projectId
        ? projects.find((p) => p.id === activeSession.projectId)
        : undefined,
    [projects, activeSession?.projectId]
  );

  // Stop voice recognition on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handleRoundTypeChange = (nextType: MockInterviewType) => {
    setRoundType(nextType);
    const meta = MOCK_INTERVIEW_TYPES.find((t) => t.value === nextType);
    if (meta) setTopics(meta.defaultTopics);
    if (nextType === 'Project Deep-Dive' && !selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  };

  const canonicalPrompt = useMemo(() => {
    const projectLine =
      roundType === 'Project Deep-Dive' && selectedProject
        ? `Project focus: ${selectedProject.name} (${selectedProject.techStack.join(', ')}). ${selectedProject.description}. Role: ${selectedProject.role}. Challenges: ${selectedProject.challenges}.`
        : 'Developer preparing for placement/job interviews. Weakest areas: JavaScript, C++, Core CS, and HR round confidence.';
    return buildInterviewerPrompt({
      role,
      company: company || 'a top tech company',
      type: roundType,
      level: difficulty,
      background: projectLine,
      topics,
    });
  }, [role, company, roundType, difficulty, topics, selectedProject]);

  const chatGptLaunch = useMemo(
    () => buildChatGptUrl(canonicalPrompt),
    [canonicalPrompt]
  );

  const upsertSession = (updated: MockInterviewSession) => {
    setModuleSlice<MockInterviewerSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialMockInterviewerSlice();
      const exists = base.sessions.some((s) => s.id === updated.id);
      return {
        sessions: exists
          ? base.sessions.map((s) => (s.id === updated.id ? updated : s))
          : [updated, ...base.sessions],
      };
    });
  };

  const handleStartLiveMock = async () => {
    setStartingSession(true);
    setLastErrorMsg(null);
    setLastErrorAction(null);

    const newSession = createMockSession({
      type: roundType,
      difficulty,
      role,
      company,
      topics,
      maxQuestions,
      projectId: roundType === 'Project Deep-Dive' ? selectedProject?.id : undefined,
      projectName: roundType === 'Project Deep-Dive' ? selectedProject?.name : undefined,
    });

    try {
      const firstQ = await generateFirstMockQuestion(
        newSession,
        roundType === 'Project Deep-Dive' ? selectedProject : undefined
      );

      const seededSession: MockInterviewSession = {
        ...newSession,
        turns: [
          {
            id: `turn-1-${Date.now().toString(36)}`,
            questionNumber: 1,
            focusArea: firstQ.focusArea,
            question: firstQ.question,
          },
        ],
        updatedAt: new Date().toISOString(),
      };

      upsertSession(seededSession);
      setActiveSessionId(seededSession.id);
      setAnswerDraft('');
      setActiveTab('session');
      showToast('Mock interview started. Take a breath and answer Question 1.', {
        variant: 'success',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not start mock interview.';
      setLastErrorMsg(msg);
      setLastErrorAction(() => () => void handleStartLiveMock());
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleStartLiveMock() },
      });
    } finally {
      setStartingSession(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!activeSession || activeSession.status !== 'active') return;
    const trimmed = answerDraft.trim();
    if (!trimmed) {
      showToast('Write or speak your answer before submitting.', { variant: 'info' });
      return;
    }

    const currentTurn = activeSession.turns[activeSession.turns.length - 1];
    if (!currentTurn || currentTurn.userAnswer) return;

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }

    setSubmittingAnswer(true);
    setLastErrorMsg(null);
    setLastErrorAction(null);

    try {
      const evalRes = await evaluateMockAnswer({
        session: activeSession,
        currentQuestion: currentTurn.question,
        userAnswer: trimmed,
        questionNumber: currentTurn.questionNumber,
        project: activeSessionProject,
      });

      const now = new Date().toISOString();
      const updatedTurns = activeSession.turns.map((t) =>
        t.id === currentTurn.id
          ? {
              ...t,
              userAnswer: trimmed,
              score: evalRes.score,
              whatWasGood: evalRes.whatWasGood,
              whatWasMissing: evalRes.whatWasMissing,
              idealShortAnswer: evalRes.idealShortAnswer,
              hrCoachingTip: evalRes.hrCoachingTip,
              answeredAt: now,
            }
          : t
      );

      const isCompleteNow =
        currentTurn.questionNumber >= activeSession.maxQuestions ||
        !evalRes.nextQuestion;

      if (!isCompleteNow && evalRes.nextQuestion) {
        updatedTurns.push({
          id: `turn-${currentTurn.questionNumber + 1}-${Date.now().toString(36)}`,
          questionNumber: currentTurn.questionNumber + 1,
          focusArea: evalRes.nextFocusArea ?? activeSession.type,
          question: evalRes.nextQuestion,
        });
      }

      const nextSession: MockInterviewSession = {
        ...activeSession,
        turns: updatedTurns,
        status: isCompleteNow ? 'completed' : 'active',
        updatedAt: now,
      };

      upsertSession(nextSession);
      setAnswerDraft('');

      if (isCompleteNow) {
        void handleFinishAndReport(nextSession);
      } else {
        setTimeout(() => {
          bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to evaluate your answer.';
      setLastErrorMsg(msg);
      setLastErrorAction(() => () => void handleSubmitAnswer());
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleSubmitAnswer() },
      });
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleFinishAndReport = async (sessionOverride?: MockInterviewSession) => {
    const target = sessionOverride ?? activeSession;
    if (!target) return;

    const answeredCount = target.turns.filter((t) => typeof t.score === 'number').length;
    if (answeredCount === 0) {
      showToast('Answer at least one question before generating a report.', {
        variant: 'info',
      });
      return;
    }

    setGeneratingReport(true);
    setLastErrorMsg(null);
    setLastErrorAction(null);

    try {
      const report = await generateMockFinalReport(target);
      const completedSession: MockInterviewSession = {
        ...target,
        status: 'completed',
        finalReport: report,
        updatedAt: new Date().toISOString(),
      };
      upsertSession(completedSession);
      showToast('Interview debrief and 3-day improvement plan ready.', {
        variant: 'success',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not generate debrief report.';
      setLastErrorMsg(msg);
      setLastErrorAction(() => () => void handleFinishAndReport(target));
      showToast(msg, {
        variant: 'error',
        action: {
          label: 'Retry',
          onClick: () => void handleFinishAndReport(target),
        },
      });
    } finally {
      setGeneratingReport(false);
    }
  };

  const toggleVoiceInput = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast('Voice dictation is not supported in this browser.', {
        variant: 'info',
      });
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          chunk += event.results[i][0].transcript + ' ';
        }
      }
      if (chunk.trim()) {
        setAnswerDraft((prev) => (prev ? `${prev.trimEnd()} ${chunk.trim()}` : chunk.trim()));
      }
    };
    rec.onerror = () => {
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const handleDeleteSession = () => {
    if (!deleteTargetId) return;
    setModuleSlice<MockInterviewerSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialMockInterviewerSlice();
      return {
        sessions: base.sessions.filter((s) => s.id !== deleteTargetId),
      };
    });
    if (activeSessionId === deleteTargetId) {
      setActiveSessionId(null);
    }
    setDeleteTargetId(null);
    showToast('Mock interview session deleted.', { variant: 'info' });
  };

  const totalCompleted = sessions.filter((s) => s.status === 'completed').length;
  const overallAvg = useMemo(() => {
    const scoredSessions = sessions
      .map((s) => computeSessionAverageScore(s))
      .filter((score) => score > 0);
    if (scoredSessions.length === 0) return null;
    return (
      Math.round(
        (scoredSessions.reduce((a, b) => a + b, 0) / scoredSessions.length) * 10
      ) / 10
    );
  }, [sessions]);

  const currentUnansweredTurn =
    activeSession?.status === 'active'
      ? activeSession.turns.find((t) => !t.userAnswer)
      : undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Mock Interviewer
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Adaptive one-question-at-a-time Gemini interviews with 0–10 scoring, STAR coaching, 3-day plans, and ChatGPT export.
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Completed</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {totalCompleted}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Avg Score</p>
            <p className="text-base font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
              {overallAvg !== null ? `${overallAvg}/10` : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <Tabs
        variant="underline"
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'setup' | 'session' | 'history')}
        tabs={[
          { id: 'setup', label: 'New Mock Setup' },
          {
            id: 'session',
            label: activeSession ? 'Live Interview Room' : 'Interview Room',
          },
          { id: 'history', label: 'Past Sessions', count: sessions.length },
        ]}
      />

      {/* TAB 1: SETUP */}
      {activeTab === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card padding="md" className="lg:col-span-7 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                1. Choose Interview Round
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Your priority weak areas (HR, JavaScript, C++, Core CS) are highlighted first.
              </p>

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {MOCK_INTERVIEW_TYPES.map((item) => {
                  const selected = roundType === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => handleRoundTypeChange(item.value)}
                      className={`text-left p-3 rounded-lg border transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.value}
                        </span>
                        {item.priority && (
                          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            Priority
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {roundType === 'Project Deep-Dive' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Select Project from Project Vault
                </label>
                {projects.length === 0 ? (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    No projects saved in Project Vault yet. Add a project there first, or describe it in Topics below.
                  </p>
                ) : (
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.techStack.slice(0, 3).join(', ')})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Role
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Software Developer / SDE-1"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Company (optional)
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g., Amazon, Flipkart, Startup"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as MockDifficulty)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {MOCK_DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Number of Questions
                </label>
                <select
                  value={maxQuestions}
                  onChange={(e) => setMaxQuestions(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value={5}>5 questions (Quick drill)</option>
                  <option value={8}>8 questions (Standard round)</option>
                  <option value={10}>10 questions (Full loop)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Focus Topics
              </label>
              <textarea
                rows={3}
                value={topics}
                onChange={(e) => setTopics(e.target.value)}
                className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void handleStartLiveMock()}
                disabled={startingSession}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
              >
                {startingSession ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                {startingSession ? 'Preparing interviewer...' : 'Start Live Gemini Mock'}
              </button>

              {chatGptLaunch.url ? (
                <a
                  href={chatGptLaunch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Open in ChatGPT
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await copyToClipboard(canonicalPrompt);
                    showToast(
                      'Prompt exceeds ChatGPT URL length — copied to clipboard so you can paste it directly.',
                      { variant: 'info' }
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Open in ChatGPT (Copy)
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(canonicalPrompt);
                  showToast('Interviewer prompt copied to clipboard.', {
                    variant: 'success',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Prompt
              </button>
            </div>
          </Card>

          {/* Prompt Preview & Tips */}
          <div className="lg:col-span-5 space-y-4">
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Interviewer Prompt Preview
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {canonicalPrompt.length} chars
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                {canonicalPrompt}
              </p>
            </Card>

            <Card padding="md" className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                How the Live Room Works
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  • Gemini asks <strong>one question at a time</strong> and waits for your answer.
                </li>
                <li>
                  • Every answer is scored <strong>0–10</strong> with what was good, what was missing, an ideal short answer, and delivery/STAR coaching.
                </li>
                <li>
                  • Difficulty rises automatically when you score 8+, or drills fundamentals if you stumble.
                </li>
                <li>
                  • Use the <strong>Mic button</strong> to speak your answers out loud — essential for building HR round fluency.
                </li>
              </ul>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE / VIEWED SESSION */}
      {activeTab === 'session' && (
        <div>
          {!activeSession ? (
            <EmptyState
              icon={<MessageSquare className="w-5 h-5" />}
              title="No active mock interview"
              description="Configure a round in New Mock Setup (start with HR / Behavioral, JavaScript, C++, or Core CS) to enter the interview room."
              action={
                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Configure New Mock
                </button>
              }
            />
          ) : (
            <div className="space-y-5">
              {/* Session Control Bar */}
              <Card
                padding="md"
                className="flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-blue-600 dark:text-blue-400">
                      {activeSession.type}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeSession.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Q {activeSession.turns.length} / {activeSession.maxQuestions}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                      Avg {computeSessionAverageScore(activeSession)}/10
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {activeSession.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {activeSession.status === 'active' && (
                    <Timer mode="stopwatch" label="Elapsed" autoStart />
                  )}

                  {activeSession.status === 'active' &&
                    activeSession.turns.some((t) => typeof t.score === 'number') && (
                      <button
                        type="button"
                        onClick={() => void handleFinishAndReport()}
                        disabled={generatingReport}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
                      >
                        {generatingReport ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Flag className="w-3.5 h-3.5" />
                        )}
                        End & Get 3-Day Plan
                      </button>
                    )}

                  {activeSession.status === 'completed' && !activeSession.finalReport && (
                    <button
                      type="button"
                      onClick={() => void handleFinishAndReport()}
                      disabled={generatingReport}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
                    >
                      {generatingReport ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Generate Final Debrief
                    </button>
                  )}
                </div>
              </Card>

              {/* Error Banner with Retry */}
              {lastErrorMsg && (
                <Card
                  padding="sm"
                  className="border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 flex items-center justify-between gap-3"
                >
                  <p className="text-xs text-red-700 dark:text-red-300">{lastErrorMsg}</p>
                  {lastErrorAction && (
                    <button
                      type="button"
                      onClick={lastErrorAction}
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-300 hover:underline shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  )}
                </Card>
              )}

              {/* Conversation Turns */}
              <div className="space-y-4">
                {activeSession.turns.map((turn) => (
                  <Card key={turn.id} padding="md" className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          Question {turn.questionNumber}
                          {turn.focusArea ? ` · ${turn.focusArea}` : ''}
                        </span>
                        {typeof turn.score === 'number' && (
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              turn.score >= 8
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : turn.score >= 5
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            Score: {turn.score} / 10
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                        {turn.question}
                      </p>
                    </div>

                    {turn.userAnswer && (
                      <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                            Your Answer
                          </p>
                          <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                            {turn.userAnswer}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="p-3 rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-1">
                            <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                              What Was Good
                            </p>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                              {turn.whatWasGood}
                            </p>
                          </div>

                          <div className="p-3 rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-1">
                            <p className="font-semibold text-amber-800 dark:text-amber-300">
                              What Was Missing
                            </p>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                              {turn.whatWasMissing}
                            </p>
                          </div>
                        </div>

                        {turn.idealShortAnswer && (
                          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-1 text-xs">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              Ideal Short Answer
                            </p>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                              {turn.idealShortAnswer}
                            </p>
                          </div>
                        )}

                        {turn.hrCoachingTip && (
                          <div className="text-xs text-blue-800 dark:text-blue-300 bg-blue-50/50 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-900/50 rounded-lg p-3">
                            <span className="font-semibold">Delivery & Confidence Tip: </span>
                            {turn.hrCoachingTip}
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                ))}
              </div>

              {/* Answer Composer */}
              {currentUnansweredTurn && (
                <Card padding="md" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="mock-answer-input"
                      className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      Answer Question {currentUnansweredTurn.questionNumber}
                    </label>
                    <div className="flex items-center gap-2">
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={toggleVoiceInput}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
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
                      <span className="text-[11px] text-slate-400">
                        Ctrl+Enter to submit
                      </span>
                    </div>
                  </div>

                  <textarea
                    id="mock-answer-input"
                    rows={5}
                    value={answerDraft}
                    onChange={(e) => setAnswerDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        void handleSubmitAnswer();
                      }
                    }}
                    placeholder={
                      activeSession.type === 'HR / Behavioral'
                        ? 'Structure your response using STAR (Situation, Task, Action, Result). Speak clearly and own your specific contribution...'
                        : 'Explain your reasoning clearly, cover edge cases, and mention time/space or architecture tradeoffs...'
                    }
                    className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {answerDraft.trim() ? answerDraft.trim().split(/\s+/).length : 0} words
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSubmitAnswer()}
                      disabled={submittingAnswer || !answerDraft.trim()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
                    >
                      {submittingAnswer ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      {submittingAnswer ? 'Grading answer...' : 'Submit Answer'}
                    </button>
                  </div>
                </Card>
              )}

              {/* Final Report */}
              {activeSession.finalReport && (
                <Card padding="lg" className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Interview Debrief Complete
                      </p>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        Final Score: {activeSession.finalReport.averageScore} / 10
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('setup')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Start Another Mock
                    </button>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeSession.finalReport.overallSummary}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <h4 className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Strengths
                      </h4>
                      <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                        {activeSession.finalReport.strengths.map((s, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <h4 className="font-semibold text-amber-700 dark:text-amber-400">
                        Areas to Tighten
                      </h4>
                      <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                        {activeSession.finalReport.weaknesses.map((w, i) => (
                          <li key={i}>• {w}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                      3-Day Improvement Plan
                    </h4>
                    <ol className="space-y-2 text-xs text-slate-800 dark:text-slate-200">
                      {activeSession.finalReport.threeDayPlan.map((step, i) => (
                        <li key={i} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                </Card>
              )}

              <div ref={bottomRef} />
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PAST SESSIONS */}
      {activeTab === 'history' && (
        <div>
          {sessions.length === 0 ? (
            <EmptyState
              icon={<History className="w-5 h-5" />}
              title="No mock interviews saved yet"
              description="Your completed and in-progress mock interviews, turn-by-turn scores, and 3-day plans will appear here."
              action={
                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Start First Mock Interview
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {sessions.map((s) => {
                const answered = s.turns.filter((t) => typeof t.score === 'number').length;
                const avg = computeSessionAverageScore(s);
                return (
                  <Card
                    key={s.id}
                    padding="md"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-blue-600 dark:text-blue-400">
                          {s.type}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{s.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {answered}/{s.maxQuestions} answered
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{s.createdAt.slice(0, 10)}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {s.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {answered > 0 ? `${avg}/10` : 'Unscored'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(s.id);
                          setActiveTab('session');
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {s.status === 'active' ? 'Resume' : 'View Debrief'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(s.id)}
                        aria-label={`Delete ${s.title}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete mock interview?"
        description="This will permanently remove this session transcript and debrief from PrepOS."
        confirmLabel="Delete Session"
        destructive
        onConfirm={handleDeleteSession}
        onClose={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
