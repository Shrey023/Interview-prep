import { CUSTOM_TRACKER_ICON_OPTIONS } from '../../components';
import type { CustomFieldType, CustomTrackerView } from '../../core/types';
import { generateGeminiJson } from '../../lib/gemini';
import { NOTE_SUBJECTS, type NoteSubject } from '../notes/types';
import {
  PLANNER_CATEGORIES,
  type PlannerCategory,
  type TaskPriority,
} from '../planner/types';
import {
  RESOURCE_CATEGORIES,
  type ResourceCategory,
} from '../resources/types';
import type {
  CopilotActionType,
  CopilotCustomFieldDraft,
  CopilotMessage,
  CopilotPlannerTaskDraft,
  CopilotSuggestedAction,
} from './types';

export interface CopilotTurnResponse {
  replyMarkdown: string;
  actions: CopilotSuggestedAction[];
}

const VALID_ACTION_TYPES: readonly CopilotActionType[] = [
  'add_planner_tasks',
  'add_note',
  'add_resource',
  'add_feature_idea',
  'create_custom_tracker',
  'navigate',
];

const VALID_FIELD_TYPES: readonly CustomFieldType[] = [
  'text',
  'number',
  'date',
  'select',
  'checkbox',
  'url',
  'rating',
];

const VALID_VIEWS: readonly CustomTrackerView[] = ['table', 'kanban', 'checklist'];

const COPILOT_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    replyMarkdown: {
      type: 'STRING',
      description:
        'Clear, concise, supportive Markdown response grounded in the user PrepOS workspace snapshot.',
    },
    suggestedActions: {
      type: 'ARRAY',
      description:
        'Optional 0 to 3 safe, concrete PrepOS workspace actions the user can review and apply with one click.',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            description:
              'One of: add_planner_tasks, add_note, add_resource, add_feature_idea, create_custom_tracker, navigate.',
          },
          label: { type: 'STRING', description: 'Short action button title (3-7 words).' },
          summary: { type: 'STRING', description: '1-sentence preview of what applying this will do.' },
          tasks: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                title: { type: 'STRING' },
                category: { type: 'STRING' },
                priority: { type: 'STRING' },
                estimatedMinutes: { type: 'NUMBER' },
                dayOffset: { type: 'NUMBER' },
              },
              required: ['title', 'category', 'priority', 'estimatedMinutes', 'dayOffset'],
            },
          },
          noteTitle: { type: 'STRING' },
          noteSubject: { type: 'STRING' },
          noteContent: { type: 'STRING' },
          noteIsCheatSheet: { type: 'BOOLEAN' },
          resourceTitle: { type: 'STRING' },
          resourceUrl: { type: 'STRING' },
          resourceCategory: { type: 'STRING' },
          resourceNotes: { type: 'STRING' },
          ideaTitle: { type: 'STRING' },
          ideaDescription: { type: 'STRING' },
          ideaPriority: { type: 'STRING' },
          trackerName: { type: 'STRING' },
          trackerDescription: { type: 'STRING' },
          trackerIcon: { type: 'STRING' },
          trackerView: { type: 'STRING' },
          trackerFields: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                name: { type: 'STRING' },
                type: { type: 'STRING' },
                options: { type: 'ARRAY', items: { type: 'STRING' } },
              },
              required: ['name', 'type'],
            },
          },
          route: { type: 'STRING' },
        },
        required: ['type', 'label', 'summary'],
      },
    },
  },
  required: ['replyMarkdown', 'suggestedActions'],
};

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^https?:\/\/.+/i.test(trimmed)) return trimmed;
  return null;
}

