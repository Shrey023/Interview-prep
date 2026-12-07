import { generateGeminiJson } from '../../lib/gemini';
import type { ProjectItem } from '../projects/types';
import type { MockFinalReport, MockInterviewSession } from './types';

export interface FirstQuestionResult {
  question: string;
  focusArea: string;
}

export interface TurnEvaluationResult {
  score: number;
  whatWasGood: string;
  whatWasMissing: string;
  idealShortAnswer: string;
  hrCoachingTip: string;
  nextQuestion?: string;
  nextFocusArea?: string;
}

const FIRST_QUESTION_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    question: {
      type: 'STRING',
      description: 'The first interview question to ask the candidate (one clear question only).',
    },
    focusArea: {
      type: 'STRING',
      description: 'Short 2-4 word label of the topic or skill being tested.',
    },
  },
  required: ['question', 'focusArea'],
};

const EVALUATION_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    score: {
      type: 'NUMBER',
      description: 'Honest score from 0 to 10.',
    },
    whatWasGood: {
      type: 'STRING',
      description: 'Specific strengths in the candidate answer (1-3 crisp sentences).',
    },
    whatWasMissing: {
      type: 'STRING',
      description: 'Concrete gaps, inaccuracies, or missed nuances (1-3 crisp sentences).',
    },
    idealShortAnswer: {
      type: 'STRING',
      description: 'Concise model answer a strong candidate would give in an interview.',
    },
    hrCoachingTip: {
      type: 'STRING',
      description:
        'For HR/Behavioral rounds, specific coaching on confidence, tone, and STAR structure; for technical rounds, a communication/delivery tip.',
    },
    nextQuestion: {
      type: 'STRING',
      description:
        'Next single interview question (adapt difficulty up if score >= 8, scaffold/probe deeper if score <= 5). Empty string if this was the final question.',
    },
    nextFocusArea: {
      type: 'STRING',
      description: 'Short 2-4 word label of the next question focus area.',
    },
  },
  required: [
    'score',
    'whatWasGood',
    'whatWasMissing',
    'idealShortAnswer',
    'hrCoachingTip',
    'nextQuestion',
    'nextFocusArea',
  ],
};

const FINAL_REPORT_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    overallSummary: {
      type: 'STRING',
      description: 'Calm, realistic 2-3 sentence assessment of interview readiness.',
    },
    strengths: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '3 to 4 concrete strengths demonstrated during the interview.',
    },
    weaknesses: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '3 to 4 specific gaps or areas needing work.',
    },
    threeDayPlan: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description:
        'Exactly 3 actionable items labeled Day 1, Day 2, and Day 3 to close the biggest gaps fast.',
    },
  },
  required: ['overallSummary', 'strengths', 'weaknesses', 'threeDayPlan'],
};

function buildProjectContextBlock(project?: ProjectItem): string {
  if (!project) return '';
  return [
    `Project Deep-Dive Context:`,
    `- Name: ${project.name}`,
    `- Description: ${project.description}`,
    `- Tech Stack: ${project.techStack.join(', ')}`,
    `- Candidate Role: ${project.role}`,
    `- Challenges: ${project.challenges}`,
    `- Metrics/Impact: ${project.metrics}`,
    `- Architecture Decisions: ${project.architectureDecisions}`,
  ].join('\n');
}

export async function generateFirstMockQuestion(
  session: MockInterviewSession,
  project?: ProjectItem
): Promise<FirstQuestionResult> {
  const isHr = session.type === 'HR / Behavioral';
  const prompt = [
    `You are conducting a ${session.type} interview for a ${session.role} role at ${session.company}.`,
    `Difficulty: ${session.difficulty}.`,
    `Topics to cover: ${session.topics}.`,
    `Candidate profile: Placement/job-seeking developer whose weakest areas are JavaScript, C++, Core CS, and HR round confidence.`,
    buildProjectContextBlock(project),
    ``,
    `Generate Question 1 of ${session.maxQuestions}.`,
    isHr
      ? `Start with an engaging, realistic HR/behavioral opener that evaluates confidence, clarity, and structure without feeling hostile.`
      : `Ask ONE crisp, practical interview question directly relevant to the topics. Do not include greetings, numbering, or multiple sub-questions.`,
  ]
    .filter(Boolean)
    .join('\n');

  const data = await generateGeminiJson<Record<string, unknown>>({
    prompt,
    systemInstruction:
      'You are a strict but supportive technical and HR interviewer. Ask one clear, realistic interview question at a time in strict JSON.',
    responseSchema: FIRST_QUESTION_SCHEMA,
    validate: (raw): raw is Record<string, unknown> =>
      Boolean(
        raw &&
          typeof raw === 'object' &&
          typeof (raw as Record<string, unknown>).question === 'string' &&
          ((raw as Record<string, unknown>).question as string).trim().length > 0
      ),
  });

  return {
    question: String(data.question).trim(),
    focusArea:
      typeof data.focusArea === 'string' && data.focusArea.trim()
        ? data.focusArea.trim()
        : session.type,
  };
}

