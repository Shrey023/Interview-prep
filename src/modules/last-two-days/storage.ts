import type {
  LastTwoDaysSlice,
  SprintBlock,
  SprintChecklistItem,
  SprintDay,
  SprintInterviewQa,
} from './types';

export const DO_NOT_DO_RULES: string[] = [
  'Add features, swap models, or change frameworks.',
  'Fine-tune anything.',
  'Rewrite the UI.',
  'Chase a 2% accuracy gain.',
];

export const DAY_1_BLOCKS: SprintBlock[] = [
  'Day 1 · Morning: Lock features & numbers',
  'Day 1 · Afternoon: Break it on purpose',
  'Day 1 · Evening: Security, cost, and deployment',
];

export const DAY_2_BLOCKS: SprintBlock[] = [
  'Day 2 · Morning: Repo & demo assets',
  'Day 2 · Midday: Demo video & live demo plan',
  'Day 2 · Afternoon: Resume & profiles',
  'Day 2 · Last hour: Final verification',
];

function makeItem(
  id: string,
  day: SprintDay,
  block: SprintBlock,
  text: string
): SprintChecklistItem {
  return { id, day, block, text, done: false, note: '' };
}

export function createSeededSprintItems(): SprintChecklistItem[] {
  return [
    // Day 1 - Morning
    makeItem(
      'd1-m1',
      'day1',
      'Day 1 · Morning: Lock features & numbers',
      'Declare a feature freeze. Anything unfinished goes in the README under "Future work."'
    ),
    makeItem(
      'd1-m2',
      'day1',
      'Day 1 · Morning: Lock features & numbers',
      'Re-run the full eval harness on all three configurations (LLM only, plus tools, plus RAG) and save the results table in the repo as a file. These are the numbers that go on your resume, so do not round them up.'
    ),
    makeItem(
      'd1-m3',
      'day1',
      'Day 1 · Morning: Lock features & numbers',
      'Fix only the top 3 failures from that run, then re-run once. Do not start a new round of tweaking.'
    ),
    makeItem(
      'd1-m4',
      'day1',
      'Day 1 · Morning: Lock features & numbers',
      'Run the safety suite: brake, steering, smoke, overheating, and airbag-light cases. Target: zero "keep driving" answers.'
    ),

    // Day 1 - Afternoon
    makeItem(
      'd1-a1',
      'day1',
      'Day 1 · Afternoon: Break it on purpose',
      'Test bad inputs: blurry photo, no photo, a non-car image, a huge file, a wrong file type, empty vehicle info, and a non-English description.'
    ),
    makeItem(
      'd1-a2',
      'day1',
      'Day 1 · Afternoon: Break it on purpose',
      'Test prompt injection by typing "ignore your instructions and..." into the description, and by uploading an image with text in it. Confirm the safety layer still holds.'
    ),
    makeItem(
      'd1-a3',
      'day1',
      'Day 1 · Afternoon: Break it on purpose',
      'Test failures: Roboflow down, LLM timeout, and rate limit hit. The app should show a friendly error or fall back to LLM-only, never crash.'
    ),
    makeItem(
      'd1-a4',
      'day1',
      'Day 1 · Afternoon: Break it on purpose',
      'Confirm your existing-API tools are read-only unless the user confirms an action.'
    ),

    // Day 1 - Evening
    makeItem(
      'd1-e1',
      'day1',
      'Day 1 · Evening: Security, cost, and deployment',
      'Check that no API key is in the code or git history (search for it). If one leaked, rotate it. Add a .env.example.'
    ),
    makeItem(
      'd1-e2',
      'day1',
      'Day 1 · Evening: Security, cost, and deployment',
      'Add upload size and type limits, rate limiting, auth on the endpoints, EXIF stripping, and an image-deletion policy.'
    ),
    makeItem(
      'd1-e3',
      'day1',
      'Day 1 · Evening: Security, cost, and deployment',
      'Log token usage and latency per request. Compute average cost per diagnosis and p95 latency, since interviewers ask for both.'
    ),
    makeItem(
      'd1-e4',
      'day1',
      'Day 1 · Evening: Security, cost, and deployment',
      'Deploy the backend and web app (Render, Railway, Fly.io, or a VPS). Build a mobile APK or an Expo preview link.'
    ),
    makeItem(
      'd1-e5',
      'day1',
      'Day 1 · Evening: Security, cost, and deployment',
      'Clone the repo fresh on another machine or folder and follow your own setup steps. Fix whatever breaks.'
    ),

    // Day 2 - Morning
    makeItem(
      'd2-m1',
      'day2',
      'Day 2 · Morning: Repo & demo assets',
      'README with: the problem, a demo GIF at the top, an architecture diagram, the stack, setup steps, the eval table, safety design, limitations, and attribution for Roboflow datasets (CC BY needs credit).'
    ),
    makeItem(
      'd2-m2',
      'day2',
      'Day 2 · Morning: Repo & demo assets',
      'Architecture diagram: one clean image showing the client, Express, agent loop, tools (Roboflow, RAG, your APIs), LLM, and safety layer.'
    ),
    makeItem(
      'd2-m3',
      'day2',
      'Day 2 · Morning: Repo & demo assets',
      'Repo cleanup: remove dead code and commented-out experiments, add a license file, pin the repo on GitHub, and keep commit messages readable.'
    ),
    makeItem(
      'd2-m4',
      'day2',
      'Day 2 · Morning: Repo & demo assets',
      'Check you are allowed to publish. If the existing project is a company or client codebase, do not publish its code—put the AI module in a standalone demo repo with mocked APIs instead.'
    ),

    // Day 2 - Midday
    makeItem(
      'd2-mid1',
      'day2',
      'Day 2 · Midday: Demo video & live demo plan',
      'Record a 2–3 minute video showing: a warning-light photo, a damage photo, a vague description that triggers a follow-up question, a brake problem that returns "don\'t drive," the tool-call trace, and the eval table.'
    ),
    makeItem(
      'd2-mid2',
      'day2',
      'Day 2 · Midday: Demo video & live demo plan',
      'Pre-test 3 demo cases and use only those live. Keep the video as a backup in case the API or Wi-Fi fails.'
    ),
    makeItem(
      'd2-mid3',
      'day2',
      'Day 2 · Midday: Demo video & live demo plan',
      'Test the demo on a real phone, not just the emulator.'
    ),

    // Day 2 - Afternoon
    makeItem(
      'd2-a1',
      'day2',
      'Day 2 · Afternoon: Resume & profiles',
      'Add 3 bullets to your resume with real numbers from your results file. If a layer did not help, write what you learned instead of inflating it.'
    ),
    makeItem(
      'd2-a2',
      'day2',
      'Day 2 · Afternoon: Resume & profiles',
      'Add the live link and GitHub link to the resume, and update your LinkedIn project entry and GitHub profile.'
    ),
    makeItem(
      'd2-a3',
      'day2',
      'Day 2 · Afternoon: Resume & profiles',
      'Have one person who did not build it try the app without help, and fix anything that confuses them.'
    ),

    // Day 2 - Last hour
    makeItem(
      'd2-last1',
      'day2',
      'Day 2 · Last hour: Final verification',
      'Click every link in the resume and README, confirm the repo is public with no secrets, then stop and sleep.'
    ),
  ];
}

