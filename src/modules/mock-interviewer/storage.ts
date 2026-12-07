import type {
  MockDifficulty,
  MockInterviewerSlice,
  MockInterviewSession,
  MockInterviewType,
} from './types';

export const MOCK_INTERVIEW_TYPES: Array<{
  value: MockInterviewType;
  priority?: boolean;
  defaultTopics: string;
  description: string;
}> = [
  {
    value: 'HR / Behavioral',
    priority: true,
    defaultTopics:
      'Self-introduction, STAR stories, weaknesses, teamwork conflict, ownership, company fit, confidence & clarity',
    description: 'Extra-weight confidence & STAR communication coaching',
  },
  {
    value: 'JavaScript',
    priority: true,
    defaultTopics:
      'Closures, event loop, microtasks vs macrotasks, promises/async-await, this binding, prototypes, hoisting, React internals',
    description: 'Deep JS runtime, async pitfalls, and output-based questions',
  },
  {
    value: 'C++',
    priority: true,
    defaultTopics:
      'Pointers & references, RAII, smart pointers, virtual functions & vtable, move semantics, STL internals, memory management',
    description: 'Memory model, OOP internals, and modern C++ tradeoffs',
  },
  {
    value: 'Core CS (OS / DBMS / CN / OOP)',
    priority: true,
    defaultTopics:
      'Deadlocks, scheduling, virtual memory, ACID & isolation levels, B+ trees, TCP vs UDP, HTTP/TLS, SOLID & polymorphism',
    description: 'Placement-critical OS, DBMS, Networks, and OOP fundamentals',
  },
  {
    value: 'DSA / Problem Solving',
    defaultTopics:
      'Arrays & Hashing, Two Pointers, Sliding Window, Trees, Graphs, Dynamic Programming, complexity tradeoffs',
    description: 'Think-aloud problem solving, optimal patterns, and Big-O analysis',
  },
  {
    value: 'SQL & Database Design',
    defaultTopics:
      'Window functions, CTEs, self joins, NULL edge cases, indexing, query plans, schema normalization',
    description: 'Practical query writing and database performance reasoning',
  },
  {
    value: 'Project Deep-Dive',
    defaultTopics:
      'Architecture decisions, bottlenecks, tradeoffs, debugging war stories, metrics & impact',
    description: 'Grill session grounded in one of your Project Vault entries',
  },
  {
    value: 'Mixed Full Loop',
    defaultTopics:
      'JavaScript, C++, Core CS, DSA reasoning, SQL, and HR behavioral follow-ups',
    description: 'Realistic blended placement interview round',
  },
];

export const MOCK_DIFFICULTIES: MockDifficulty[] = [
  'Entry-level / Placement',
  'Mid-level',
  'Strict / Bar-Raiser',
];

export function createInitialMockInterviewerSlice(): MockInterviewerSlice {
  return {
    sessions: [],
  };
}

export function computeSessionAverageScore(session: MockInterviewSession): number {
  const scored = session.turns.filter((t) => typeof t.score === 'number');
  if (scored.length === 0) return 0;
  const total = scored.reduce((sum, t) => sum + (t.score ?? 0), 0);
  return Math.round((total / scored.length) * 10) / 10;
}

export function createMockSession(params: {
  type: MockInterviewType;
  difficulty: MockDifficulty;
  role: string;
  company: string;
  topics: string;
  maxQuestions: number;
  projectId?: string;
  projectName?: string;
}): MockInterviewSession {
  const now = new Date().toISOString();
  const companyPart = params.company.trim() ? ` @ ${params.company.trim()}` : '';
  const projectPart = params.projectName ? ` (${params.projectName})` : '';
  return {
    id: `mock-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: `${params.type}${projectPart}${companyPart}`,
    type: params.type,
    difficulty: params.difficulty,
    role: params.role.trim() || 'Software Developer / SDE',
    company: params.company.trim() || 'Tech Company',
    topics: params.topics.trim(),
    projectId: params.projectId,
    projectName: params.projectName,
    maxQuestions: params.maxQuestions,
    status: 'active',
    turns: [],
    createdAt: now,
    updatedAt: now,
  };
}
