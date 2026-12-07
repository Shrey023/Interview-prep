import type { HrCategory, HrQuestion, StarStory } from './types';

export const HR_CATEGORIES: HrCategory[] = [
  'Intro & Pitch',
  'Strengths & Weaknesses',
  'Teamwork & Conflict',
  'Failure & Ownership',
  'Leadership & Initiative',
  'Company & Role Fit',
  'Pressure & Curveballs',
];

export function createSeededHrQuestions(): HrQuestion[] {
  const base = (
    id: string,
    category: HrCategory,
    question: string,
    whyInterviewersAsk: string,
    commonPitfall: string,
    framework: HrQuestion['framework']
  ): HrQuestion => ({
    id,
    category,
    question,
    whyInterviewersAsk,
    commonPitfall,
    framework,
    draftAnswer: '',
    starSituation: '',
    starTask: '',
    starAction: '',
    starResult: '',
    confidenceRating: 0,
    practiceCount: 0,
    lastPracticedAt: null,
    bookmarked: false,
  });

  return [
    base(
      'hr-1',
      'Intro & Pitch',
      'Tell me about yourself.',
      'Tests whether you can communicate your story concisely (60–90s) and connect your background to this software role.',
      'Reciting your entire resume chronologically or rambling for 4 minutes without highlighting impact.',
      'Present-Past-Future'
    ),
    base(
      'hr-2',
      'Intro & Pitch',
      'Walk me through a project you are most proud of — in non-technical and technical terms.',
      'Checks ownership, clarity of thought, and ability to explain technical tradeoffs without jargon overload.',
      'Saying "we did" everywhere without clarifying what YOU built, or skipping the problem and measurable result.',
      'STAR'
    ),
    base(
      'hr-3',
      'Strengths & Weaknesses',
      'What is your greatest strength as a developer, and can you back it up with an example?',
      'Looks for self-awareness and proof rather than empty adjectives like "hardworking" or "fast learner".',
      'Claiming a trait without a concrete moment where it saved time, prevented a bug, or delivered results.',
      'STAR'
    ),
    base(
      'hr-4',
      'Strengths & Weaknesses',
      'What is your biggest weakness?',
      'Evaluates honesty, emotional maturity, and whether you actively build systems to improve.',
      'Using fake strengths ("I am a perfectionist") or sounding overly apologetic and insecure about a core skill.',
      'Direct'
    ),
    base(
      'hr-5',
      'Strengths & Weaknesses',
      'Why should we hire you over other candidates with similar technical skills?',
      'Tests confident self-positioning and how well you connect your habits to team value.',
      'Sounding timid ("I will try my best") or arrogant instead of citing reliability, ownership, and concrete execution.',
      'Direct'
    ),
    base(
      'hr-6',
      'Teamwork & Conflict',
      'Tell me about a time you disagreed with a teammate or mentor on a technical approach.',
      'Checks whether you can disagree respectfully using data/prototypes rather than ego or passive silence.',
      'Blaming the teammate, or saying "I have never had a disagreement" (sounds unrealistic).',
      'STAR'
    ),
    base(
      'hr-7',
      'Teamwork & Conflict',
      'Describe a time you had to work with a difficult or unresponsive teammate.',
      'Measures empathy, proactive communication, and ability to keep delivery on track without drama.',
      'Venting emotionally or escalating immediately before attempting a constructive 1-on-1 check-in.',
      'STAR'
    ),
    base(
      'hr-8',
      'Teamwork & Conflict',
      'Tell me about a time you received tough or critical feedback. How did you respond?',
      'Tests coachability — one of the #1 hiring signals for entry-level and junior engineers.',
      'Getting defensive or failing to show what concrete behavior you changed afterward.',
      'STAR'
    ),
    base(
      'hr-9',
      'Failure & Ownership',
      'Tell me about a time you made a technical mistake or broke something important.',
      'Looks for accountability, calm debugging under pressure, and preventative follow-through.',
      'Hiding the mistake, blaming tools/teammates, or forgetting to mention the safeguard you added afterward.',
      'STAR'
    ),
    base(
      'hr-10',
      'Failure & Ownership',
      'Tell me about a project that missed a deadline or did not go as planned.',
      'Tests risk communication, scope prioritization, and what you learned about estimation.',
      'Leaving the story on a negative note without articulating clear ownership and lessons applied since.',
      'STAR'
    ),
    base(
      'hr-11',
      'Leadership & Initiative',
      'Tell me about a time you took initiative without being asked.',
      'Identifies builders who spot gaps, improve developer experience, or unblock others proactively.',
      'Thinking leadership requires a formal title — small high-impact engineering initiatives count strongly.',
      'STAR'
    ),
    base(
      'hr-12',
      'Leadership & Initiative',
      'Describe a time you had to learn an unfamiliar language, framework, or codebase quickly.',
      'Reassures the team that you can ramp up independently during onboarding.',
      'Saying "I watched tutorials" instead of explaining your structured plan (docs, small spike, shipping a feature).',
      'STAR'
    ),
    base(
      'hr-13',
      'Company & Role Fit',
      'Why do you want to work at this company and in this specific role?',
      'Checks genuine preparation vs. mass-applying with generic flattery.',
      'Saying only "great brand and learning opportunities" without referencing a real product, engineering challenge, or user value.',
      'Direct'
    ),
    base(
      'hr-14',
      'Company & Role Fit',
      'Where do you see yourself in the next 2 to 3 years?',
      'Checks ambition, stability, and alignment with an engineering growth track.',
      'Sounding unsure or implying you want to leave engineering quickly.',
      'Present-Past-Future'
    ),
    base(
      'hr-15',
      'Company & Role Fit',
      'What questions do you have for us?',
      'Signals curiosity, preparation, and how you evaluate engineering culture.',
      'Saying "No questions, everything was covered" — always ask 2 thoughtful questions about onboarding, team challenges, or success in 90 days.',
      'Direct'
    ),
    base(
      'hr-16',
      'Pressure & Curveballs',
      'Tell me about a time you worked under a tight deadline or ambiguous requirements.',
      'Evaluates composure, clarifying questions, and ability to ship an MVP cleanly.',
      'Describing chaos without showing how you broke the problem down and aligned stakeholders.',
      'STAR'
    ),
    base(
      'hr-17',
      'Pressure & Curveballs',
      'What if you do not know the answer to a technical problem on the job?',
      'Checks intellectual honesty and systematic debugging/research habits.',
      'Saying either "I would guess" or "I would immediately ask my manager" without showing independent investigation first.',
      'Direct'
    ),
    base(
      'hr-18',
      'Pressure & Curveballs',
      'What are your salary expectations / are you open to relocation or hybrid work?',
      'Tests professionalism, composure, and calm boundary-setting.',
      'Panicking, undervaluing yourself apologetically, or sounding rigid without asking about the role band first.',
      'Direct'
    ),
  ];
}

