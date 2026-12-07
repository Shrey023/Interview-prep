import type React from 'react';

export const STORAGE_KEY = 'prepos_store_v1';
export const CURRENT_SCHEMA_VERSION = 1;
export const APP_VERSION = '1.6.0';

export type ThemeMode = 'light' | 'dark';

export interface AppSettings {
  theme: ThemeMode;
  backupReminderDays: number;
  lastBackupAt: string | null;
  dismissedBackupBannerDate: string | null;
  priorityWeakAreas: string[];
}

export interface ModuleConfigEntry {
  enabled: boolean;
  customName?: string;
  order: number;
}

export type CustomFieldType =
  | 'text'
  | 'number'
  | 'date'
  | 'select'
  | 'checkbox'
  | 'url'
  | 'rating';

export interface CustomTrackerField {
  id: string;
  name: string;
  type: CustomFieldType;
  options?: string[]; // Used when type === 'select'
  required?: boolean;
}

export type CustomTrackerView = 'table' | 'kanban' | 'checklist';

export interface CustomTrackerDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  defaultView: CustomTrackerView;
  fields: CustomTrackerField[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomTrackerRow {
  id: string;
  values: Record<string, string | number | boolean | null>;
  createdAt: string;
  updatedAt: string;
}

export interface FeatureIdea {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: 'idea' | 'planned' | 'done';
  source: 'user' | 'copilot';
  createdAt: string;
}

export interface ChangelogEntry {
  id: string;
  version: string;
  date: string;
  title: string;
  items: string[];
}

export interface PrepOSState {
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
  updatedAt: string;
  settings: AppSettings;
  modulesConfig: Record<string, ModuleConfigEntry>;
  customTrackers: CustomTrackerDef[];
  customTrackerRows: Record<string, CustomTrackerRow[]>;
  featureIdeas: FeatureIdea[];
  changelog: ChangelogEntry[];
  /**
   * Each built-in module stores its own typed slice under its manifest.id key.
   * Keeping slices isolated here ensures future phases and migrations never wipe unrelated data.
   */
  moduleSlices: Record<string, unknown>;
}

export interface ModuleViewProps {
  moduleId: string;
  displayName: string;
}

export interface DashboardWidgetData {
  moduleId: string;
  title: string;
  summary: string;
  metric?: string;
  route: string;
}

export interface ModuleManifest {
  id: string;
  name: string;
  icon: string;
  route: string;
  defaultEnabled: boolean;
  description: string;
  isCoreSettings?: boolean;
  isCustomTracker?: boolean;
  component: React.ComponentType<ModuleViewProps>;
  createInitialSlice?: () => unknown;
  getDashboardWidget?: (slice: unknown, state: PrepOSState) => DashboardWidgetData | null;
  getCopilotSummary?: (slice: unknown, state: PrepOSState) => Record<string, unknown>;
}

export interface ResolvedModule extends ModuleManifest {
  displayName: string;
  enabled: boolean;
  order: number;
}
