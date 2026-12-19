import {useWorkspace} from '../context/WorkspaceContext'
import {request} from '../services/complianceApi'
import {Brand} from './Brand'

const pages=[
  ['dashboard','Overview'],['upload','Upload'],['comparison','Bids'],
  ['approvals','Decisions'],['audit','Audit trail']
] as const

export function CaseTrail(){
  const {activeView,setActiveView,username}=useWorkspace()
  const activeTab=activeView==='evidence'?'comparison':activeView==='newTender'?'upload':activeView
  return <header className="border-b border-rule bg-sheet">
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <button aria-label="e-Anupalan overview" className="text-left" onClick={()=>setActiveView('dashboard')}>
          <Brand workspace/>
        </button>
        <div className="flex items-center gap-4 text-xs">
          <span className="text-muted">Simulated registries</span>
          <span className="font-medium">{username}</span>
          <button className="outline-action" onClick={async()=>{
            try{await request('/auth/logout',{})}finally{location.reload()}
          }}>Sign out</button>
        </div>
      </div>
      <nav aria-label="Workspace" className="flex flex-wrap gap-x-4 sm:gap-x-8 text-[13px]">
        {pages.map(([id,label])=><button key={id} onClick={()=>setActiveView(id)}
          className="border-b-2 border-transparent py-3 text-muted aria-[current=page]:border-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink"
          aria-current={activeTab===id?'page':undefined}>{label}</button>)}
      </nav>
    </div>
  </header>
}
