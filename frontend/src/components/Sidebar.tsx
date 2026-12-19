import React from 'react';
import {
  CheckSquare,
  Columns3,
  FileSearch,
  History,
  LayoutDashboard,
  Presentation,
  Server,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { NavView } from '../types/compliance';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'upload', label: 'Upload', icon: Upload },
  { id: 'comparison', label: 'Bidder Comparison', icon: Columns3 },
  { id: 'evidence', label: 'Evidence Viewer', icon: FileSearch },
  { id: 'approvals', label: 'Approvals', icon: CheckSquare },
  { id: 'audit', label: 'Audit Trail', icon: History },
  { id: 'deck', label: 'Demo Deck', icon: Presentation },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const {
    activeView,
    setActiveView,
    pendingReviewCount,
    dataSource,
    setBackendModalOpen,
  } = useWorkspace();

  const handleSelect = (id: NavView) => {
    setActiveView(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0] w-[248px] shrink-0">
      <div className="flex items-center justify-between h-16 px-5 border-b border-[#E2E8F0] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="flex items-center justify-center w-8 h-8 rounded-md bg-[#1E3A8A] text-white shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <span className="font-display font-bold text-[15px] tracking-tight text-[#0F172A]">
            GeM Comply
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-[#475569] hover:text-[#0F172A] rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-[13.5px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#EFF6FF] text-[#1E3A8A]'
                  : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#1E3A8A]' : 'text-[#64748B]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'approvals' && pendingReviewCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-[#1E3A8A]' : 'text-[#64748B]'
                  }`}
                >
                  {pendingReviewCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E2E8F0] space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            setBackendModalOpen(true);
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] transition-colors text-left cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Server className="w-3.5 h-3.5 text-[#475569] shrink-0" />
            <span className="text-xs font-medium text-[#334155] truncate">
              {dataSource === 'api' ? 'FastAPI Connected' : 'Sample Fallback'}
            </span>
          </span>
          <span className="text-[11px] font-medium text-[#1E3A8A] whitespace-nowrap shrink-0">
            Configure
          </span>
        </button>

        <div className="flex items-center gap-2.5 px-2 pt-1">
          <div className="w-8 h-8 rounded-md bg-[#E2E8F0] text-[#0F172A] flex items-center justify-center text-xs font-semibold shrink-0">
            RM
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[#0F172A] truncate">R. Menon</p>
            <p className="text-xs text-[#64748B] truncate">Procurement Officer</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-screen sticky top-0 z-20 shrink-0">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
