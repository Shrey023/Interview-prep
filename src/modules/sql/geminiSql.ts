import { generateGeminiJson, generateGeminiText } from '../../lib/gemini';
import type { SqlClassicQuery, SqlDifficulty } from './types';

export interface GeneratedSqlQuestionDraft {
  title: string;
  difficulty: SqlDifficulty;
  concepts: string[];
  question: string;
  solution: string;
  note: string;
}

const SQL_QUESTIONS_SCHEMA: Record<string, unknown> = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING', description: 'Short descriptive query title.' },
      difficulty: { type: 'STRING', description: 'Easy, Medium, or Hard.' },
      concepts: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'SQL concepts tested (e.g., DENSE_RANK, CTE, LEFT JOIN).',
      },
      question: { type: 'STRING', description: 'Clear problem statement referencing the sample schema.' },
      solution: { type: 'STRING', description: 'Clean, standard SQL query solution.' },
      note: { type: 'STRING', description: 'Short interview tip, edge case, or dialect note.' },
    },
    required: ['title', 'difficulty', 'concepts', 'question', 'solution', 'note'],
  },
};

function normalizeDiff(raw: unknown): SqlDifficulty {
  if (raw === 'Easy' || raw === 'Medium' || raw === 'Hard') return raw;
  return 'Medium';
}

/**
 * Generates 5 new SQL interview questions on a topic using strict JSON schema.
 */
export async function generateFiveSqlQuestions(params: {
  topic: string;
  sampleSchema: string;
}): Promise<GeneratedSqlQuestionDraft[]> {
  const prompt = [
    `Generate exactly 5 realistic SQL interview questions on the topic: "${params.topic}".`,
    params.sampleSchema
      ? `Use these sample tables wherever appropriate:\n${params.sampleSchema}`
      : 'Use clean standard e-commerce/employee tables (employees, departments, customers, orders, logins).',
    ``,
    `Rules:`,
    `- Return exactly 5 objects.`,
    `- Mix practical Easy/Medium/Hard interview queries that test NULL handling, ties, or grouping traps.`,
    `- Provide clean, readable ANSI/PostgreSQL SQL solutions and a helpful dialect/edge-case note.`,
  ].join('\n');

  const rawList = await generateGeminiJson<unknown[]>({
    prompt,
    systemInstruction:
      'You are a senior database interviewer generating practical SQL interview problems in strict JSON.',
    responseSchema: SQL_QUESTIONS_SCHEMA,
    validate: (data): data is unknown[] => Array.isArray(data) && data.length > 0,
  });

  const validated: GeneratedSqlQuestionDraft[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.title !== 'string' ||
      !obj.title.trim() ||
      typeof obj.question !== 'string' ||
      !obj.question.trim() ||
      typeof obj.solution !== 'string' ||
      !obj.solution.trim()
    ) {
      continue;
    }
    validated.push({
      title: obj.title.trim(),
      difficulty: normalizeDiff(obj.difficulty),
      concepts: Array.isArray(obj.concepts)
        ? obj.concepts.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        : [params.topic],
      question: obj.question.trim(),
      solution: obj.solution.trim(),
      note: typeof obj.note === 'string' ? obj.note.trim() : '',
    });
  }

  if (validated.length === 0) {
    throw new Error('Gemini returned SQL questions that failed validation. Please retry.');
  }
  return validated;
}

export function draftsToClassicQueries(
  drafts: GeneratedSqlQuestionDraft[]
): SqlClassicQuery[] {
  return drafts.map((d, idx) => ({
    id: `q-ai-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    title: d.title,
    difficulty: d.difficulty,
    concepts: d.concepts,
    question: d.question,
    solution: d.solution,
    note: d.note,
  }));
}

/**
 * Reviews a user's SQL query for correctness, edge cases, and optimization.
 */
export async function reviewSqlQueryWithGemini(params: {
  query: string;
  problemContext?: string;
  sampleSchema?: string;
}): Promise<string> {
  const prompt = [
    `Review the following candidate SQL query as a technical interviewer.`,
    params.problemContext?.trim()
      ? `Problem statement:\n${params.problemContext.trim()}\n`
      : '',
    params.sampleSchema?.trim()
      ? `Schema reference:\n${params.sampleSchema.trim()}\n`
      : '',
    `Candidate SQL Query:\n\`\`\`sql\n${params.query.trim()}\n\`\`\``,
    ``,
    `Respond in concise Markdown with these exact sections:`,
    `## Correctness Verdict`,
    `## Edge Cases Checked (NULLs, ties, duplicates, empty sets)`,
    `## Optimisation & Indexing Suggestions`,
    `## Improved Query (if applicable)`,
  ]
    .filter(Boolean)
    .join('\n');

  return generateGeminiText({
    prompt,
    systemInstruction:
      'You are a strict but supportive SQL interviewer. Give accurate, concrete feedback on SQL semantics, NULL behavior, tie-breaking, and index usage.',
  });
}
