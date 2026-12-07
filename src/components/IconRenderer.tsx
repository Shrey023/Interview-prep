import React from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  Code2,
  Database,
  FileText,
  FolderGit2,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Mic,
  Settings,
  Sliders,
  Sparkles,
  Star,
  Table2,
  Target,
  Users,
} from 'lucide-react';

export const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Briefcase,
  BookOpen,
  FolderGit2,
  HelpCircle,
  Code2,
  Database,
  MessageSquare,
  Mic,
  FileText,
  Layers,
  Calendar,
  Settings,
  Sliders,
  Sparkles,
  Table2,
  ListChecks,
  CheckSquare,
  Users,
  Target,
  Star,
  GraduationCap,
};

export const CUSTOM_TRACKER_ICON_OPTIONS = [
  'Table2',
  'ListChecks',
  'Users',
  'Briefcase',
  'Target',
  'BookOpen',
  'Star',
  'Calendar',
  'GraduationCap',
  'Code2',
  'Database',
  'Layers',
] as const;

export function IconRenderer({
  name,
  className = 'w-4 h-4',
}: {
  name: string;
  className?: string;
}) {
  const Component = ICON_MAP[name] ?? Table2;
  return <Component className={className} />;
}
