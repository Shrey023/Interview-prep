import type { ModuleManifest } from '../../core/types';
import { SettingsView } from './SettingsView';

export const settingsManifest: ModuleManifest = {
  id: 'settings',
  name: 'Settings & Features',
  icon: 'Settings',
  route: '/settings',
  defaultEnabled: true,
  isCoreSettings: true,
  description: 'Theme, JSON backup/restore, Feature Manager, Custom Trackers, Ideas, and Change Log.',
  component: SettingsView,
};
