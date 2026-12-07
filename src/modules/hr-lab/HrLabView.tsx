import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Mic,
  Play,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  Card,
  EmptyState,
  Modal,
  ProgressBar,
  Tabs,
  Timer,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import { HrAnswerStudioModal } from './HrAnswerStudioModal';
import { HrPitchRehearsalPane } from './HrPitchRehearsalPane';
import { HrStarBankPane } from './HrStarBankPane';
import { HR_CATEGORIES } from './seedHrData';
import {
  createInitialHrLabSlice,
  isQuestionPrepared,
} from './storage';
import type {
  HrCategory,
  HrFramework,
  HrLabSlice,
  HrQuestion,
  PitchScript,
  StarStory,
} from './types';

export function HrLabView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<HrLabSlice>(moduleId, createInitialHrLabSlice());
  const questions = slice?.questions ?? [];
  const starStories = slice?.starStories ?? [];
  const pitch = slice?.pitch ?? createInitialHrLabSlice().pitch;

  const [activeTab, setActiveTab] = useState<'bank' | 'stories' | 'pitch' | 'drill'>('bank');

  // Question Bank filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [confidenceFilter, setConfidenceFilter] = useState<
    'all' | 'needs-work' | 'confident' | 'unpracticed'
  >('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  // Studio & Add Question modals
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newCategory, setNewCategory] = useState<HrCategory>('Teamwork & Conflict');
  const [newFramework, setNewFramework] = useState<HrFramework>('STAR');
  const [newWhy, setNewWhy] = useState('');

  // Rapid-Fire Drill State
  const [drillIndex, setDrillIndex] = useState(0);
  const [showDrillNotes, setShowDrillNotes] = useState(false);

  const activeQuestion = useMemo(
    () => questions.find((q) => q.id === activeQuestionId) ?? null,
    [questions, activeQuestionId]
  );

  // Metrics
  const stats = useMemo(() => {
    const prepared = questions.filter(isQuestionPrepared).length;
    const confident = questions.filter((q) => q.confidenceRating >= 4).length;
    const rated = questions.filter((q) => q.confidenceRating > 0);
    const avgConfidence =
      rated.length > 0
        ? Math.round(
            (rated.reduce((sum, q) => sum + q.confidenceRating, 0) / rated.length) * 10
          ) / 10
        : null;
    return {
      total: questions.length,
      prepared,
      confident,
      avgConfidence,
      storiesCount: starStories.length,
    };
  }, [questions, starStories.length]);

  const filteredQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questions.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (bookmarkedOnly && !item.bookmarked) return false;
      if (confidenceFilter === 'needs-work' && item.confidenceRating >= 4) return false;
      if (confidenceFilter === 'confident' && item.confidenceRating < 4) return false;
      if (confidenceFilter === 'unpracticed' && item.practiceCount > 0) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.whyInterviewersAsk.toLowerCase().includes(q)
      );
    });
  }, [questions, search, categoryFilter, confidenceFilter, bookmarkedOnly]);

  // Rapid-fire queue: prioritize lowest confidence & least practiced questions
  const drillQueue = useMemo(() => {
    return [...questions].sort((a, b) => {
      if (a.confidenceRating !== b.confidenceRating) {
        return a.confidenceRating - b.confidenceRating;
      }
      return a.practiceCount - b.practiceCount;
    });
  }, [questions]);

  const currentDrillQuestion =
    drillQueue.length > 0 ? drillQueue[drillIndex % drillQueue.length] : null;

  const handleUpdateQuestion = (id: string, patch: Partial<HrQuestion>) => {
    setModuleSlice<HrLabSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialHrLabSlice();
      return {
        ...base,
        questions: base.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
      };
    });
  };

  const handleAddQuestion = () => {
    if (!newQuestionText.trim()) {
      showToast('Enter the HR question text.', { variant: 'error' });
      return;
    }
    const created: HrQuestion = {
      id: `hr-custom-${Date.now().toString(36)}`,
      category: newCategory,
      question: newQuestionText.trim(),
      whyInterviewersAsk:
        newWhy.trim() ||
        'Assesses self-awareness, structured communication, and composure.',
      commonPitfall:
        'Giving vague generalities instead of a specific real example.',
      framework: newFramework,
      draftAnswer: '',
      starSituation: '',
      starTask: '',
      starAction: '',
      starResult: '',
      confidenceRating: 0,
      practiceCount: 0,
      lastPracticedAt: null,
      bookmarked: false,
    };
    setModuleSlice<HrLabSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialHrLabSlice();
      return {
        ...base,
        questions: [created, ...base.questions],
      };
    });
    setNewQuestionText('');
    setNewWhy('');
    setAddModalOpen(false);
    setActiveQuestionId(created.id);
    showToast('Added custom HR question.', { variant: 'success' });
  };

  const handleSaveStory = (story: StarStory) => {
    setModuleSlice<HrLabSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialHrLabSlice();
      const exists = base.starStories.some((s) => s.id === story.id);
      return {
        ...base,
        starStories: exists
          ? base.starStories.map((s) => (s.id === story.id ? story : s))
          : [story, ...base.starStories],
      };
    });
  };

  const handleDeleteStory = (id: string) => {
    setModuleSlice<HrLabSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialHrLabSlice();
      return {
        ...base,
        starStories: base.starStories.filter((s) => s.id !== id),
      };
    });
    showToast('STAR story removed.', { variant: 'info' });
  };

  const handleUpdatePitch = (patch: Partial<PitchScript>) => {
    setModuleSlice<HrLabSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialHrLabSlice();
      return {
        ...base,
        pitch: { ...base.pitch, ...patch },
      };
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            HR Confidence Lab
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Dedicated workspace to build calm, grounded confidence for HR & behavioral rounds through STAR stories, timed speaking drills, and Gemini coaching.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDrillIndex(0);
            setShowDrillNotes(false);
            setActiveTab('drill');
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          Start Rapid-Fire Drill
        </button>
      </div>

      {/* Confidence Progress Summary */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Answers Drafted</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {stats.prepared} / {stats.total}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">High Confidence (4–5)</p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {stats.confident} / {stats.total}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Avg Confidence</p>
              <p className="text-lg font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                {stats.avgConfidence !== null ? `${stats.avgConfidence} / 5` : 'Unrated'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">STAR Stories</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {stats.storiesCount}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-64">
            <ProgressBar
              label="HR Readiness (Confident 4–5/5)"
              value={stats.confident}
              max={stats.total}
              barColorClass="bg-emerald-600"
            />
          </div>
        </div>
      </Card>

      {/* Tabs */}
      <Tabs
        variant="underline"
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'bank' | 'stories' | 'pitch' | 'drill')}
        tabs={[
          { id: 'bank', label: 'HR Question Bank', count: questions.length },
          { id: 'stories', label: 'STAR Story Bank', count: starStories.length },
          { id: 'pitch', label: '60-Second Pitch' },
          { id: 'drill', label: 'Rapid-Fire Speaking Drill' },
        ]}
      />

      {/* TAB 1: HR QUESTION BANK */}
      {activeTab === 'bank' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search HR questions or themes..."
                aria-label="Search HR questions"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              >
                <option value="all">All categories</option>
                {HR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={confidenceFilter}
                onChange={(e) =>
                  setConfidenceFilter(
                    e.target.value as 'all' | 'needs-work' | 'confident' | 'unpracticed'
                  )
                }
                aria-label="Filter by confidence"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              >
                <option value="all">All confidence levels</option>
                <option value="needs-work">Needs work (0–3)</option>
                <option value="confident">Confident (4–5)</option>
                <option value="unpracticed">Unpracticed yet</option>
              </select>

              <button
                type="button"
                onClick={() => setBookmarkedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                  bookmarkedOnly
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                Bookmarked
              </button>

              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Question
              </button>
            </div>
          </div>

          {filteredQuestions.length === 0 ? (
            <EmptyState
              icon={<Mic className="w-5 h-5" />}
              title="No HR questions match your filters"
              description="Reset filters or add a company-specific behavioral question."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('all');
                    setConfidenceFilter('all');
                    setBookmarkedOnly(false);
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Reset Filters
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredQuestions.map((q) => {
                const prepared = isQuestionPrepared(q);
                return (
                  <Card
                    key={q.id}
                    padding="md"
                    interactive
                    onClick={() => setActiveQuestionId(q.id)}
                    className="flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-blue-600 dark:text-blue-400">
                            {q.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{q.framework}</span>
                          {prepared && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Drafted
                              </span>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUpdateQuestion(q.id, { bookmarked: !q.bookmarked });
                          }}
                          aria-label={`Bookmark ${q.question}`}
                          className={`p-1 rounded ${
                            q.bookmarked
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-400'
                          }`}
                        >
                          <Bookmark
                            className={`w-4 h-4 ${q.bookmarked ? 'fill-current' : ''}`}
                          />
                        </button>
                      </div>

                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {q.question}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {q.whyInterviewersAsk}
                      </p>
                    </div>

                    <div
                      className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-slate-400 mr-0.5">Confidence:</span>
                        {([1, 2, 3, 4, 5] as const).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() =>
                              handleUpdateQuestion(q.id, { confidenceRating: lvl })
                            }
                            aria-label={`Rate confidence ${lvl} out of 5`}
                            className={`w-6 h-6 rounded text-[11px] font-mono font-semibold border transition-colors ${
                              q.confidenceRating === lvl
                                ? lvl >= 4
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : lvl === 3
                                  ? 'border-amber-500 bg-amber-500 text-white'
                                  : 'border-rose-600 bg-rose-600 text-white'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-blue-500'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveQuestionId(q.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Draft & Coach
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STAR STORY BANK */}
      {activeTab === 'stories' && (
        <HrStarBankPane
          stories={starStories}
          onSaveStory={handleSaveStory}
          onDeleteStory={handleDeleteStory}
        />
      )}

      {/* TAB 3: 60-SECOND PITCH */}
      {activeTab === 'pitch' && (
        <HrPitchRehearsalPane pitch={pitch} onUpdatePitch={handleUpdatePitch} />
      )}

      {/* TAB 4: RAPID-FIRE CONFIDENCE DRILL */}
      {activeTab === 'drill' && currentDrillQuestion && (
        <Card padding="lg" className="max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Drill {(drillIndex % drillQueue.length) + 1} of {drillQueue.length} · Prioritizing lowest-confidence questions
            </span>
            <span className="font-medium text-blue-600 dark:text-blue-400">
              {currentDrillQuestion.category} · {currentDrillQuestion.framework}
            </span>
          </div>

          <div className="space-y-3 py-2">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
              {currentDrillQuestion.question}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Speak your answer out loud for 60–90 seconds as if the interviewer is in front of you. Pause cleanly instead of using filler words.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950">
            <Timer
              key={currentDrillQuestion.id}
              mode="countdown"
              initialSeconds={90}
              label="90s Speak Timer"
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowDrillNotes((v) => !v)}
                className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600"
              >
                {showDrillNotes ? 'Hide my draft' : 'Peek at my draft / tips'}
              </button>
              <button
                type="button"
                onClick={() => setActiveQuestionId(currentDrillQuestion.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Open Full Studio
              </button>
            </div>
          </div>

          {showDrillNotes && (
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <p className="text-slate-600 dark:text-slate-400">
                <strong className="text-slate-800 dark:text-slate-200">Goal: </strong>
                {currentDrillQuestion.whyInterviewersAsk}
              </p>
              {currentDrillQuestion.draftAnswer ? (
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap pt-2 border-t border-slate-100 dark:border-slate-800">
                  {currentDrillQuestion.draftAnswer}
                </p>
              ) : (
                <p className="text-slate-400 italic">
                  No written draft yet — open Full Studio to outline it with STAR.
                </p>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                How confident did that feel?
              </span>
              {([1, 2, 3, 4, 5] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    handleUpdateQuestion(currentDrillQuestion.id, {
                      confidenceRating: lvl,
                      practiceCount: currentDrillQuestion.practiceCount + 1,
                      lastPracticedAt: new Date().toISOString(),
                    });
                    showToast(`Logged drill (confidence ${lvl}/5).`, {
                      variant: 'success',
                    });
                  }}
                  className={`w-7 h-7 rounded-md font-mono font-semibold border transition-colors ${
                    currentDrillQuestion.confidenceRating === lvl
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
                onClick={() => {
                  handleUpdateQuestion(currentDrillQuestion.id, {
                    practiceCount: currentDrillQuestion.practiceCount + 1,
                    lastPracticedAt: new Date().toISOString(),
                  });
                  setShowDrillNotes(false);
                  setDrillIndex((i) => i + 1);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Done · Next Question
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Answer Studio Modal */}
      <HrAnswerStudioModal
        question={activeQuestion}
        onClose={() => setActiveQuestionId(null)}
        onUpdateQuestion={handleUpdateQuestion}
      />

      {/* Add Custom Question Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Custom HR Question"
        subtitle="Add company-specific behavioral or HR questions to draft and rehearse."
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddQuestion}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Add Question
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Question *
            </label>
            <textarea
              rows={2}
              value={newQuestionText}
              onChange={(e) => setNewQuestionText(e.target.value)}
              placeholder="e.g., Tell me about a time you had to push back on a requirement."
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as HrCategory)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {HR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Answer Framework
              </label>
              <select
                value={newFramework}
                onChange={(e) => setNewFramework(e.target.value as HrFramework)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="STAR">STAR</option>
                <option value="Present-Past-Future">Present-Past-Future</option>
                <option value="Direct">Direct</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              What the interviewer is looking for (optional)
            </label>
            <input
              type="text"
              value={newWhy}
              onChange={(e) => setNewWhy(e.target.value)}
              placeholder="e.g., Checks composure and clear reasoning under pushback"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
