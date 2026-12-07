import { generateGeminiText } from '../../lib/gemini';

export async function reviewResumeWithGemini(params: {
  resumeText: string;
  targetRole: string;
  jobDescription?: string;
}): Promise<string> {
  const prompt = [
    `Review this developer resume for a ${params.targetRole || 'Software Developer / SDE'} role.`,
    params.jobDescription?.trim()
      ? `Target Job Description:\n${params.jobDescription.trim()}\n`
      : '',
    `Resume Content:\n${params.resumeText.trim()}`,
    ``,
    `Respond in concise, actionable Markdown with these exact sections:`,
    `## Overall ATS & Recruiter Impression`,
    `## Keyword & Skill Gaps${params.jobDescription?.trim() ? ' (vs Job Description)' : ''}`,
    `## 3 Weakest Bullets Rewritten (Before → Stronger Metric-Driven After)`,
    `## Interview Questions Likely Triggered by This Resume`,
    `## Top 3 Quick Fixes Before Submitting`,
  ]
    .filter(Boolean)
    .join('\n');

  return generateGeminiText({
    prompt,
    systemInstruction:
      'You are a candid technical recruiter and hiring manager reviewing a software developer resume. Be specific, constructive, and grounded in the actual text provided.',
  });
}

export async function rewriteBulletWithGemini(params: {
  bullet: string;
  techStack?: string;
}): Promise<string> {
  const prompt = [
    `Rewrite this software developer resume bullet point into 3 stronger, concise, ATS-friendly options using the Action Verb + Technical Scope + Measurable Impact formula.`,
    `Original bullet: "${params.bullet.trim()}"`,
    params.techStack?.trim() ? `Relevant tech: ${params.techStack.trim()}` : '',
    `Use placeholders like [X%] or [N ms] only where the user should plug in their real number. Return concise Markdown.`,
  ]
    .filter(Boolean)
    .join('\n');

  return generateGeminiText({
    prompt,
    systemInstruction:
      'You are an engineering resume editor. Never fabricate fake metrics; use clear bracketed placeholders when numbers are missing.',
  });
}