export async function evaluateMockAnswer(params: {
  session: MockInterviewSession;
  currentQuestion: string;
  userAnswer: string;
  questionNumber: number;
  project?: ProjectItem;
}): Promise<TurnEvaluationResult> {
  const { session, currentQuestion, userAnswer, questionNumber, project } = params;
  const isFinalQuestion = questionNumber >= session.maxQuestions;
  const isHr = session.type === 'HR / Behavioral';

  const priorTranscript = session.turns
    .filter((t) => t.userAnswer)
    .slice(-4)
    .map(
      (t) =>
        `Q${t.questionNumber}: ${t.question}\nA: ${t.userAnswer}\nScore: ${t.score ?? 'N/A'}/10`
    )
    .join('\n---\n');

  const prompt = [
    `Role: ${session.role} at ${session.company}. Round: ${session.type}. Difficulty: ${session.difficulty}.`,
    `Topics: ${session.topics}.`,
    buildProjectContextBlock(project),
    priorTranscript ? `Recent turns (avoid repeating these topics):\n${priorTranscript}` : '',
    ``,
    `Current Question (#${questionNumber} of ${session.maxQuestions}):`,
    currentQuestion,
    ``,
    `Candidate Answer:`,
    userAnswer,
    ``,
    `Instructions:`,
    `- Score fairly from 0 to 10 (10 = exceptional, 7 = solid hireable, 5 = partial, <=3 = major gaps).`,
    `- Give concrete, actionable feedback for whatWasGood, whatWasMissing, and idealShortAnswer.`,
    isHr
      ? `- In hrCoachingTip, specifically evaluate STAR structure (Situation/Task/Action/Result), confidence level, and whether any apologetic/hedging phrasing weakened the answer.`
      : `- In hrCoachingTip, give one sharp communication tip on how to sound clearer and more structured explaining this technical concept aloud.`,
    isFinalQuestion
      ? `- This was the final question (#${questionNumber}). Set nextQuestion to "" and nextFocusArea to "".`
      : `- Generate nextQuestion (#${questionNumber + 1} of ${session.maxQuestions}). Increase difficulty if score >= 8; probe fundamentals or give a realistic follow-up if score <= 5. Ask ONE question only.`,
  ]
    .filter(Boolean)
    .join('\n');

  const data = await generateGeminiJson<Record<string, unknown>>({
    prompt,
    systemInstruction:
      'You are a strict but supportive senior interviewer. Return honest, structured interview evaluations in strict JSON.',
    responseSchema: EVALUATION_SCHEMA,
    validate: (raw): raw is Record<string, unknown> => {
      if (!raw || typeof raw !== 'object') return false;
      const obj = raw as Record<string, unknown>;
      return (
        typeof obj.score === 'number' &&
        typeof obj.whatWasGood === 'string' &&
        typeof obj.whatWasMissing === 'string' &&
        typeof obj.idealShortAnswer === 'string'
      );
    },
  });

  const clampedScore = Math.max(0, Math.min(10, Math.round(Number(data.score) * 10) / 10));
  const nextQ =
    !isFinalQuestion && typeof data.nextQuestion === 'string'
      ? data.nextQuestion.trim()
      : '';

  return {
    score: clampedScore,
    whatWasGood: String(data.whatWasGood).trim(),
    whatWasMissing: String(data.whatWasMissing).trim(),
    idealShortAnswer: String(data.idealShortAnswer).trim(),
    hrCoachingTip:
      typeof data.hrCoachingTip === 'string' ? data.hrCoachingTip.trim() : '',
    nextQuestion: nextQ || undefined,
    nextFocusArea:
      typeof data.nextFocusArea === 'string' && data.nextFocusArea.trim()
        ? data.nextFocusArea.trim()
        : undefined,
  };
}

export async function generateMockFinalReport(
  session: MockInterviewSession
): Promise<MockFinalReport> {
  const answered = session.turns.filter((t) => typeof t.score === 'number');
  const averageScore =
    answered.length > 0
      ? Math.round(
          (answered.reduce((sum, t) => sum + (t.score ?? 0), 0) / answered.length) *
            10
        ) / 10
      : 0;

  const transcript = answered
    .map(
      (t) =>
        `Q${t.questionNumber} (${t.focusArea ?? session.type}): ${t.question}\nAnswer: ${t.userAnswer}\nScore: ${t.score}/10\nGaps: ${t.whatWasMissing}`
    )
    .join('\n\n');

  const prompt = [
    `Summarize this completed ${session.type} mock interview for a ${session.role} position at ${session.company}.`,
    `Average Score: ${averageScore}/10 across ${answered.length} questions.`,
    ``,
    `Transcript & Turn Evaluations:`,
    transcript,
    ``,
    `Return strict JSON with:`,
    `- overallSummary: honest, encouraging 2-3 sentence summary.`,
    `- strengths: 3-4 concrete strengths.`,
    `- weaknesses: 3-4 concrete gaps to fix.`,
    `- threeDayPlan: exactly 3 specific daily action plans ("Day 1: ...", "Day 2: ...", "Day 3: ...").`,
  ].join('\n');

  const data = await generateGeminiJson<Record<string, unknown>>({
    prompt,
    systemInstruction:
      'You are an experienced hiring bar-raiser creating a concise, actionable post-interview debrief in strict JSON.',
    responseSchema: FINAL_REPORT_SCHEMA,
    validate: (raw): raw is Record<string, unknown> => {
      if (!raw || typeof raw !== 'object') return false;
      const obj = raw as Record<string, unknown>;
      return (
        typeof obj.overallSummary === 'string' &&
        Array.isArray(obj.strengths) &&
        Array.isArray(obj.weaknesses) &&
        Array.isArray(obj.threeDayPlan)
      );
    },
  });

  const toStrings = (val: unknown): string[] =>
    Array.isArray(val)
      ? val.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];

  return {
    averageScore,
    overallSummary: String(data.overallSummary).trim(),
    strengths: toStrings(data.strengths),
    weaknesses: toStrings(data.weaknesses),
    threeDayPlan: toStrings(data.threeDayPlan),
    generatedAt: new Date().toISOString(),
  };
}