export function createSeededStarStories(): StarStory[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'story-template-1',
      title: 'Debugging a High-Impact Production or Demo Bug (Template — Edit Me)',
      projectOrContext: 'Replace with your strongest project or internship',
      tags: ['Ownership', 'Failure', 'Deadline', 'Debugging'],
      situation:
        'Describe the project context, deadline, and what suddenly broke or slowed down.',
      task: 'Clarify what YOU were responsible for fixing or delivering.',
      action:
        'List 2–3 concrete technical steps YOU took (reproducing, profiling, root-causing, adding tests/guards).',
      result: 'Share the measurable outcome and what permanent lesson or safeguard you kept.',
      metrics: 'e.g., Cut load time by 45% / resolved 2 hours before demo',
      updatedAt: now,
    },
    {
      id: 'story-template-2',
      title: 'Resolving a Team Design Disagreement (Template — Edit Me)',
      projectOrContext: 'Replace with a team hackathon, college project, or group work',
      tags: ['Teamwork', 'Conflict', 'Communication'],
      situation:
        'Describe the architectural or feature choice where two teammates had opposing views.',
      task: 'Explain why the team needed a clean decision quickly without blocking sprint progress.',
      action:
        'Explain how you listened first, compared tradeoffs objectively (benchmark/prototype), and aligned on a shared plan.',
      result: 'Explain how the team shipped on time and how collaboration improved afterward.',
      metrics: 'e.g., Delivered on schedule with zero merge conflicts',
      updatedAt: now,
    },
  ];
}
