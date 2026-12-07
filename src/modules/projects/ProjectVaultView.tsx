import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  ExternalLink,
  FolderGit2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  MarkdownView,
  Modal,
  Tabs,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import { generateGeminiText } from '../../lib/gemini';
import {
  buildChatGptUrl,
  buildInterviewerPrompt,
  copyToClipboard,
} from '../../lib/prompts';
import type { ProjectItem, ProjectsSlice } from './types';

type ProjectTabId = 'summary' | 'notes' | 'cheatSheet' | 'questions';

interface ProjectFormState {
  name: string;
  description: string;
  techStackText: string;
  role: string;
  challenges: string;
  metrics: string;
  architectureDecisions: string;
  repoUrl: string;
  liveUrl: string;
}

const EMPTY_FORM: ProjectFormState = {
  name: '',
  description: '',
  techStackText: '',
  role: '',
  challenges: '',
  metrics: '',
  architectureDecisions: '',
  repoUrl: '',
  liveUrl: '',
};

function buildProjectInterviewPrompt(project: ProjectItem): string {
  const detailsParts = [
    `Project: ${project.name}`,
    project.description ? `Summary: ${project.description}` : '',
    project.techStack.length ? `Tech stack: ${project.techStack.join(', ')}` : '',
    project.role ? `My role: ${project.role}` : '',
    project.challenges ? `Key challenges: ${project.challenges}` : '',
    project.metrics ? `Metrics/results: ${project.metrics}` : '',
    project.architectureDecisions
      ? `Architecture decisions: ${project.architectureDecisions}`
      : '',
  ].filter(Boolean);

  const topics = [
    project.techStack.length ? project.techStack.join(', ') : 'system architecture',
    'trade-offs, debugging, scalability, and behavioral follow-ups',
  ].join(', ');

  return buildInterviewerPrompt({
    role: project.role || 'Software Engineer',
    company: 'a product engineering company',
    type: 'Project deep-dive',
    level: 'Placement / Entry-level to Mid',
    background: detailsParts.join('. '),
    topics,
  });
}

