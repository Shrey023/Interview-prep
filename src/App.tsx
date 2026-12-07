import React from 'react';
import { ToastProvider } from './components';
import { AppShell } from './components/AppShell';
import { BUILT_IN_MODULES, buildCustomTrackerManifest } from './core/registry';
import { PrepOSProvider } from './core/store';

export default function App() {
  return (
    <ToastProvider>
      <PrepOSProvider
        builtInManifests={BUILT_IN_MODULES}
        buildCustomTrackerManifest={buildCustomTrackerManifest}
      >
        <AppShell />
      </PrepOSProvider>
    </ToastProvider>
  );
}
