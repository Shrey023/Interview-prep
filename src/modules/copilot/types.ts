import type { CustomFieldType, CustomTrackerView } from '../../core/types';
import type { NoteSubject } from '../notes/types';
import type { PlannerCategory, TaskPriority } from '../planner/types';
import type { ResourceCategory } from '../resources/types';

export type CopilotActionType =
  | 'add_planner_tasks'
  | 'add_note'
  | 'add_resource'
  | 'add_feature_idea'
  | 'create_custom_tracker'
  | 'navigate';

export interface CopilotPlannerTaskDraft {
  title: string;
  category: PlannerCategory;
  priority: TaskPriority;
  estimatedMinutes: number;
  dayOffset: number;
}

export interface CopilotCustomFieldDraft {
  name: string;
  type: CustomFieldType;
  options?: string[];
  required?: boolean;
}

export interface CopilotSuggestedAction {
  id: string;
  type: CopilotActionType;
  label: string;
  summary: string;
  applied?: boolean;
  // Typed payload fields by action type
  tasks?: CopilotPlannerTaskDraft[];
  noteTitle?: string;
  noteSubject?: NoteSubject;
  noteContent?: string;
  noteIsCheatSheet?: boolean;
  resourceTitle?: string;
  resourceUrl?: string;
  resourceCategory?: ResourceCategory;
  resourceNotes?: string;
  ideaTitle?: string;
  ideaDescription?: string;
  ideaPriority?: 'low' | 'medium' | 'high';
  trackerName?: string;
  trackerDescription?: string;
  trackerIcon?: string;
  trackerView?: CustomTrackerView;
  trackerFields?: CopilotCustomFieldDraft[];
  route?: string;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: CopilotSuggestedAction[];
  createdAt: string;
}

export interface CopilotSlice {
  messages: CopilotMessage[];
}