export function ProjectVaultView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<ProjectsSlice>(moduleId, { items: [] });
  const projects = slice?.items ?? [];

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProjectTabId>('summary');
  const [isEditingMarkdown, setIsEditingMarkdown] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<ProjectItem | null>(null);

  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedId) ?? null,
    [projects, selectedId]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q))
    );
  }, [projects, search]);

  const openAddModal = () => {
    setEditingProjectId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (project: ProjectItem) => {
    setEditingProjectId(project.id);
    setForm({
      name: project.name,
      description: project.description,
      techStackText: project.techStack.join(', '),
      role: project.role,
      challenges: project.challenges,
      metrics: project.metrics,
      architectureDecisions: project.architectureDecisions,
      repoUrl: project.repoUrl ?? '',
      liveUrl: project.liveUrl ?? '',
    });
    setModalOpen(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast('Please enter a project name.', { variant: 'error' });
      return;
    }

    const now = new Date().toISOString();
    const techStack = form.techStackText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingProjectId) {
      setModuleSlice<ProjectsSlice>(moduleId, (prev) => ({
        items: (prev?.items ?? []).map((p) =>
          p.id === editingProjectId
            ? {
                ...p,
                name: form.name.trim(),
                description: form.description.trim(),
                techStack,
                role: form.role.trim(),
                challenges: form.challenges.trim(),
                metrics: form.metrics.trim(),
                architectureDecisions: form.architectureDecisions.trim(),
                repoUrl: form.repoUrl.trim() || undefined,
                liveUrl: form.liveUrl.trim() || undefined,
                updatedAt: now,
              }
            : p
        ),
      }));
      showToast('Project details updated.', { variant: 'success' });
    } else {
      const created: ProjectItem = {
        id: `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: form.name.trim(),
        description: form.description.trim(),
        techStack,
        role: form.role.trim(),
        challenges: form.challenges.trim(),
        metrics: form.metrics.trim(),
        architectureDecisions: form.architectureDecisions.trim(),
        repoUrl: form.repoUrl.trim() || undefined,
        liveUrl: form.liveUrl.trim() || undefined,
        onePageSummary: '',
        notes: '',
        cheatSheet: '',
        likelyQuestions: '',
        createdAt: now,
        updatedAt: now,
      };
      setModuleSlice<ProjectsSlice>(moduleId, (prev) => ({
        items: [created, ...(prev?.items ?? [])],
      }));
      setSelectedId(created.id);
      showToast('Project added to your vault.', { variant: 'success' });
    }

    setModalOpen(false);
  };

  const updateProjectField = (
    projectId: string,
    field: 'onePageSummary' | 'notes' | 'cheatSheet' | 'likelyQuestions',
    value: string
  ) => {
    setModuleSlice<ProjectsSlice>(moduleId, (prev) => ({
      items: (prev?.items ?? []).map((p) =>
        p.id === projectId
          ? { ...p, [field]: value, updatedAt: new Date().toISOString() }
          : p
      ),
    }));
  };

  const handleDeleteProject = (project: ProjectItem) => {
    setModuleSlice<ProjectsSlice>(moduleId, (prev) => ({
      items: (prev?.items ?? []).filter((p) => p.id !== project.id),
    }));
    if (selectedId === project.id) setSelectedId(null);
    showToast(`Deleted "${project.name}".`, { variant: 'info' });
  };

  const handleCopyPrompt = async (project: ProjectItem) => {
    const prompt = buildProjectInterviewPrompt(project);
    const ok = await copyToClipboard(prompt);
    if (ok) {
      showToast('Project interviewer prompt copied to clipboard.', { variant: 'success' });
    } else {
      showToast('Could not copy prompt automatically.', { variant: 'error' });
    }
  };

  const handleGenerateOnePager = async (project: ProjectItem) => {
    setGeneratingId(project.id);
    try {
      const prompt = [
        `Create a crisp, interview-ready one-page Markdown summary for this software project.`,
        `Also include a compact "Quick 60-Second Pitch" and "Likely Deep-Dive Questions" at the bottom.`,
        ``,
        `Project Name: ${project.name}`,
        `Description: ${project.description || 'Not specified'}`,
        `Tech Stack: ${project.techStack.join(', ') || 'Not specified'}`,
        `My Role: ${project.role || 'Not specified'}`,
        `Challenges Faced: ${project.challenges || 'Not specified'}`,
        `Metrics & Results: ${project.metrics || 'Not specified'}`,
        `Architecture Decisions: ${project.architectureDecisions || 'Not specified'}`,
        ``,
        `Structure cleanly with Markdown headings:`,
        `## 60-Second Pitch`,
        `## Architecture & Key Decisions`,
        `## Hardest Engineering Challenges (STAR Format)`,
        `## Measurable Impact`,
        `## Likely Follow-Up Questions & Crisp Answers`,
      ].join('\n');

      const markdown = await generateGeminiText({
        prompt,
        systemInstruction:
          'You are a senior software engineering interviewer helping a candidate prepare concise, high-signal project explanations for placement interviews. Use crisp bullet points, concrete engineering trade-offs, and clean Markdown without fluff.',
      });

      updateProjectField(project.id, 'onePageSummary', markdown);
      setSelectedId(project.id);
      setActiveTab('summary');
      setIsEditingMarkdown(false);
      showToast(`Generated one-page summary for "${project.name}".`, {
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate summary.';
      showToast(msg, {
        variant: 'error',
        action: {
          label: 'Retry',
          onClick: () => void handleGenerateOnePager(project),
        },
      });
    } finally {
      setGeneratingId(null);
    }
  };

  // Detail View for a selected project
  if (selectedProject) {
    const promptText = buildProjectInterviewPrompt(selectedProject);
    const chatGpt = buildChatGptUrl(promptText);
    const isGenerating = generatingId === selectedProject.id;

    const tabFieldMap: Record<
      ProjectTabId,
      'onePageSummary' | 'notes' | 'cheatSheet' | 'likelyQuestions'
    > = {
      summary: 'onePageSummary',
      notes: 'notes',
      cheatSheet: 'cheatSheet',
      questions: 'likelyQuestions',
    };
    const currentField = tabFieldMap[activeTab];
    const currentMarkdown = selectedProject[currentField];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setIsEditingMarkdown(false);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            All Projects
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void handleGenerateOnePager(selectedProject)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {isGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {isGenerating ? 'Generating...' : 'Generate one-pager with Gemini'}
            </button>

            {chatGpt.url ? (
              <a
                href={chatGpt.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open in ChatGPT
              </a>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(promptText);
                  showToast(
                    'Prompt exceeds 2,000 characters for a URL — copied to clipboard so you can paste directly in ChatGPT.',
                    { variant: 'info', durationMs: 6000 }
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open in ChatGPT
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyPrompt(selectedProject)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy prompt
            </button>

            <button
              type="button"
              onClick={() => openEditModal(selectedProject)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Details
            </button>
          </div>
        </div>

        {/* Project Profile Summary */}
        <Card padding="lg">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {selectedProject.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                {selectedProject.role && <span className="font-medium text-slate-700 dark:text-slate-300">{selectedProject.role}</span>}
                {selectedProject.role && selectedProject.techStack.length > 0 && <span aria-hidden="true">·</span>}
                {selectedProject.techStack.length > 0 && (
                  <span className="font-mono">{selectedProject.techStack.join(' / ')}</span>
                )}
              </div>
              {selectedProject.description && (
                <p className="pt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
                  {selectedProject.description}
                </p>
              )}
            </div>

            {(selectedProject.repoUrl || selectedProject.liveUrl) && (
              <div className="flex items-center gap-3 text-xs font-medium shrink-0">
                {selectedProject.repoUrl && (
                  <a
                    href={selectedProject.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    Repository <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {selectedProject.liveUrl && (
                  <a
                    href={selectedProject.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    Live Demo <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Key Challenges
              </h3>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedProject.challenges || 'Not documented yet.'}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Metrics & Results
              </h3>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedProject.metrics || 'Not documented yet.'}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Architecture Decisions
              </h3>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedProject.architectureDecisions || 'Not documented yet.'}
              </p>
            </div>
          </div>
        </Card>

        {/* Project Deep-Dive Markdown Tabs */}
        <Card padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              variant="underline"
              activeTab={activeTab}
              onChange={(id) => {
                setActiveTab(id as ProjectTabId);
                setIsEditingMarkdown(false);
              }}
              tabs={[
                { id: 'summary', label: 'One-Page Summary' },
                { id: 'notes', label: 'Notes' },
                { id: 'cheatSheet', label: 'Cheat Sheet' },
                { id: 'questions', label: 'Likely Interview Questions' },
              ]}
            />

            <button
              type="button"
              onClick={() => setIsEditingMarkdown((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {isEditingMarkdown ? 'Done Editing' : 'Edit Markdown'}
            </button>
          </div>

          {isEditingMarkdown ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <textarea
                rows={14}
                value={currentMarkdown}
                onChange={(e) =>
                  updateProjectField(selectedProject.id, currentField, e.target.value)
                }
                placeholder="Write Markdown here (headings, bullet points, code snippets)..."
                className="w-full p-3.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 overflow-y-auto max-h-[380px]">
                <MarkdownView
                  content={currentMarkdown}
                  emptyText="Live Markdown preview appears here."
                />
              </div>
            </div>
          ) : currentMarkdown.trim() ? (
            <div className="pt-1">
              <MarkdownView content={currentMarkdown} />
            </div>
          ) : (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {activeTab === 'summary'
                  ? 'No one-page summary yet. Generate one automatically with Gemini or write it yourself.'
                  : 'This section is empty. Click "Edit Markdown" to start writing.'}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {activeTab === 'summary' && (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => void handleGenerateOnePager(selectedProject)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate one-pager with Gemini
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsEditingMarkdown(true)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Write Markdown
                </button>
              </div>
            </div>
          )}
        </Card>
      </div>
    );
  }

  // Main Project Vault Gallery View
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Project Vault
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Keep every resume project ready for deep-dive technical & behavioral grilling.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Project
        </button>
      </div>

      {projects.length > 0 && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by title, role, or tech stack..."
            aria-label="Search projects"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      )}

      {projects.length === 0 ? (
        <EmptyState
          icon={<FolderGit2 className="w-5 h-5" />}
          title="Your Project Vault is empty"
          description="Add the 2–3 projects on your resume so you can rehearse architecture trade-offs, metrics, and hard bugs before project rounds."
          suggestions={[
            'Your flagship full-stack or systems project with measurable results',
            'Any C++ or JavaScript project where you solved performance or concurrency bugs',
            'An internship or capstone project with clear STAR stories for HR follow-ups',
          ]}
          action={
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Your First Project
            </button>
          }
        />
      ) : filteredProjects.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="No matching projects"
          description="Try a different keyword or clear the search input."
          action={
            <button
              type="button"
              onClick={() => setSearch('')}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Clear Search
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredProjects.map((project) => {
            const promptText = buildProjectInterviewPrompt(project);
            const chatGpt = buildChatGptUrl(promptText);
            const isGenerating = generatingId === project.id;

            return (
              <Card key={project.id} padding="md" className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(project.id);
                          setActiveTab('summary');
                        }}
                        className="text-left text-lg font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        {project.name}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {project.role && <span>{project.role}</span>}
                        {project.role && project.techStack.length > 0 && (
                          <span aria-hidden="true">·</span>
                        )}
                        {project.techStack.length > 0 && (
                          <span className="font-mono">{project.techStack.join(' / ')}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(project)}
                        aria-label={`Edit ${project.name}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(project)}
                        aria-label={`Delete ${project.name}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {project.description && (
                    <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {project.description}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                    {project.metrics && (
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Metrics:{' '}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400 line-clamp-2">
                          {project.metrics}
                        </span>
                      </div>
                    )}
                    {project.challenges && (
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Challenge:{' '}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400 line-clamp-2">
                          {project.challenges}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(project.id);
                      setActiveTab('summary');
                    }}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Open Deep-Dive Tabs
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => void handleGenerateOnePager(project)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60 whitespace-nowrap"
                    >
                      {isGenerating ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      One-pager
                    </button>

                    {chatGpt.url ? (
                      <a
                        href={chatGpt.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3 h-3" />
                        ChatGPT
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await copyToClipboard(promptText);
                          showToast(
                            'Prompt exceeded 2,000 characters — copied to clipboard for ChatGPT.',
                            { variant: 'info', durationMs: 6000 }
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3 h-3" />
                        ChatGPT
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(project)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <Copy className="w-3 h-3" />
                      Copy prompt
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Project Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProjectId ? 'Edit Project' : 'Add Project to Vault'}
        subtitle="Capture the concrete engineering facts interviewers probe during project rounds."
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="project-form"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              {editingProjectId ? 'Save Changes' : 'Create Project'}
            </button>
          </>
        }
      >
        <form id="project-form" onSubmit={handleSaveProject} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Project Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g., Distributed Task Queue"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                My Role
              </label>
              <input
                type="text"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                placeholder="e.g., Solo Developer / Backend Lead"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="What problem does this project solve and for whom?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tech Stack (comma-separated)
            </label>
            <input
              type="text"
              value={form.techStackText}
              onChange={(e) => setForm((f) => ({ ...f, techStackText: e.target.value }))}
              placeholder="React, TypeScript, Node.js, PostgreSQL, C++"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Key Challenges Solved
              </label>
              <textarea
                rows={3}
                value={form.challenges}
                onChange={(e) => setForm((f) => ({ ...f, challenges: e.target.value }))}
                placeholder="Race conditions, slow SQL queries, memory leaks, state management..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Metrics & Results
              </label>
              <textarea
                rows={3}
                value={form.metrics}
                onChange={(e) => setForm((f) => ({ ...f, metrics: e.target.value }))}
                placeholder="Cut p95 query latency from 420ms to 45ms; handled 500 concurrent users..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Architecture Decisions & Trade-offs
            </label>
            <textarea
              rows={2}
              value={form.architectureDecisions}
              onChange={(e) =>
                setForm((f) => ({ ...f, architectureDecisions: e.target.value }))
              }
              placeholder="Why did you pick PostgreSQL over MongoDB? Why REST vs WebSockets?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Repository URL (optional)
              </label>
              <input
                type="url"
                value={form.repoUrl}
                onChange={(e) => setForm((f) => ({ ...f, repoUrl: e.target.value }))}
                placeholder="https://github.com/..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Live Demo URL (optional)
              </label>
              <input
                type="url"
                value={form.liveUrl}
                onChange={(e) => setForm((f) => ({ ...f, liveUrl: e.target.value }))}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) handleDeleteProject(deleteTarget);
        }}
        title="Delete Project"
        description={`Delete "${deleteTarget?.name ?? ''}" and all its notes, cheat sheets, and interview questions?`}
        confirmLabel="Delete Project"
        destructive
      />
    </div>
  );
}
