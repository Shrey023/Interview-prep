import { generateGeminiJson, generateGeminiText } from '../../lib/gemini';
import type {
  HrAiCoachingFeedback,
  HrFollowUpProbe,
  HrFramework,
  StarStory,
} from './types';

const HR_COACH_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    confidenceScore: {
      type: 'NUMBER',
      description: 'Score 1-10 for perceived poise, ownership, and calm authority.',
    },
    clarityScore: {
      type: 'NUMBER',
      description: 'Score 1-10 for logical structure, conciseness, and relevance.',
    },
    starCheck: {
      type: 'STRING',
      description: '1-2 sentences assessing STAR/framework completeness and impact.',
    },
    weakPhrases: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description:
        'List of hesitant, apologetic, vague, or filler phrases found in the draft (or empty if crisp).',
    },
    strongerOpening: {
      type: 'STRING',
      description: 'A punchy, confident first 1-2 sentences to open the answer smoothly.',
    },
    polishedAnswer: {
      type: 'STRING',
      description:
        'Natural, spoken-ready rewritten version (60-90 seconds aloud) that preserves the candidate facts while sounding grounded and confident.',
    },
    deliveryTip: {
      type: 'STRING',
      description:
        'One practical vocal pacing, pausing, or framing tip to help a nervous candidate deliver this calmly.',
    },
  },
  required: [
    'confidenceScore',
    'clarityScore',
    'starCheck',
    'weakPhrases',
    'strongerOpening',
    'polishedAnswer',
    'deliveryTip',
  ],
};

const FOLLOW_UP_SCHEMA: Record<string, unknown> = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      question: { type: 'STRING', description: 'Likely HR follow-up probe question.' },
      guidance: { type: 'STRING', description: '1-sentence tip on how to answer calmly.' },
    },
    required: ['question', 'guidance'],
  },
};

export async function coachHrAnswerWithGemini(params: {
  question: string;
  answer: string;
  framework: HrFramework;
}): Promise<HrAiCoachingFeedback> {
  const prompt = [
    `Coach a software developer who feels underconfident in HR/behavioral rounds.`,
    `HR Question: "${params.question}"`,
    `Recommended Framework: ${params.framework}`,
    ``,
    `Candidate Draft Answer:`,
    params.answer,
    ``,
    `Rules:`,
    `- Be warm, honest, and specific — help them sound calm, grounded, and confident (never robotic or overly corporate).`,
    `- Flag apologetic or hedging phrases ("I guess", "maybe", "just", "sorry", "I'm not very good at...") in weakPhrases.`,
    `- Write polishedAnswer so it sounds natural when spoken aloud in 60-90 seconds.`,
  ].join('\n');

  const data = await generateGeminiJson<Record<string, unknown>>({
    prompt,
    systemInstruction:
      'You are an empathetic, sharp HR & behavioral interview coach helping a developer build genuine speaking confidence. Return strict JSON.',
    responseSchema: HR_COACH_SCHEMA,
    validate: (raw): raw is Record<string, unknown> => {
      if (!raw || typeof raw !== 'object') return false;
      const obj = raw as Record<string, unknown>;
      return (
        typeof obj.confidenceScore === 'number' &&
        typeof obj.clarityScore === 'number' &&
        typeof obj.polishedAnswer === 'string' &&
        obj.polishedAnswer.trim().length > 0
      );
    },
  });

  const clamp = (n: number) => Math.max(1, Math.min(10, Math.round(n)));

  return {
    confidenceScore: clamp(Number(data.confidenceScore)),
    clarityScore: clamp(Number(data.clarityScore)),
    starCheck: typeof data.starCheck === 'string' ? data.starCheck.trim() : '',
    weakPhrases: Array.isArray(data.weakPhrases)
      ? data.weakPhrases.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [],
    strongerOpening:
      typeof data.strongerOpening === 'string' ? data.strongerOpening.trim() : '',
    polishedAnswer: String(data.polishedAnswer).trim(),
    deliveryTip: typeof data.deliveryTip === 'string' ? data.deliveryTip.trim() : '',
    generatedAt: new Date().toISOString(),
  };
}

export async function generateHrFollowUpProbes(params: {
  question: string;
  answer: string;
}): Promise<HrFollowUpProbe[]> {
  const prompt = [
    `Based on the candidate's answer to this HR question, predict 3 realistic follow-up questions an interviewer might ask next.`,
    `Original Question: "${params.question}"`,
    `Candidate Answer: ${params.answer}`,
    `Return exactly 3 items with a crisp 1-sentence guidance tip for each.`,
  ].join('\n');

  const list = await generateGeminiJson<unknown[]>({
    prompt,
    systemInstruction:
      'You are a seasoned HR interviewer. Predict realistic follow-up probes in strict JSON.',
    responseSchema: FOLLOW_UP_SCHEMA,
    validate: (raw): raw is unknown[] => Array.isArray(raw) && raw.length > 0,
  });

  const probes: HrFollowUpProbe[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.question === 'string' && obj.question.trim()) {
      probes.push({
        question: obj.question.trim(),
        guidance: typeof obj.guidance === 'string' ? obj.guidance.trim() : '',
      });
    }
  }
  return probes.slice(0, 3);
}

export async function polishElevatorPitchWithGemini(params: {
  targetSeconds: 30 | 60 | 90;
  draft: string;
}): Promise<string> {
  const targetWords = Math.round((params.targetSeconds / 60) * 130);
  const prompt = [
    `Turn this rough "Tell Me About Yourself" draft into a crisp, confident spoken script of about ${params.targetSeconds} seconds (~${targetWords} words).`,
    ``,
    `Candidate Draft:`,
    params.draft,
    ``,
    `Respond in clean Markdown with:`,
    `## Spoken Script (~${params.targetSeconds}s)`,
    `(Write natural, conversational sentences with subtle **[pause]** cues where to breathe.)`,
    `## Opening Hook Options (2 variations)`,
    `## What to Trim or Avoid`,
  ].join('\n');

  return generateGeminiText({
    prompt,
    systemInstruction:
      'You are an executive communication coach helping a software developer deliver a calm, confident self-introduction.',
  });
}

export async function tightenStarStoryWithGemini(story: StarStory): Promise<string> {
  const prompt = [
    `Tighten this STAR behavioral story so the candidate can tell it clearly in 60–90 seconds without rambling.`,
    `Title: ${story.title}`,
    `Context/Project: ${story.projectOrContext}`,
    `Situation: ${story.situation}`,
    `Task: ${story.task}`,
    `Action: ${story.action}`,
    `Result: ${story.result}`,
    `Metrics: ${story.metrics}`,
    ``,
    `Respond in concise Markdown with:`,
    `## Tight 75-Second Spoken Version`,
    `## Bullet Cue Card (4 lines: S / T / A / R)`,
    `## Strongest Impact Line to Emphasize`,
  ].join('\n');

  return generateGeminiText({
    prompt,
    systemInstruction:
      'You are a behavioral interview coach. Keep the candidate authentic facts, emphasize "I" ownership in Action, and sharpen the Result.',
  });
}
