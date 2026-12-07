import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import { Card, EmptyState, ProgressBar } from '../../components';
import type { SqlTheoryCard, SqlTheoryProgress, TheoryMastery } from './types';

interface SqlTheoryFlashcardsProps {
  cards: SqlTheoryCard[];
  theoryProgress: Record<string, SqlTheoryProgress>;
  onRateCard: (cardId: string, mastery: TheoryMastery) => void;
}

type MasteryFilter = 'all' | 'review-again' | 'unseen' | 'know-it';

export function SqlTheoryFlashcards({
  cards,
  theoryProgress,
  onRateCard,
}: SqlTheoryFlashcardsProps) {
  const [filter, setFilter] = useState<MasteryFilter>('all');
  const [orderSeed, setOrderSeed] = useState(0);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const counts = useMemo(() => {
    let knowIt = 0;
    let reviewAgain = 0;
    let unseen = 0;
    for (const c of cards) {
      const m = theoryProgress[c.id]?.mastery ?? 'unseen';
      if (m === 'know-it') knowIt++;
      else if (m === 'review-again') reviewAgain++;
      else unseen++;
    }
    return { total: cards.length, knowIt, reviewAgain, unseen };
  }, [cards, theoryProgress]);

  const deck = useMemo(() => {
    const filtered = cards.filter((c) => {
      const m = theoryProgress[c.id]?.mastery ?? 'unseen';
      if (filter === 'all') return true;
      return m === filter;
    });

    if (orderSeed === 0) return filtered;

    // Deterministic Fisher-Yates shuffle based on orderSeed
    const copy = [...filtered];
    let s = orderSeed;
    for (let i = copy.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      const j = s % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }, [cards, theoryProgress, filter, orderSeed]);

  const safeIndex = deck.length > 0 ? Math.min(index, deck.length - 1) : 0;
  const activeCard = deck[safeIndex] ?? null;
  const activeMastery: TheoryMastery = activeCard
    ? theoryProgress[activeCard.id]?.mastery ?? 'unseen'
    : 'unseen';

  const handleNext = () => {
    if (deck.length === 0) return;
    setFlipped(false);
    setIndex((prev) => (prev + 1) % deck.length);
  };

  const handlePrev = () => {
    if (deck.length === 0) return;
    setFlipped(false);
    setIndex((prev) => (prev - 1 + deck.length) % deck.length);
  };

  const handleRate = (mastery: TheoryMastery) => {
    if (!activeCard) return;
    onRateCard(activeCard.id, mastery);
    setFlipped(false);
    if (deck.length > 1) {
      setIndex((prev) => (prev + 1) % deck.length);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!activeCard) return;

      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === '1' && flipped) {
        e.preventDefault();
        handleRate('review-again');
      } else if (e.key === '2' && flipped) {
        e.preventDefault();
        handleRate('know-it');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (cards.length === 0) {
    return (
      <EmptyState
        title="No SQL theory cards loaded"
        description="Import prepos_sql_problems.json to load SQL concepts, indexing, transactions, and query execution flashcards."
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Mastery Summary & Controls */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1 max-w-md">
            <ProgressBar
              label="Theory Flashcards Mastered"
              value={counts.knowIt}
              max={counts.total}
              barColorClass="bg-emerald-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${counts.total})` },
                { id: 'review-again', label: `Review again (${counts.reviewAgain})` },
                { id: 'unseen', label: `Unseen (${counts.unseen})` },
                { id: 'know-it', label: `Know it (${counts.knowIt})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setFilter(opt.id);
                  setIndex(0);
                  setFlipped(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  filter === opt.id
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setOrderSeed((s) => s + 1);
                setIndex(0);
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>
          </div>
        </div>
      </Card>

      {/* Active Flashcard */}
      {!activeCard ? (
        <EmptyState
          title="No cards in this filter"
          description="Switch to All cards to review your complete SQL theory deck."
          action={
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setIndex(0);
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Show All Cards
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          <Card padding="lg" className="min-h-[260px] flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">
                Card {safeIndex + 1} of {deck.length}
              </span>
              <span
                className={
                  activeMastery === 'know-it'
                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                    : activeMastery === 'review-again'
                    ? 'font-medium text-amber-700 dark:text-amber-400'
                    : 'text-slate-400'
                }
              >
                {activeMastery === 'know-it'
                  ? 'Know it'
                  : activeMastery === 'review-again'
                  ? 'Review again'
                  : 'Unseen'}
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => setFlipped((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFlipped((v) => !v);
                }
              }}
              className="cursor-pointer select-none py-4 space-y-4 focus:outline-none"
            >
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {flipped ? 'Answer' : 'Question'}
              </p>

              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                {activeCard.question}
              </h3>

              {flipped ? (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {activeCard.answer}
                </div>
              ) : (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 pt-2">
                  <Eye className="w-3.5 h-3.5" />
                  Click card or press Space to reveal answer
                </p>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRate('review-again')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Review again
                </button>
                <button
                  type="button"
                  onClick={() => handleRate('know-it')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Know it
                </button>
              </div>
            </div>
          </Card>

          {/* Compact Deck Index */}
          <Card padding="md" className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              All Questions in Current Deck ({deck.length})
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {deck.map((card, i) => {
                const m = theoryProgress[card.id]?.mastery ?? 'unseen';
                const isCurrent = i === safeIndex;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setIndex(i);
                      setFlipped(false);
                    }}
                    className={`w-full text-left py-2 px-2 flex items-center justify-between gap-3 text-xs rounded transition-colors ${
                      isCurrent
                        ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono text-slate-400 mr-2">{i + 1}.</span>
                      {card.question}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] font-medium ${
                        m === 'know-it'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : m === 'review-again'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {m === 'know-it'
                        ? 'Know it'
                        : m === 'review-again'
                        ? 'Review again'
                        : 'Unseen'}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
