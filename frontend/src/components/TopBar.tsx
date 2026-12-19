import React from 'react';
import { Menu, Upload } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { NavView } from '../types/compliance';

const VIEW_LABELS: Record<NavView, string> = {
  dashboard: 'Compliance Overview',
  upload: 'Upload Tender & Bids',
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
            GeM Compliance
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
        {activeView !== 'upload' && (
          <button
            type="button"
            onClick={() => setActiveView('upload')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#1E3A8A] hover:bg-[#1E40AF] text-white text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>Upload Bid Package</span>
          </button>
        )}
      </div>
    </header>
  );
};
