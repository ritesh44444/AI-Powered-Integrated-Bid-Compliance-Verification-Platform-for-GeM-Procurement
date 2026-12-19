import {Brand} from './Brand'
import React from 'react';
import {
  CheckSquare,
  Columns3,
  FileSearch,
  History,
  LayoutDashboard,
  Presentation,
  LogOut,
  UserRound,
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

  } = useWorkspace();

  const handleSelect = (id: NavView) => {
    setActiveView(id);
    onCloseMobile();
  };

  const content = (
    <div className="rail">
      <div className="rail-head">
        <button onClick={()=>handleSelect('dashboard')}><Brand/></button>
        <button className="lg:hidden" aria-label="Close navigation" onClick={onCloseMobile}><X size={19}/></button>
      </div>
      <nav aria-label="Primary navigation">
        {NAV_ITEMS.map(({id,label,icon:Icon})=><React.Fragment key={id}>
          {id==='dashboard'&&<small>Workspace</small>}
          {id==='approvals'&&<small>Review</small>}
          {id==='deck'&&<small>Presentation</small>}
          <button onClick={()=>handleSelect(id)} aria-current={activeView===id?'page':undefined}>
            <Icon className="size-[18px]"/>{label}
            {id==='approvals'&&pendingReviewCount>0&&<b>{pendingReviewCount}</b>}
          </button>
        </React.Fragment>)}
      </nav>
      <div className="rail-foot">
        <i><UserRound size={18}/></i>
        <div>Demo officer<small>Procurement officer</small></div>
        <button aria-label="Sign out" title="Sign out" onClick={()=>location.reload()}><LogOut size={17}/></button>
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