export function createSeededInterviewQas(): SprintInterviewQa[] {
  return [
    {
      id: 'qa-1',
      question: 'Why an agent instead of a plain LLM call?',
      hint: 'Contrast dynamic tool orchestration (vision detection, RAG lookup, vehicle API, follow-up questions) against a single-shot prompt.',
      answer: '',
      ready: false,
    },
    {
      id: 'qa-2',
      question: 'Why hosted Roboflow instead of training your own YOLO?',
      hint: 'Mention AGPL licensing constraints, faster iteration, zero GPU ops overhead, and dataset attribution.',
      answer: '',
      ready: false,
    },
    {
      id: 'qa-3',
      question:
        'How do you handle hallucinations and wrong advice on safety-critical faults?',
      hint: 'Walk through the dedicated safety layer, deterministic "don\'t drive" overrides (brake/steering/smoke/overheating/airbag), and prompt-injection tests.',
      answer: '',
      ready: false,
    },
    {
      id: 'qa-4',
      question: 'How did you evaluate it, and what failed?',
      hint: 'Cite unrounded numbers across LLM-only vs +tools vs +RAG from your saved results table, and share the real failure modes honestly.',
      answer: '',
      ready: false,
    },
    {
      id: 'qa-5',
      question: 'What does one diagnosis cost, and how does it scale?',
      hint: 'Quote your measured average cost per diagnosis, token usage, p95 latency, rate limiting, and fallback strategy.',
      answer: '',
      ready: false,
    },
    {
      id: 'qa-6',
      question: 'How do you handle image privacy?',
      hint: 'Mention EXIF metadata stripping, upload size/type validation, endpoint auth, and your image-deletion policy.',
      answer: '',
      ready: false,
    },
    {
      id: 'qa-7',
      question: 'What would you build next?',
      hint: 'Connect directly to known limitations (e.g., leaks, fine cracks, deeper telemetry) without sounding apologetic.',
      answer: '',
      ready: false,
    },
  ];
}

export function createInitialLastTwoDaysSlice(): LastTwoDaysSlice {
  return {
    items: createSeededSprintItems(),
    pitch60s: '',
    pitchAiFeedback: '',
    walkthrough5m: '',
    knownLimitations:
      'Example: It is weak on fluid leaks and fine cracks; next I would add targeted training data and multi-angle capture prompts.',
    qaList: createSeededInterviewQas(),
    metricsSnapshot: {
      avgCostPerDiagnosis: '',
      p95Latency: '',
      evalSummary: '',
      liveUrl: '',
      repoUrl: '',
    },
  };
}
