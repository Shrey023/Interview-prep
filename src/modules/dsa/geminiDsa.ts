import { generateGeminiJson, generateGeminiText } from '../../lib/gemini';
import type { DsaProblem } from './types';

export function buildDsaInterviewerPrompt(problem: DsaProblem): string {
  return `Act as a coding interviewer. Give me the problem '${problem.title}' (LeetCode #${problem.lc}) in your own words. Do not reveal the solution. Let me think aloud, give hints one at a time only when I ask, then ask for time and space complexity and follow-up variations.`;
}

export interface DsaHintLadder {
  hints: [string, string, string];
}

const HINT_LADDER_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    hints: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: 'Exactly 3 progressive hints from gentle nudge to algorithmic insight, with no full code spoilers.',
    },
  },
  required: ['hints'],
};

/**
 * Requests a 3-step progressive hint ladder (no spoilers) in strict JSON.
 */
export async function generateDsaHintLadder(
  problem: DsaProblem
): Promise<DsaHintLadder> {
  const prompt = [
    `Provide a 3-step progressive hint ladder for the coding interview problem:`,
    `Title: ${problem.title} (LeetCode #${problem.lc})`,
    `Topic: ${problem.topic}`,
    `Difficulty: ${problem.difficulty}`,
    `Known pattern context: ${problem.pattern}`,
    ``,
    `Rules:`,
    `- Return exactly 3 hints.`,
    `- Hint 1: Gentle observation / brute-force flaw (no spoiler).`,
    `- Hint 2: Key data structure or invariant to maintain.`,
    `- Hint 3: Exact transition / pointer or state logic without writing full code.`,
  ].join('\n');

  return generateGeminiJson<DsaHintLadder>({
    prompt,
    systemInstruction:
      'You are a patient coding interviewer. Give progressive hints without revealing the complete solution or full code.',
    responseSchema: HINT_LADDER_SCHEMA,
    validate: (data): data is DsaHintLadder => {
      if (!data || typeof data !== 'object') return false;
      const obj = data as Record<string, unknown>;
      return (
        Array.isArray(obj.hints) &&
        obj.hints.length === 3 &&
        obj.hints.every((h) => typeof h === 'string' && h.trim().length > 0)
      );
    },
  });
}

/**
 * Explains the optimal approach cleanly in JavaScript or C++.
 */
export async function explainDsaOptimalApproach(
  problem: DsaProblem,
  language: 'JavaScript' | 'C++'
): Promise<string> {
  const prompt = [
    `Explain the optimal interview solution for "${problem.title}" (LeetCode #${problem.lc}, ${problem.difficulty}, Topic: ${problem.topic}) in ${language}.`,
    ``,
    `Structure cleanly in Markdown:`,
    `## Key Intuition`,
    `## Step-by-Step Walkthrough`,
    `## Clean ${language} Implementation`,
    `## Time & Space Complexity`,
    `## Common ${language} Interview Pitfalls & Edge Cases`,
    ``,
    language === 'C++'
      ? 'Use clean, idiomatic modern C++17 STL (mention any integer overflow or iterator pitfalls).'
      : 'Use clean, idiomatic modern JavaScript (ES6+), calling out any JS-specific traps (like sort comparator or Map vs Object).',
  ].join('\n');

  return generateGeminiText({
    prompt,
    systemInstruction: `You are a senior algorithms coach helping a developer strengthen ${language} coding interview skills. Keep explanations crystal clear, concise, and bug-free.`,
  });
}