function normalizePlannerCategory(raw: unknown): PlannerCategory {
  if (typeof raw === 'string' && (PLANNER_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as PlannerCategory;
  }
  return 'General';
}

function normalizePriority(raw: unknown): TaskPriority {
  if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  return 'medium';
}

function normalizeNoteSubject(raw: unknown): NoteSubject {
  if (typeof raw === 'string' && (NOTE_SUBJECTS as readonly string[]).includes(raw)) {
    return raw as NoteSubject;
  }
  return 'General';
}

function normalizeResourceCategory(raw: unknown): ResourceCategory {
  if (
    typeof raw === 'string' &&
    (RESOURCE_CATEGORIES as readonly string[]).includes(raw)
  ) {
    return raw as ResourceCategory;
  }
  return 'Core CS (OS, DBMS, CN, OOP)';
}

function validateSuggestedActions(
  rawActions: unknown,
  enabledRoutes: Set<string>
): CopilotSuggestedAction[] {
  if (!Array.isArray(rawActions)) return [];
  const valid: CopilotSuggestedAction[] = [];

  for (let i = 0; i < rawActions.length && valid.length < 3; i++) {
    const item = rawActions[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = obj.type as CopilotActionType;
    if (!(VALID_ACTION_TYPES as readonly string[]).includes(type)) continue;
    if (typeof obj.label !== 'string' || !obj.label.trim()) continue;
    if (typeof obj.summary !== 'string' || !obj.summary.trim()) continue;

    const base: CopilotSuggestedAction = {
      id: `act-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      type,
      label: obj.label.trim(),
      summary: obj.summary.trim(),
    };

    if (type === 'add_planner_tasks') {
      if (!enabledRoutes.has('/planner')) continue;
      if (!Array.isArray(obj.tasks) || obj.tasks.length === 0) continue;
      const tasks: CopilotPlannerTaskDraft[] = [];
      for (const t of obj.tasks.slice(0, 6)) {
        if (!t || typeof t !== 'object') continue;
        const tr = t as Record<string, unknown>;
        if (typeof tr.title !== 'string' || !tr.title.trim()) continue;
        tasks.push({
          title: tr.title.trim(),
          category: normalizePlannerCategory(tr.category),
          priority: normalizePriority(tr.priority),
          estimatedMinutes: Math.max(
            10,
            Math.min(120, Math.round(Number(tr.estimatedMinutes) || 25))
          ),
          dayOffset: Math.max(0, Math.min(7, Math.round(Number(tr.dayOffset) || 0))),
        });
      }
      if (tasks.length === 0) continue;
      valid.push({ ...base, tasks });
    } else if (type === 'add_note') {
      if (!enabledRoutes.has('/notes')) continue;
      if (
        typeof obj.noteTitle !== 'string' ||
        !obj.noteTitle.trim() ||
        typeof obj.noteContent !== 'string' ||
        !obj.noteContent.trim()
      ) {
        continue;
      }
      valid.push({
        ...base,
        noteTitle: obj.noteTitle.trim(),
        noteSubject: normalizeNoteSubject(obj.noteSubject),
        noteContent: obj.noteContent.trim(),
        noteIsCheatSheet: Boolean(obj.noteIsCheatSheet ?? true),
      });
    } else if (type === 'add_resource') {
      if (!enabledRoutes.has('/resources')) continue;
      const url = sanitizeHttpUrl(obj.resourceUrl);
      if (typeof obj.resourceTitle !== 'string' || !obj.resourceTitle.trim() || !url) {
        continue;
      }
      valid.push({
        ...base,
        resourceTitle: obj.resourceTitle.trim(),
        resourceUrl: url,
        resourceCategory: normalizeResourceCategory(obj.resourceCategory),
        resourceNotes:
          typeof obj.resourceNotes === 'string' ? obj.resourceNotes.trim() : '',
      });
    } else if (type === 'add_feature_idea') {
      if (typeof obj.ideaTitle !== 'string' || !obj.ideaTitle.trim()) continue;
      valid.push({
        ...base,
        ideaTitle: obj.ideaTitle.trim(),
        ideaDescription:
          typeof obj.ideaDescription === 'string' ? obj.ideaDescription.trim() : '',
        ideaPriority: normalizePriority(obj.ideaPriority),
      });
    } else if (type === 'create_custom_tracker') {
      if (typeof obj.trackerName !== 'string' || !obj.trackerName.trim()) continue;
      const fields: CopilotCustomFieldDraft[] = [];
      if (Array.isArray(obj.trackerFields)) {
        for (const f of obj.trackerFields.slice(0, 8)) {
          if (!f || typeof f !== 'object') continue;
          const fr = f as Record<string, unknown>;
          if (typeof fr.name !== 'string' || !fr.name.trim()) continue;
          const fType = (VALID_FIELD_TYPES as readonly string[]).includes(
            String(fr.type)
          )
            ? (fr.type as CustomFieldType)
            : 'text';
          const options =
            fType === 'select' && Array.isArray(fr.options)
              ? fr.options.filter(
                  (o): o is string => typeof o === 'string' && o.trim().length > 0
                )
              : undefined;
          fields.push({
            name: fr.name.trim(),
            type: fType,
            options: fType === 'select' ? options ?? ['To-do', 'In Progress', 'Done'] : undefined,
          });
        }
      }
      if (fields.length === 0) {
        fields.push(
          { name: 'Title', type: 'text', required: true },
          { name: 'Status', type: 'select', options: ['To-do', 'In Progress', 'Done'] },
          { name: 'Notes', type: 'text' }
        );
      }
      const icon = (CUSTOM_TRACKER_ICON_OPTIONS as readonly string[]).includes(
        String(obj.trackerIcon)
      )
        ? String(obj.trackerIcon)
        : 'Table2';
      const view = (VALID_VIEWS as readonly string[]).includes(
        String(obj.trackerView)
      )
        ? (obj.trackerView as CustomTrackerView)
        : 'table';

      valid.push({
        ...base,
        trackerName: obj.trackerName.trim(),
        trackerDescription:
          typeof obj.trackerDescription === 'string'
            ? obj.trackerDescription.trim()
            : 'Created via PrepOS Copilot',
        trackerIcon: icon,
        trackerView: view,
        trackerFields: fields,
      });
    } else if (type === 'navigate') {
      if (typeof obj.route !== 'string' || !enabledRoutes.has(obj.route.trim())) {
        continue;
      }
      valid.push({
        ...base,
        route: obj.route.trim(),
      });
    }
  }

  return valid;
}

export async function askPrepOsCopilot(params: {
  userMessage: string;
  history: CopilotMessage[];
  contextSnapshot: Record<string, unknown>;
  enabledRoutes: Set<string>;
}): Promise<CopilotTurnResponse> {
  const recentHistory = params.history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Copilot'}: ${m.text}`)
    .join('\n\n');

  const prompt = [
    `Live PrepOS Workspace Snapshot (ONLY enabled modules are included):`,
    JSON.stringify(params.contextSnapshot, null, 2),
    ``,
    recentHistory ? `Recent conversation:\n${recentHistory}\n` : '',
    `User request:`,
    params.userMessage.trim(),
    ``,
    `Instructions:`,
    `- Be specific to the user's real numbers in the snapshot above (never invent fake stats).`,
    `- Always give extra care and priority to their weakest areas: JavaScript, C++, Core CS MCQs, and HR round confidence.`,
    `- Include 0 to 3 high-value suggestedActions when directly helpful (e.g., add_planner_tasks, add_note, add_resource, add_feature_idea, create_custom_tracker, or navigate to an enabled route).`,
    `- Only suggest routes that exist in enabledModules.`,
    `- Return strict JSON matching the schema.`,
  ]
    .filter(Boolean)
    .join('\n');

  const data = await generateGeminiJson<Record<string, unknown>>({
    prompt,
    systemInstruction:
      'You are PrepOS Copilot, a calm, pragmatic interview-prep strategist embedded in the user’s personal PrepOS workspace. Return strict JSON with concise Markdown advice and optional safe workspace actions.',
    responseSchema: COPILOT_RESPONSE_SCHEMA,
    validate: (raw): raw is Record<string, unknown> =>
      Boolean(
        raw &&
          typeof raw === 'object' &&
          typeof (raw as Record<string, unknown>).replyMarkdown === 'string' &&
          ((raw as Record<string, unknown>).replyMarkdown as string).trim().length > 0
      ),
  });

  return {
    replyMarkdown: String(data.replyMarkdown).trim(),
    actions: validateSuggestedActions(data.suggestedActions, params.enabledRoutes),
  };
}
