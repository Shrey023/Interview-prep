import React, { useMemo, useState } from 'react';
import { Download, Menu, Moon, Sun, X } from 'lucide-react';
import { IconRenderer } from './IconRenderer';
import { useToast } from './Toast';
import { usePrepOS } from '../core/store';
import { isBackupReminderDue } from '../core/storage';

export function AppShell() {
  const { state, enabledModules, activeModule, navigate, updateSettings, exportBackup } =
    usePrepOS();
  const { showToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryModules = useMemo(
    () => enabledModules.filter((m) => !m.isCoreSettings),
    [enabledModules]
  );
  const settingsModule = useMemo(
    () => enabledModules.find((m) => m.isCoreSettings),
    [enabledModules]
  );

  // Mobile bottom tabs: up to 4 primary modules + More/Settings
  const mobileBarModules = primaryModules.slice(0, 4);
  const overflowModules = [
    ...primaryModules.slice(4),
    ...(settingsModule ? [settingsModule] : []),
  ];

  const backupDue = isBackupReminderDue(state);
  const ActiveComponent = activeModule?.component;

  const toggleTheme = () => {
    updateSettings({
      theme: state.settings.theme === 'dark' ? 'light' : 'dark',
    });
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-14 flex items-center px-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (primaryModules[0]) navigate(primaryModules[0].route);
            }}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            PrepOS
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
        >
          {primaryModules.map((mod) => {
            const isActive = activeModule?.id === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => navigate(mod.route)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <IconRenderer name={mod.icon} className="w-4 h-4 shrink-0" />
                <span className="truncate">{mod.displayName}</span>
              </button>
            );
          })}
        </nav>

        {settingsModule && (
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => navigate(settingsModule.route)}
              aria-current={activeModule?.id === settingsModule.id ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeModule?.id === settingsModule.id
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <IconRenderer name={settingsModule.icon} className="w-4 h-4 shrink-0" />
              <span className="truncate">{settingsModule.displayName}</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="md:hidden font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              PrepOS
            </span>
            <span className="md:hidden text-slate-300 dark:text-slate-700" aria-hidden="true">
              /
            </span>
            <span className="hidden md:inline text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
              Workspace
            </span>
            <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
              /
            </span>
            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
              {activeModule?.displayName ?? 'PrepOS'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                exportBackup();
                showToast('JSON backup exported.', { variant: 'success' });
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export Backup
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                state.settings.theme === 'dark'
                  ? 'Switch to light theme'
                  : 'Switch to dark theme'
              }
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 shrink-0"
            >
              {state.settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
          {backupDue && (
            <div className="mb-6 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                <strong>Weekly backup reminder:</strong> It has been at least{' '}
                <span className="font-mono tabular-nums">
                  {state.settings.backupReminderDays}
                </span>{' '}
                days since your last JSON export. Save a local copy so your prep history stays safe.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    exportBackup();
                    showToast('Backup exported. Reminder reset.', { variant: 'success' });
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 hover:bg-amber-700 text-white transition-colors whitespace-nowrap"
                >
                  Export Now
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      dismissedBackupBannerDate: new Date().toISOString().slice(0, 10),
                    })
                  }
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors whitespace-nowrap"
                >
                  Later
                </button>
              </div>
            </div>
          )}

          {activeModule && ActiveComponent ? (
            <ActiveComponent
              moduleId={activeModule.id}
              displayName={activeModule.displayName}
            />
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              No enabled modules found. Enable a module in Settings.
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-around px-1"
      >
        {mobileBarModules.map((mod) => {
          const isActive = activeModule?.id === mod.id;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => {
                navigate(mod.route);
                setMobileMenuOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 min-w-0 flex-1 rounded-md transition-colors ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <IconRenderer name={mod.icon} className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-medium truncate max-w-full">
                {mod.displayName}
              </span>
            </button>
          );
        })}

        {overflowModules.length === 1 ? (
          <button
            type="button"
            onClick={() => {
              navigate(overflowModules[0].route);
              setMobileMenuOpen(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 min-w-0 flex-1 rounded-md transition-colors ${
              activeModule?.id === overflowModules[0].id
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <IconRenderer name={overflowModules[0].icon} className="w-4 h-4 shrink-0" />
            <span className="text-[11px] font-medium truncate max-w-full">
              {overflowModules[0].displayName}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 min-w-0 flex-1 rounded-md transition-colors ${
              mobileMenuOpen
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4 shrink-0" />
            ) : (
              <Menu className="w-4 h-4 shrink-0" />
            )}
            <span className="text-[11px] font-medium">More</span>
          </button>
        )}
      </nav>

      {/* Mobile Overflow Sheet */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-slate-950/40 flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 pb-20 space-y-1.5 max-h-[70vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                All Modules
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {overflowModules.map((mod) => {
              const isActive = activeModule?.id === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    navigate(mod.route);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <IconRenderer name={mod.icon} className="w-4 h-4 shrink-0" />
                  <span className="truncate">{mod.displayName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
