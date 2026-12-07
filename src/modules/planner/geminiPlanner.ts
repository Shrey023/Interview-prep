import { generateGeminiJson } from '../../lib/gemini';
import { addDaysToDateKey, getLocalDateKey } from './storage';
import {
  PLANNER_CATEGORIES,
  type PlannerCategory,
  type PlannerTask,
  type TaskPriority,
} from './types';

const PLAN_SCHEMA: Record<string, unknown> = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      dayOffset: {
        type: 'NUMBER',
        description: '0 for today, 1 for tomorrow, 2 for day after tomorrow.',
      },
      title: {
        type: 'STRING',
        description: 'Concrete, actionable study task (max 90 chars).',
      },
      category: {
        type: 'STRING',
        description:
          'One of: JavaScript, C++, Core CS, HR / Behavioral, DSA, SQL, Resume / Applications, Projects, General.',
      },
      priority: {
        type: 'STRING',
        description: 'high, medium, or low.',
      },
      estimatedMinutes: {
        type: 'NUMBER',
        description: 'Realistic duration in minutes (15 to 60).',
      },
    },
    required: ['dayOffset', 'title', 'category', 'priority', 'estimatedMinutes'],
  },
};

function normalizeCategory(raw: unknown): PlannerCategory {
  if (
    typeof raw === 'string' &&
    (PLANNER_CATEGORIES as readonly string[]).includes(raw)
  ) {
    return raw as PlannerCategory;
  }
  return 'General';
}

function normalizePriority(raw: unknown): TaskPriority {
  if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  return 'medium';
}

export async function generateSmartStudyPlan(params: {
  hoursPerDay: number;
  days: 1 | 3;
  focusNote: string;
}): Promise<PlannerTask[]> {
  const prompt = [
    `Create a realistic ${params.days}-day interview preparation task schedule (${params.hoursPerDay} hours/day) for a developer preparing for placement/SDE interviews.`,
    `Candidate weakest areas that MUST receive extra weight: JavaScript, C++, Core CS (OS/DBMS/CN/OOP MCQs), and HR/Behavioral speaking confidence.`,
    params.focusNote.trim() ? `Extra focus requested: ${params.focusNote.trim()}` : '',
    ``,
    `Rules:`,
    `- Return ${params.days === 1 ? '4 to 6' : '9 to 12'} specific, bite-sized tasks (15–45 mins each).`,
    `- Include at least one HR confidence / speaking task per day.`,
    `- Keep dayOffset strictly between 0 and ${params.days - 1}.`,
  ]
    .filter(Boolean)
    .join('\n');

  const rawList = await generateGeminiJson<unknown[]>({
    prompt,
    systemInstruction:
      'You are a pragmatic interview prep coach building a calm, sustainable daily schedule in strict JSON.',
    responseSchema: PLAN_SCHEMA,
    validate: (data): data is unknown[] => Array.isArray(data) && data.length > 0,
  });

  const today = getLocalDateKey();
  const now = new Date().toISOString();
  const tasks: PlannerTask[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.title !== 'string' || !obj.title.trim()) continue;
    const offset = Math.max(
      0,
      Math.min(params.days - 1, Math.round(Number(obj.dayOffset) || 0))
    );
    const mins = Math.max(10, Math.min(90, Math.round(Number(obj.estimatedMinutes) || 25)));
    tasks.push({
      id: `ai-task-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 4)}`,
      title: obj.title.trim(),
      date: addDaysToDateKey(today, offset),
      category: normalizeCategory(obj.category),
      priority: normalizePriority(obj.priority),
      estimatedMinutes: mins,
      done: false,
      completedAt: null,
      createdAt: now,
    });
  }

  if (tasks.length === 0) {
    throw new Error('Gemini returned an empty study plan. Please retry.');
  }
  return tasks;
}
