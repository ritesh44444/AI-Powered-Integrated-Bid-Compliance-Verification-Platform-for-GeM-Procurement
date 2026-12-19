import {useMemo,useState} from 'react'
import {useWorkspace} from '../context/WorkspaceContext'
import type {RiskLevel} from '../types/compliance'
import {matchesBidder,useBidderKeys} from '../utils/useBidderKeys'
import {PageHeader} from './Brand'
import {CheckStatusText,DecisionText,RiskText} from './StatusText'

type SortKey='score'|'coverage'|'name'
const COLUMNS:Record<string,string>={GSTN:'GSTN',PAN_MCA21:'PAN/MCA',UDYAM:'Udyam',EPFO:'EPFO',ESIC:'ESIC',
  DIGILOCKER:'DigiLocker',DEBARMENT:'Debarment',LOCAL_CONTENT:'Local %',OEM:'OEM'}

export function ComparisonView(){
  const {tenders,activeTenderId,setActiveTenderId,activeTenderBidders,selectedBidder,setSelectedBidderId,
    openEvidence,openDecisionModal,setActiveView}=useWorkspace()
  const [query,setQuery]=useState('')
  const [risk,setRisk]=useState<'ALL'|RiskLevel>('ALL')
  const [sort,setSort]=useState<{key:SortKey,up:boolean}>({key:'score',up:false})
  const columns=Object.keys(COLUMNS).filter(key=>activeTenderBidders.some(b=>b.checks.some(c=>c.check===key)))
  const rows=useMemo(()=>activeTenderBidders
    .filter(b=>(risk==='ALL'||b.risk_level===risk)&&matchesBidder(b,query))
    .sort((a,b)=>{
      const diff=sort.key==='name'?a.company_name.localeCompare(b.company_name):
        sort.key==='score'?a.compliance_score-b.compliance_score:a.coverage-b.coverage
      return sort.up?diff:-diff
    }),[activeTenderBidders,query,risk,sort])
  useBidderKeys(rows.map(b=>b.id),selectedBidder?.id,setSelectedBidderId,id=>openEvidence(id))
  const sorter=(key:SortKey,label:string)=><button onClick={()=>setSort({key,up:sort.key===key?!sort.up:key==='name'})}>
    {label}{sort.key===key?(sort.up?' ↑':' ↓'):''}</button>
  const order=(key:SortKey)=>sort.key===key?(sort.up?'ascending':'descending'):undefined

  return <div className="space-y-4">
    <PageHeader hi="बोलीदाता" en="Bidders" note="Select any check to open its source and registry result.">
      <label className="text-xs text-muted">Tender
        <select className="field max-w-72" value={activeTenderId} onChange={e=>setActiveTenderId(e.target.value)}>
          {tenders.map(t=><option key={t.id} value={t.id}>{t.gem_bid_id} · {t.title}</option>)}
        </select></label>
      <button className="action" onClick={()=>setActiveView('upload')}>Add bidder</button>
    </PageHeader>
    <div className="flex flex-wrap items-center gap-3">
      <input data-search type="search" className="field max-w-xs" aria-label="Search bidders" placeholder="Search name or GSTIN   ( / )"
        value={query} onChange={e=>setQuery(e.target.value)}/>
      <select className="field w-auto" aria-label="Filter by risk" value={risk} onChange={e=>setRisk(e.target.value as RiskLevel)}>
        <option value="ALL">All risk levels</option><option value="LOW">Low risk</option><option value="MEDIUM">Medium risk</option><option value="HIGH">High risk</option>
      </select>
      <span className="font-mono text-xs text-muted">{rows.length} of {activeTenderBidders.length}</span>
    </div>
    <section className="sheet">
      {!rows.length?<p className="p-5 text-sm">{activeTenderBidders.length?'No bidder matches this search.':'No bidder has been verified for this tender. Add one to begin.'}</p>:
      <div className="overflow-x-auto"><table className="register">
        <thead><tr>
          <th aria-sort={order('name')}>{sorter('name','Bidder')}</th>
          <th aria-sort={order('score')} className="text-right">{sorter('score','Score')}</th>
          <th>Risk</th>
          <th aria-sort={order('coverage')} className="text-right">{sorter('coverage','Coverage')}</th>
          {columns.map(c=><th key={c}>{COLUMNS[c]}</th>)}<th>Decision</th><th/>
        </tr></thead>
        <tbody>{rows.map(b=><tr key={b.id} data-current={b.id===selectedBidder?.id}>
          <td className="min-w-44"><button className="link text-left font-medium" onClick={()=>openEvidence(b.id)}>{b.company_name}</button>
            <div className="font-mono text-[11px] text-muted">{b.gstin} · rules v{b.rules_version} · {b.id.slice(0,6)}</div></td>
          <td className="text-right font-mono font-semibold">{b.compliance_score??'—'}</td>
          <td><RiskText level={b.risk_level}/></td>
          <td className="text-right font-mono">{b.coverage??'—'}%</td>
          {columns.map(key=>{
            const c=b.checks.find(x=>x.check===key)
            return <td key={key}>{c?<button className="hover:underline" onClick={()=>openEvidence(b.id,key)} title={c.reason}
              aria-label={`${b.company_name}, ${c.label}: ${c.status}`}><CheckStatusText status={c.status} compact/></button>:'—'}</td>
          })}
          <td><DecisionText status={b.decision_status}/></td>
          <td className="text-right"><button className="outline-action" onClick={()=>openDecisionModal(b.id)}>{b.decision_status==='PENDING'?'Decide':'View seal'}</button></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
  </div>
}
