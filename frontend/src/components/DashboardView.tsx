import {useWorkspace} from '../context/WorkspaceContext'
import {formatShortDate} from '../utils/hash'
import {useState} from 'react'
import {Category,Filters,category,type Filter} from './Category'
import {DecisionText} from './StatusText'
import {PageHeader} from './Brand'
import {matchesBidder} from '../utils/useBidderKeys'

export function DashboardView(){
  const {tenders,bidders,setActiveView,openEvidence,openDecisionModal}=useWorkspace()
  const [filter,setFilter]=useState<Filter>('All bids')
  const [search,setSearch]=useState('')
  const [pendingOnly,setPendingOnly]=useState(false)
  const tendersById=new Map(tenders.map(t=>[t.id,t]))
  const bidCounts=new Map<string,number>()
  for(const bid of bidders)bidCounts.set(bid.tender_id,(bidCounts.get(bid.tender_id)??0)+1)
  const query=search.trim().toLowerCase()
  const matchingBids=bidders.filter(b=>{
    const tender=tendersById.get(b.tender_id)
    const matchesTender=Boolean(tender&&[tender.title,tender.gem_bid_id].some(s=>s.toLowerCase().includes(query)))
    return (!pendingOnly||b.decision_status==='PENDING')&&(matchesTender||matchesBidder(b,query))
  })
  const queue=matchingBids.filter(b=>filter==='All bids'||category(b)===filter)
    .sort((a,b)=>Number(b.decision_status==='PENDING')-Number(a.decision_status==='PENDING'))
  return <div className="space-y-5">
    <PageHeader hi="कार्य पंजी" en="Overview">
      <button className="action" onClick={()=>setActiveView('newTender')}>Add tender</button>
    </PageHeader>
    {!tenders.length?<section className="sheet p-5">
      <h2 className="text-base">No tenders on file</h2>
      <p className="mt-2 text-sm text-muted">Upload a tender PDF to start reviewing bids.</p>
    </section>:<>
      <div className="flex flex-wrap items-center gap-3">
        <input className="field max-w-sm" type="search" aria-label="Search by bidder, GSTIN or tender"
          placeholder="Search bidder, GSTIN or tender" value={search} onChange={e=>setSearch(e.target.value)}/>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pendingOnly}
          onChange={e=>setPendingOnly(e.target.checked)}/> Pending decisions only</label>
      </div>
      <Filters bids={matchingBids} value={filter} onChange={setFilter}/>
      <section className="sheet">
        <div className="sheet-title"><h2>Current bids</h2><button className="link text-xs" onClick={()=>setActiveView('approvals')}>Review decisions</button></div>
        {!queue.length?<p className="p-4 text-sm text-muted">{bidders.length?'No bids match these filters.':'No bids have been verified yet.'}</p>:
        <div className="overflow-x-auto"><table className="register">
          <thead><tr><th>Bidder</th><th>Result</th><th className="hidden md:table-cell">Open findings</th><th>Decision</th></tr></thead>
          <tbody>{queue.map(b=>{
            const flagged=b.checks.filter(c=>['FAIL','MISSING','UNKNOWN'].includes(c.status))
            return <tr key={b.id}>
              <td><button className="link text-left font-medium" onClick={()=>openEvidence(b.id,flagged[0]?.check)}>{b.company_name}</button>
                <div className="whitespace-nowrap font-mono text-[11px] text-muted">{tendersById.get(b.tender_id)?.gem_bid_id} · v{b.revision}</div></td>
              <td><Category bid={b}/><div className="mt-1 whitespace-nowrap font-mono text-xs text-muted">{b.compliance_score==null?'—':b.compliance_score+' / 100'}</div></td>
              <td className="hidden md:table-cell">{flagged.length?<><button className="link text-left" onClick={()=>openEvidence(b.id,flagged[0].check)}>{flagged[0].label}</button>
                {flagged.length>1&&<span className="ml-2 whitespace-nowrap text-xs text-muted">+{flagged.length-1} more</span>}</>:<span className="text-muted">None</span>}</td>
              <td><button className="link whitespace-nowrap font-medium" onClick={()=>b.decision_status==='PENDING'?openEvidence(b.id,flagged[0]?.check):openDecisionModal(b.id)}>
                {b.decision_status==='PENDING'?'Review bid':'View decision'}</button>
                <div className="mt-1 hidden sm:block"><DecisionText status={b.decision_status}/></div></td>
            </tr>})}</tbody>
        </table></div>}
      </section>
      <section className="sheet">
        <div className="sheet-title"><h2>Tenders</h2></div>
        <div className="overflow-x-auto"><table className="register">
          <thead><tr><th>Tender ID</th><th>Title</th><th>Evaluation date</th><th>Requirements</th><th className="text-right">Bids</th></tr></thead>
          <tbody>{tenders.map(t=><tr key={t.id}>
            <td className="font-mono whitespace-nowrap">{t.gem_bid_id}</td>
            <td><button className="link text-left font-medium" onClick={()=>setActiveView(t.confirmed?'comparison':'upload',t.id)}>{t.title}</button></td>
            <td className="font-mono whitespace-nowrap">{formatShortDate(t.closing_date)}</td>
            <td>{t.confirmed?t.rules.filter(rule=>rule.applicable).length+' confirmed':'Awaiting confirmation'}</td>
            <td className="text-right font-mono">{bidCounts.get(t.id)??0}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
    </>}
  </div>
}
