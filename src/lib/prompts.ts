export interface InterviewerPromptParams {
  role?: string;
  company?: string;
  type: string;
  level?: string;
  background: string;
  topics: string;
}

/**
 * Builds the canonical PrepOS Interviewer Prompt Template used by
 * Project Vault, Mock Interviewer, and other modules.
 */
export function buildInterviewerPrompt(params: InterviewerPromptParams): string {
  const role = params.role?.trim() || 'Software Developer / SDE';
  const company = params.company?.trim() || 'a top tech company';
  const level = params.level?.trim() || 'Entry-level / New Grad';
  const type = params.type.trim() || 'Technical';
  const background = params.background.trim() || 'Developer preparing for placement interviews';
  const topics = params.topics.trim() || 'JavaScript, C++, Core CS, and system architecture';

  return `Act as a strict but supportive interviewer for a ${role} position at ${company}. Interview type: ${type}. Difficulty: ${level}. My background: ${background}. Ask ONE question at a time and wait for my answer. After each answer, give a score out of 10, what was good, what was missing, and an ideal short answer. Then ask the next question, increasing difficulty if I do well. Cover ${topics}. For HR rounds, test confidence, communication and STAR structure. After 10 questions, give a summary of strengths, weaknesses and a 3-day improvement plan.`;
}

export const CHATGPT_URL_MAX_LENGTH = 2000;

/**
 * Returns a ChatGPT query URL if within the 2000-char limit, or null when
 * callers should fall back to copy-to-clipboard with a friendly toast.
 */
export function buildChatGptUrl(prompt: string): { url: string | null; tooLong: boolean } {
  const url = `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
  if (url.length > CHATGPT_URL_MAX_LENGTH) {
    return { url: null, tooLong: true };
  }
  return { url, tooLong: false };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
