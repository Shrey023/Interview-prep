import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  downloadStateBackup,
  loadPersistedState,
  migrateState,
  savePersistedState,
} from './storage';
import type {
  AppSettings,
  CustomTrackerDef,
  CustomTrackerField,
  CustomTrackerRow,
  FeatureIdea,
  ModuleManifest,
  PrepOSState,
  ResolvedModule,
} from './types';

interface PrepOSContextValue {
  state: PrepOSState;
  allModules: ResolvedModule[];
  enabledModules: ResolvedModule[];
  activeRoute: string;
  activeModule: ResolvedModule | undefined;
  navigate: (routeOrModuleId: string) => void;
  getModuleSlice: <T>(moduleId: string, fallback: T) => T;
  setModuleSlice: <T>(moduleId: string, updater: T | ((prev: T) => T)) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setModuleEnabled: (moduleId: string, enabled: boolean) => void;
  renameModule: (moduleId: string, customName: string) => void;
  reorderModule: (moduleId: string, direction: 'up' | 'down') => void;
  deleteModuleData: (moduleId: string) => void;
  createCustomTracker: (
    def: Omit<CustomTrackerDef, 'id' | 'createdAt' | 'updatedAt'>
  ) => CustomTrackerDef;
  updateCustomTracker: (
    trackerId: string,
    patch: Partial<Omit<CustomTrackerDef, 'id' | 'createdAt'>>
  ) => void;
  deleteCustomTracker: (trackerId: string) => void;
  addTrackerField: (trackerId: string, field: Omit<CustomTrackerField, 'id'>) => void;
  removeTrackerField: (trackerId: string, fieldId: string) => void;
  upsertTrackerRow: (
    trackerId: string,
    row: Omit<CustomTrackerRow, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => void;
  deleteTrackerRow: (trackerId: string, rowId: string) => void;
  addFeatureIdea: (idea: Omit<FeatureIdea, 'id' | 'createdAt'>) => void;
  updateFeatureIdea: (id: string, patch: Partial<Omit<FeatureIdea, 'id' | 'createdAt'>>) => void;
  deleteFeatureIdea: (id: string) => void;
  exportBackup: (suffix?: string) => string;
  importBackup: (rawJson: string) => { ok: true } | { ok: false; error: string };
}

const PrepOSContext = createContext<PrepOSContextValue | null>(null);

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getHashRoute(): string {
  const hash = window.location.hash.replace(/^#/, '');
  return hash.startsWith('/') ? hash : '';
}

export interface PrepOSProviderProps {
  builtInManifests: ModuleManifest[];
  buildCustomTrackerManifest: (def: CustomTrackerDef) => ModuleManifest;
  children: React.ReactNode;
}

export function PrepOSProvider({
  builtInManifests,
  buildCustomTrackerManifest,
  children,
}: PrepOSProviderProps) {
  const defaultSliceFactories = useMemo(() => {
    const map: Record<string, () => unknown> = {};
    for (const m of builtInManifests) {
      if (m.createInitialSlice) {
        map[m.id] = m.createInitialSlice;
      }
    }
    return map;
  }, [builtInManifests]);

  const [state, setState] = useState<PrepOSState>(() =>
    loadPersistedState(defaultSliceFactories)
  );

  // Persist every state change atomically under the single versioned key
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  // Combine built-in manifests + dynamic custom tracker manifests
  const allModules: ResolvedModule[] = useMemo(() => {
    const customManifests = state.customTrackers.map(buildCustomTrackerManifest);
    const combined = [...builtInManifests, ...customManifests];

    return combined
      .map((manifest, idx) => {
        const cfg = state.modulesConfig[manifest.id];
        const enabled = manifest.isCoreSettings
          ? true
          : cfg
            ? cfg.enabled
            : manifest.defaultEnabled;
        const displayName = cfg?.customName?.trim() || manifest.name;
        const order = cfg?.order ?? (manifest.isCoreSettings ? 1000 : idx);
        return {
          ...manifest,
          displayName,
          enabled,
          order,
        };
      })
      .sort((a, b) => a.order - b.order);
  }, [builtInManifests, buildCustomTrackerManifest, state.customTrackers, state.modulesConfig]);

  const enabledModules = useMemo(
    () => allModules.filter((m) => m.enabled),
    [allModules]
  );

  const [activeRoute, setActiveRoute] = useState<string>(() => {
    const initialHash = getHashRoute();
    if (initialHash) return initialHash;
    return builtInManifests[0]?.route ?? '/resources';
  });

  // Sync browser hash navigation
  useEffect(() => {
    const onHashChange = () => {
      const next = getHashRoute();
      if (next) setActiveRoute(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Ensure activeRoute always resolves to an enabled module
  const activeModule = useMemo(() => {
    const exact = enabledModules.find(
      (m) => m.route === activeRoute || m.id === activeRoute
    );
    return exact ?? enabledModules[0];
  }, [enabledModules, activeRoute]);

  useEffect(() => {
    if (activeModule && activeModule.route !== activeRoute) {
      setActiveRoute(activeModule.route);
      window.location.hash = activeModule.route;
    }
  }, [activeModule, activeRoute]);

  const navigate = useCallback(
    (routeOrModuleId: string) => {
      const target = enabledModules.find(
        (m) => m.route === routeOrModuleId || m.id === routeOrModuleId
      );
      if (!target) return;
      setActiveRoute(target.route);
      window.location.hash = target.route;
    },
    [enabledModules]
  );

  const getModuleSlice = useCallback(
    <T,>(moduleId: string, fallback: T): T => {
      const slice = state.moduleSlices[moduleId];
      return slice === undefined ? fallback : (slice as T);
    },
    [state.moduleSlices]
  );

  const setModuleSlice = useCallback(
    <T,>(moduleId: string, updater: T | ((prev: T) => T)) => {
      setState((prev) => {
        const current = prev.moduleSlices[moduleId] as T;
        const nextVal =
          typeof updater === 'function'
            ? (updater as (p: T) => T)(current)
            : updater;
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          moduleSlices: {
            ...prev.moduleSlices,
            [moduleId]: nextVal,
          },
        };
      });
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  const setModuleEnabled = useCallback((moduleId: string, enabled: boolean) => {
    setState((prev) => {
      const existing = prev.modulesConfig[moduleId];
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        modulesConfig: {
          ...prev.modulesConfig,
          [moduleId]: {
            enabled,
            customName: existing?.customName,
            order: existing?.order ?? Object.keys(prev.modulesConfig).length,
          },
        },
      };
    });
  }, []);

  const renameModule = useCallback((moduleId: string, customName: string) => {
    setState((prev) => {
      const existing = prev.modulesConfig[moduleId];
      const trimmed = customName.trim();
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        modulesConfig: {
          ...prev.modulesConfig,
          [moduleId]: {
            enabled: existing?.enabled ?? true,
            customName: trimmed || undefined,
            order: existing?.order ?? Object.keys(prev.modulesConfig).length,
          },
        },
      };
    });
  }, []);

  const reorderModule = useCallback(
    (moduleId: string, direction: 'up' | 'down') => {
      setState((prev) => {
        // Compute current ordered list excluding core settings pinned at bottom
        const movable = allModules.filter((m) => !m.isCoreSettings);
        const index = movable.findIndex((m) => m.id === moduleId);
        if (index === -1) return prev;
        const swapIndex = direction === 'up' ? index - 1 : index + 1;
        if (swapIndex < 0 || swapIndex >= movable.length) return prev;

        const nextOrder = [...movable];
        const [moved] = nextOrder.splice(index, 1);
        nextOrder.splice(swapIndex, 0, moved);

        const nextConfig = { ...prev.modulesConfig };
        nextOrder.forEach((mod, i) => {
          const existing = nextConfig[mod.id];
          nextConfig[mod.id] = {
            enabled: existing?.enabled ?? mod.defaultEnabled,
            customName: existing?.customName,
            order: i,
          };
        });

        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          modulesConfig: nextConfig,
        };
      });
    },
    [allModules]
  );

  const exportBackup = useCallback(
    (suffix?: string) => {
      const ts = downloadStateBackup(state, suffix);
      setState((prev) => ({
        ...prev,
        updatedAt: ts,
        settings: {
          ...prev.settings,
          lastBackupAt: ts,
        },
      }));
      return ts;
    },
    [state]
  );

  const deleteModuleData = useCallback(
    (moduleId: string) => {
      // Auto-download a safety backup before clearing any module data
      const ts = downloadStateBackup(state, `before-clear-${moduleId}`);

      setState((prev) => {
        const isCustom = prev.customTrackers.some((t) => t.id === moduleId);
        if (isCustom) {
          return {
            ...prev,
            updatedAt: ts,
            settings: { ...prev.settings, lastBackupAt: ts },
            customTrackerRows: {
              ...prev.customTrackerRows,
              [moduleId]: [],
            },
          };
        }

        const nextSlices = { ...prev.moduleSlices };
        // Clear to empty state (do not re-seed when user explicitly deletes data)
        if (Array.isArray(nextSlices[moduleId])) {
          nextSlices[moduleId] = [];
        } else if (
          nextSlices[moduleId] &&
          typeof nextSlices[moduleId] === 'object'
        ) {
          // Reset arrays inside slice object to empty
          const obj = nextSlices[moduleId] as Record<string, unknown>;
          const cleared: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(obj)) {
            cleared[k] = Array.isArray(v) ? [] : null;
          }
          nextSlices[moduleId] = cleared;
        } else {
          nextSlices[moduleId] = [];
        }

        return {
          ...prev,
          updatedAt: ts,
          settings: { ...prev.settings, lastBackupAt: ts },
          moduleSlices: nextSlices,
        };
      });
    },
    [state]
  );

  const createCustomTracker = useCallback(
    (def: Omit<CustomTrackerDef, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const tracker: CustomTrackerDef = {
        ...def,
        id: createId('tracker'),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        updatedAt: now,
        customTrackers: [...prev.customTrackers, tracker],
        customTrackerRows: {
          ...prev.customTrackerRows,
          [tracker.id]: [],
        },
        modulesConfig: {
          ...prev.modulesConfig,
          [tracker.id]: {
            enabled: true,
            order: allModules.filter((m) => !m.isCoreSettings).length,
          },
        },
      }));
      return tracker;
    },
    [allModules]
  );

  const updateCustomTracker = useCallback(
    (
      trackerId: string,
      patch: Partial<Omit<CustomTrackerDef, 'id' | 'createdAt'>>
    ) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        updatedAt: now,
        customTrackers: prev.customTrackers.map((t) =>
          t.id === trackerId ? { ...t, ...patch, updatedAt: now } : t
        ),
      }));
    },
    []
  );

  const deleteCustomTracker = useCallback(
    (trackerId: string) => {
      const ts = downloadStateBackup(state, `before-remove-${trackerId}`);
      setState((prev) => {
        const nextRows = { ...prev.customTrackerRows };
        delete nextRows[trackerId];
        const nextCfg = { ...prev.modulesConfig };
        delete nextCfg[trackerId];
        return {
          ...prev,
          updatedAt: ts,
          settings: { ...prev.settings, lastBackupAt: ts },
          customTrackers: prev.customTrackers.filter((t) => t.id !== trackerId),
          customTrackerRows: nextRows,
          modulesConfig: nextCfg,
        };
      });
    },
    [state]
  );

  const addTrackerField = useCallback(
    (trackerId: string, field: Omit<CustomTrackerField, 'id'>) => {
      const now = new Date().toISOString();
      const newField: CustomTrackerField = {
        ...field,
        id: createId('fld'),
      };
      setState((prev) => ({
        ...prev,
        updatedAt: now,
        customTrackers: prev.customTrackers.map((t) =>
          t.id === trackerId
            ? { ...t, fields: [...t.fields, newField], updatedAt: now }
            : t
        ),
      }));
    },
    []
  );

  const removeTrackerField = useCallback((trackerId: string, fieldId: string) => {
    const now = new Date().toISOString();
    // Removing a field from schema intentionally preserves existing row objects
    setState((prev) => ({
      ...prev,
      updatedAt: now,
      customTrackers: prev.customTrackers.map((t) =>
        t.id === trackerId
          ? {
              ...t,
              fields: t.fields.filter((f) => f.id !== fieldId),
              updatedAt: now,
            }
          : t
      ),
    }));
  }, []);

  const upsertTrackerRow = useCallback(
    (
      trackerId: string,
      row: Omit<CustomTrackerRow, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
    ) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const existingRows = prev.customTrackerRows[trackerId] ?? [];
        const existingIndex = row.id
          ? existingRows.findIndex((r) => r.id === row.id)
          : -1;

        let nextRows: CustomTrackerRow[];
        if (existingIndex >= 0) {
          nextRows = existingRows.map((r, i) =>
            i === existingIndex
              ? { ...r, values: row.values, updatedAt: now }
              : r
          );
        } else {
          nextRows = [
            {
              id: row.id ?? createId('row'),
              values: row.values,
              createdAt: now,
              updatedAt: now,
            },
            ...existingRows,
          ];
        }

        return {
          ...prev,
          updatedAt: now,
          customTrackerRows: {
            ...prev.customTrackerRows,
            [trackerId]: nextRows,
          },
        };
      });
    },
    []
  );

  const deleteTrackerRow = useCallback((trackerId: string, rowId: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      updatedAt: now,
      customTrackerRows: {
        ...prev.customTrackerRows,
        [trackerId]: (prev.customTrackerRows[trackerId] ?? []).filter(
          (r) => r.id !== rowId
        ),
      },
    }));
  }, []);

  const addFeatureIdea = useCallback(
    (idea: Omit<FeatureIdea, 'id' | 'createdAt'>) => {
      const now = new Date().toISOString();
      const entry: FeatureIdea = {
        ...idea,
        id: createId('idea'),
        createdAt: now,
      };
      setState((prev) => ({
        ...prev,
        updatedAt: now,
        featureIdeas: [entry, ...prev.featureIdeas],
      }));
    },
    []
  );

  const updateFeatureIdea = useCallback(
    (id: string, patch: Partial<Omit<FeatureIdea, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        featureIdeas: prev.featureIdeas.map((item) =>
          item.id === id ? { ...item, ...patch } : item
        ),
      }));
    },
    []
  );

  const deleteFeatureIdea = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      featureIdeas: prev.featureIdeas.filter((item) => item.id !== id),
    }));
  }, []);

  const importBackup = useCallback(
    (rawJson: string): { ok: true } | { ok: false; error: string } => {
      try {
        const parsed: unknown = JSON.parse(rawJson);
        if (!parsed || typeof parsed !== 'object' || !('schemaVersion' in parsed)) {
          return {
            ok: false,
            error: 'This file does not look like a valid PrepOS JSON backup.',
          };
        }
        const migrated = migrateState(parsed, defaultSliceFactories);
        setState({
          ...migrated,
          updatedAt: new Date().toISOString(),
        });
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Could not parse JSON file. Make sure it is an unmodified PrepOS backup.',
        };
      }
    },
    [defaultSliceFactories]
  );

  const value: PrepOSContextValue = {
    state,
    allModules,
    enabledModules,
    activeRoute,
    activeModule,
    navigate,
    getModuleSlice,
    setModuleSlice,
    updateSettings,
    setModuleEnabled,
    renameModule,
    reorderModule,
    deleteModuleData,
    createCustomTracker,
    updateCustomTracker,
    deleteCustomTracker,
    addTrackerField,
    removeTrackerField,
    upsertTrackerRow,
    deleteTrackerRow,
    addFeatureIdea,
    updateFeatureIdea,
    deleteFeatureIdea,
    exportBackup,
    importBackup,
  };

  return <PrepOSContext.Provider value={value}>{children}</PrepOSContext.Provider>;
}

export function usePrepOS(): PrepOSContextValue {
  const ctx = useContext(PrepOSContext);
  if (!ctx) {
    throw new Error('usePrepOS must be used inside PrepOSProvider');
  }
  return ctx;
}
