import {useMemo,useState} from 'react'
import {useWorkspace} from '../context/WorkspaceContext'
import type {DecisionStatus} from '../types/compliance'
import {formatDateTime} from '../utils/hash'
import {matchesBidder,useBidderKeys} from '../utils/useBidderKeys'
import {PageHeader} from './Brand'
import {DecisionStamp} from './DecisionStamp'
import {RiskText} from './StatusText'

const FILTERS:['ALL'|DecisionStatus,string][]=[['PENDING','Pending'],['APPROVED','Qualified'],['CLARIFICATION','Clarification'],['REJECTED','Disqualified'],['ALL','All']]

export function ApprovalsView(){
  const {tenders,bidders,selectedBidder,setSelectedBidderId,openEvidence,openDecisionModal}=useWorkspace()
  const count=(status:string)=>status==='ALL'?bidders.length:bidders.filter(b=>b.decision_status===status).length
  const [filter,setFilter]=useState<'ALL'|DecisionStatus>(count('PENDING')?'PENDING':'ALL')
  const [query,setQuery]=useState('')
  const rows=useMemo(()=>bidders.filter(b=>(filter==='ALL'||b.decision_status===filter)&&matchesBidder(b,query))
    .sort((a,b)=>a.compliance_score-b.compliance_score),[bidders,filter,query])
  useBidderKeys(rows.map(b=>b.id),selectedBidder?.id,setSelectedBidderId,id=>openEvidence(id))
  return <div className="space-y-4">
    <PageHeader hi="निर्णय" en="Decision" note="Findings are advisory. Only a signed-in officer can seal a decision."/>
    <div className="flex flex-wrap items-center gap-3">
      <input data-search type="search" className="field max-w-xs" aria-label="Search bidders" placeholder="Search name or GSTIN   ( / )" value={query} onChange={e=>setQuery(e.target.value)}/>
      <div className="flex flex-wrap gap-x-4 text-[13px]" role="group" aria-label="Filter by decision">{FILTERS.map(([id,label])=>
        <button key={id} aria-pressed={filter===id} className={filter===id?'font-bold underline underline-offset-4':'text-muted hover:text-ink'} onClick={()=>setFilter(id)}>
          {label} <span className="font-mono text-xs">{count(id)}</span></button>)}</div>
    </div>
    <section className="sheet">{!rows.length?<p className="p-5 text-sm">No evaluations in this view.</p>:
      <div className="overflow-x-auto"><table className="register">
        <thead><tr><th>Bidder</th><th className="text-right">Score</th><th>Risk</th><th>Findings and remarks</th><th>Decision</th></tr></thead>
        <tbody>{rows.map(b=>{
          const flagged=b.checks.filter(c=>['FAIL','MISSING','UNKNOWN'].includes(c.status))
          return <tr key={b.id} data-current={b.id===selectedBidder?.id}>
            <td className="min-w-44"><button className="link text-left font-medium" onClick={()=>openEvidence(b.id)}>{b.company_name}</button>
              <div className="font-mono text-[11px] text-muted">{tenders.find(t=>t.id===b.tender_id)?.gem_bid_id} · {b.id.slice(0,6)}</div></td>
            <td className="text-right font-mono font-semibold">{b.compliance_score??'—'}</td>
            <td><RiskText level={b.risk_level}/></td>
            <td className="min-w-64">{flagged.map(c=><div key={c.id}><button className="link" onClick={()=>openEvidence(b.id,c.check)}>{c.label}</button>: {c.raw.reason}</div>)}
              {!flagged.length&&<span className="text-muted">No open findings</span>}
              {b.decided_at&&<p className="mt-1 text-xs text-muted">“{b.decision_remarks}” {b.decided_by}, <span className="font-mono">{formatDateTime(b.decided_at)}</span></p>}</td>
            <td className="whitespace-nowrap">{b.decision_status==='PENDING'?<button className="action" onClick={()=>openDecisionModal(b.id)}>Decide</button>:
              <button className="px-1 py-2" aria-label={'View seal for '+b.company_name} onClick={()=>openDecisionModal(b.id)}><DecisionStamp status={b.decision_status} small/></button>}</td>
          </tr>})}</tbody>
      </table></div>}</section>
  </div>
}
