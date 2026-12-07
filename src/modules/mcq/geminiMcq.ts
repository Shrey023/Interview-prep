import { generateGeminiJson } from '../../lib/gemini';
import {
  MCQ_SUBJECTS,
  type McqDifficulty,
  type McqQuestion,
  type McqSubject,
} from './types';

export interface GeneratedMcqDraft {
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  topic: string;
  difficulty: McqDifficulty;
}

const VALID_DIFFICULTIES = new Set<McqDifficulty>(['Easy', 'Medium', 'Hard']);

function normalizeDifficulty(raw: unknown): McqDifficulty {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (clean === 'easy') return 'Easy';
    if (clean === 'hard') return 'Hard';
    if (clean === 'medium') return 'Medium';
  }
  return 'Medium';
}

function isValidDraftItem(raw: unknown): raw is GeneratedMcqDraft {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.question !== 'string' || !obj.question.trim()) return false;
  if (typeof obj.explanation !== 'string' || !obj.explanation.trim()) return false;
  if (typeof obj.topic !== 'string' || !obj.topic.trim()) return false;
  if (!Array.isArray(obj.options) || obj.options.length !== 4) return false;
  if (obj.options.some((o) => typeof o !== 'string' || !o.trim())) return false;
  if (
    typeof obj.correctIndex !== 'number' ||
    !Number.isInteger(obj.correctIndex) ||
    obj.correctIndex < 0 ||
    obj.correctIndex > 3
  ) {
    return false;
  }
  return true;
}

const MCQ_ARRAY_SCHEMA: Record<string, unknown> = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      question: {
        type: 'STRING',
        description: 'Clear, unambiguous technical interview multiple-choice question.',
      },
      options: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'Exactly 4 distinct answer choices.',
      },
      correctIndex: {
        type: 'INTEGER',
        description: 'Zero-based index (0, 1, 2, or 3) of the single correct option.',
      },
      explanation: {
        type: 'STRING',
        description: 'Concise, accurate explanation of why the correct option is right and common pitfalls.',
      },
      topic: {
        type: 'STRING',
        description: 'Specific sub-topic name.',
      },
      difficulty: {
        type: 'STRING',
        description: 'One of Easy, Medium, or Hard.',
      },
    },
    required: ['question', 'options', 'correctIndex', 'explanation', 'topic', 'difficulty'],
  },
};

/**
 * Generates 10 MCQs on a topic via the server-side Gemini JSON endpoint,
 * strictly validating every returned item before preview.
 */
export async function generateTenMcqsWithGemini(params: {
  subject: McqSubject;
  topic: string;
  difficulty: 'Mixed' | McqDifficulty;
}): Promise<GeneratedMcqDraft[]> {
  const difficultyDirective =
    params.difficulty === 'Mixed'
      ? 'Mix of Easy (3), Medium (5), and Hard (2) interview difficulty.'
      : `All questions should be ${params.difficulty} interview difficulty.`;

  const prompt = [
    `Generate exactly 10 high-quality multiple-choice interview questions for a software developer preparing for placement/SDE interviews.`,
    `Subject: ${params.subject}`,
    `Topic: ${params.topic}`,
    `Difficulty: ${difficultyDirective}`,
    `Rules:`,
    `- Every question must have exactly 4 distinct options.`,
    `- Exactly one option must be unambiguously correct.`,
    `- correctIndex must be an integer 0, 1, 2, or 3 matching the correct option.`,
    `- Include realistic code snippets or edge cases where relevant (especially for JavaScript, C++, SQL, and Core CS).`,
    `- Keep explanations crisp (2-3 sentences).`,
  ].join('\n');

  const rawList = await generateGeminiJson<unknown[]>({
    prompt,
    systemInstruction:
      'You are a senior software engineering interviewer generating accurate, placement-grade multiple-choice questions in strict JSON.',
    responseSchema: MCQ_ARRAY_SCHEMA,
    validate: (data): data is unknown[] => Array.isArray(data) && data.length > 0,
  });

  const validated: GeneratedMcqDraft[] = [];
  for (const item of rawList) {
    if (!isValidDraftItem(item)) continue;
    validated.push({
      question: item.question.trim(),
      options: item.options.map((o) => o.trim()) as [string, string, string, string],
      correctIndex: item.correctIndex,
      explanation: item.explanation.trim(),
      topic: item.topic.trim() || params.topic.trim(),
      difficulty: VALID_DIFFICULTIES.has(item.difficulty)
        ? item.difficulty
        : normalizeDifficulty(item.difficulty),
    });
  }

  if (validated.length === 0) {
    throw new Error('Gemini returned questions that failed schema validation. Please retry.');
  }

  return validated;
}

export interface BulkImportResult {
  valid: McqQuestion[];
  skipped: number;
  error?: string;
}

/**
 * Safely parses a bulk JSON array (or { questions: [...] } wrapper) into validated McqQuestions.
 * Never evaluates code; validates every field explicitly.
 */
export function parseBulkMcqJson(
  rawText: string,
  defaultSubject: McqSubject
): BulkImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: [], skipped: 0, error: 'Invalid JSON syntax. Check brackets and quotes.' };
  }

  const arr = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).questions)
      ? ((parsed as Record<string, unknown>).questions as unknown[])
      : null;

  if (!arr) {
    return {
      valid: [],
      skipped: 0,
      error: 'Expected a JSON array of question objects (or { "questions": [...] }).',
    };
  }

  const subjectSet = new Set<string>(MCQ_SUBJECTS);
  const now = new Date().toISOString();
  const valid: McqQuestion[] = [];
  let skipped = 0;

  arr.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      skipped++;
      return;
    }
    const obj = raw as Record<string, unknown>;
    if (!isValidDraftItem({ ...obj, topic: typeof obj.topic === 'string' && obj.topic.trim() ? obj.topic : 'General' })) {
      skipped++;
      return;
    }

    const subj =
      typeof obj.subject === 'string' && subjectSet.has(obj.subject.trim())
        ? (obj.subject.trim() as McqSubject)
        : defaultSubject;

    valid.push({
      id: `mcq-imp-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      subject: subj,
      topic: typeof obj.topic === 'string' && obj.topic.trim() ? obj.topic.trim() : 'General',
      difficulty: normalizeDifficulty(obj.difficulty),
      question: String(obj.question).trim(),
      options: (obj.options as string[]).map((o) => o.trim()) as [string, string, string, string],
      correctIndex: obj.correctIndex as 0 | 1 | 2 | 3,
      explanation: String(obj.explanation).trim(),
      isUserCreated: true,
      source: 'import',
      createdAt: now,
    });
  });

  if (valid.length === 0) {
    return {
      valid: [],
      skipped,
      error:
        'No valid MCQs found. Each item needs: question, options (array of 4 strings), correctIndex (0-3), explanation.',
    };
  }

  return { valid, skipped };
}
