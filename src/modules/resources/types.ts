export const RESOURCE_CATEGORIES = [
  'JavaScript',
  'C++',
  'Core CS (OS, DBMS, CN, OOP)',
  'HR/Behavioral',
  'DSA',
  'SQL',
  'Online Assessment',
  'Project-based Tests',
  'System Design',
] as const;

export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export type ResourceStatus = 'todo' | 'in-progress' | 'done';

export interface ResourceItem {
  id: string;
  title: string;
  url: string;
  category: ResourceCategory;
  tags: string[];
  status: ResourceStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourcesSlice {
  items: ResourceItem[];
}
