/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ApprovalsView } from './components/ApprovalsView';
import { AuditTimelineView } from './components/AuditTimelineView';
import { ComparisonView } from './components/ComparisonView';
import { DashboardView } from './components/DashboardView';
import { DecisionModal } from './components/DecisionModal';
import { DemoDeckView } from './components/DemoDeckView';
import { EvidenceViewer } from './components/EvidenceViewer';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { UploadView } from './components/UploadView';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';

const WorkspaceShell: React.FC = () => {
  const { activeView, loading } = useWorkspace();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const renderView = () => {
    if (loading) {
      return (
        <div className="space-y-6" aria-busy="true" aria-label="Loading workspace">
          <div className="h-8 w-64 bg-[#E2E8F0] rounded animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />
            ))}
          </div>
          <div className="h-80 bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />
        </div>
      );
    }

    switch (activeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'upload':
        return <UploadView />;
      case 'comparison':
        return <ComparisonView />;
      case 'evidence':
        return <EvidenceViewer />;
      case 'approvals':
        return <ApprovalsView />;
      case 'audit':
        return <AuditTimelineView />;
      case 'deck':
        return <DemoDeckView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      <Sidebar
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar onOpenMobile={() => setMobileNavOpen(true)} />
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <p className="mb-4 text-xs text-blue-900">Fictional procurement demo · All government verification services are simulated.</p>
          {renderView()}
        </main>
      </div>

      <DecisionModal />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <WorkspaceProvider>
      <WorkspaceShell />
    </WorkspaceProvider>
  );
}
