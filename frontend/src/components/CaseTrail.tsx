import {useEffect} from 'react'
import {Check} from 'lucide-react'
import {useWorkspace} from '../context/WorkspaceContext'
import type {NavView} from '../types/compliance'
import {Brand} from './Brand'

const STEPS:{id:NavView,label:string}[]=[
  {id:'upload',label:'Tender'},{id:'comparison',label:'Bidders'},{id:'evidence',label:'Bidder File'},
  {id:'approvals',label:'Decision'},{id:'audit',label:'Ledger'},
]

/** Horizontal file-movement trail. Completed steps reflect recorded work, not pages visited. */
export function CaseTrail(){
  const {activeView,setActiveView,activeTender,activeTenderBidders,lastIntegrityResult}=useWorkspace()
  useEffect(()=>{
    document.querySelector('.trail [aria-current=step]')?.scrollIntoView({block:'nearest',inline:'center'})
  },[activeView])
  const decided=activeTenderBidders.filter(b=>b.decision_status!=='PENDING').length
  const done:Partial<Record<NavView,boolean>>={
    upload:!!activeTender?.confirmed,
    comparison:activeTenderBidders.length>0,
    evidence:decided>0,
    approvals:decided>0&&decided===activeTenderBidders.length,
    audit:!!lastIntegrityResult?.valid,
  }
  return <header className="border-b border-ink bg-sheet">
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-b border-rule py-2 text-xs">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4">
          <button onClick={()=>setActiveView('dashboard')} aria-label="e-Anupalan, case register"><Brand/></button>
          {activeTender&&<span className="text-muted">File <span className="font-mono text-ink">{activeTender.gem_bid_id}</span> {activeTender.title}</span>}
        </div>
        <div className="flex items-center gap-4">
          <button className="link" aria-current={activeView==='dashboard'?'page':undefined} onClick={()=>setActiveView('dashboard')}>Register</button>
          <button className="link" aria-current={activeView==='deck'?'page':undefined} onClick={()=>setActiveView('deck')}>Demo deck</button>
          <button className="link" onClick={()=>location.reload()}>Sign out</button>
        </div>
      </div>
      <nav aria-label="File movement"><ol className="trail -ml-2">{STEPS.map(({id,label})=><li key={id}>
        <button onClick={()=>setActiveView(id)} aria-current={activeView===id?'step':undefined}>
          {done[id]&&<span className="trail-check"><Check size={11} strokeWidth={3} aria-hidden="true"/></span>}
          {label}{done[id]&&<span className="sr-only"> (complete)</span>}
        </button></li>)}</ol></nav>
    </div>
  </header>
}

export function KeyHints(){
  const {activeView}=useWorkspace()
  const list=activeView==='comparison'||activeView==='approvals'
  return <footer className="sticky bottom-0 z-10 border-t border-rule bg-paper font-mono text-[11px] text-muted">
    <div className="mx-auto flex max-w-[1360px] flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-1.5 sm:px-6">
      <span className="pointer-coarse:hidden">{list||activeView==='evidence'?<><kbd>J</kbd> next · <kbd>K</kbd> previous bidder · <kbd>/</kbd> search{list&&<> · <kbd>Enter</kbd> open file</>}</>:'e-Anupalan · CH-09'}</span>
      <span>Hackathon demo, not a government website. All registry checks are simulated.</span>
    </div>
  </footer>
}
