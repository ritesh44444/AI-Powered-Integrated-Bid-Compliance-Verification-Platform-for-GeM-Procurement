import React from 'react';
import { Menu, Upload, FlaskConical } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { NavView } from '../types/compliance';

const VIEW_LABELS: Record<NavView, string> = {
  dashboard: 'Dashboard',
  upload: 'Document intake',
  comparison: 'Bidder Comparison',
  evidence: 'Document Evidence',
  approvals: 'Officer Approvals',
  audit: 'Hash-Linked Audit Trail',
  deck: 'Demo Slide Deck',
};

export const TopBar: React.FC<{ onOpenMobile: () => void }> = ({ onOpenMobile }) => {
  const { activeView, setActiveView, activeTender } = useWorkspace();

  return (
    <header className="sticky top-0 z-10 h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation"
          className="lg:hidden p-2 -ml-2 text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-md cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-[#64748B] whitespace-nowrap shrink-0">
            Workspace
          </span>
          <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">
            /
          </span>
          <span className="font-display font-semibold text-[#0F172A] truncate">
            {VIEW_LABELS[activeView]}
          </span>
          {activeTender &&
            (activeView === 'comparison' || activeView === 'evidence') && (
              <>
                <span className="hidden md:inline text-[#CBD5E1]" aria-hidden="true">
                  /
                </span>
                <span className="hidden md:inline font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap shrink-0">
                  {activeTender.gem_bid_id}
                </span>
              </>
            )}
        </nav>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="simulation" title="Fictional demo. All government verification services are simulated."><FlaskConical size={14}/><span>Simulated checks</span></span>
        {activeView !== 'upload' && (
          <button
            type="button"
            onClick={() => setActiveView('upload')}
            aria-label="Upload Bid Package" className="action"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>Upload<span className="hidden sm:inline"> bid package</span></span>
          </button>
        )}
      </div>
    </header>
  );
};
