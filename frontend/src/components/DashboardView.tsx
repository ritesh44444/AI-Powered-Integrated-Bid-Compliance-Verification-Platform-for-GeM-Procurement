import {useWorkspace} from '../context/WorkspaceContext'
import {formatShortDate} from '../utils/hash'
import {useState} from 'react'
import {Category,Filters,category,type Filter} from './Category'
import {RiskText} from './StatusText'
import {PageHeader} from './Brand'

export function DashboardView(){
  const {tenders,bidders,setActiveView,setActiveTenderId,openComparison,openEvidence}=useWorkspace()
  const [filter,setFilter]=useState<Filter>('All bids')
  const queue=bidders.filter(b=>filter==='All bids'||category(b)===filter)
    .sort((a,b)=>Number(b.decision_status==='PENDING')-Number(a.decision_status==='PENDING'))
  return <div className="space-y-5">
    <PageHeader hi="कार्य पंजी" en="Overview">
      <button className="action" onClick={()=>setActiveView('upload')}>{tenders.length?'Add documents':'Open first tender'}</button>
    </PageHeader>
    {!tenders.length?<section className="sheet p-5">
      <h2 className="text-base">No tenders on file</h2>
      <p className="mt-2 text-sm text-muted">Upload a tender PDF to start reviewing bids.</p>
    </section>:<>
      <Filters bids={bidders} value={filter} onChange={setFilter}/>
      <section className="sheet">
        <div className="sheet-title"><h2>Current bids</h2><button className="link text-xs" onClick={()=>setActiveView('approvals')}>Review decisions</button></div>
        {!queue.length?<p className="p-4 text-sm text-muted">No bids in this category.</p>:
        <div className="overflow-x-auto"><table className="register">
          <thead><tr><th>Tender ID</th><th>Bidder</th><th>Category</th><th className="text-right">Score</th><th>Risk</th><th>Open findings</th><th>Decision</th></tr></thead>
          <tbody>{queue.map(b=>{
            const flagged=b.checks.filter(c=>['FAIL','MISSING','UNKNOWN'].includes(c.status))
            return <tr key={b.id}>
              <td className="font-mono">{tenders.find(t=>t.id===b.tender_id)?.gem_bid_id}</td>
              <td><button className="link text-left font-medium" onClick={()=>openEvidence(b.id,flagged[0]?.check)}>{b.company_name}</button> · v{b.revision}</td>
              <td><Category bid={b}/></td>
              <td className="text-right font-mono">{b.compliance_score??'—'}</td>
              <td><RiskText level={b.risk_level}/></td>
              <td>{flagged.map(c=>c.label+' '+c.status.toLowerCase()).join(', ')||(b.risk_level==='N/A'?'No applicable checks':'None')}</td>
              <td><button className="link capitalize" onClick={()=>openEvidence(b.id)}>{b.decision_status.toLowerCase()}</button></td>
            </tr>})}</tbody>
        </table></div>}
      </section>
      <section className="sheet">
        <div className="sheet-title"><h2>Tenders</h2></div>
        <div className="overflow-x-auto"><table className="register">
          <thead><tr><th>Tender ID</th><th>Title</th><th>Evaluation date</th><th>Requirements</th><th className="text-right">Bids</th></tr></thead>
          <tbody>{tenders.map(t=><tr key={t.id}>
            <td className="font-mono whitespace-nowrap">{t.gem_bid_id}</td>
            <td><button className="link text-left font-medium" onClick={()=>{setActiveTenderId(t.id);t.confirmed?openComparison(t.id):setActiveView('upload')}}>{t.title}</button></td>
            <td className="font-mono whitespace-nowrap">{formatShortDate(t.closing_date)}</td>
            <td>{t.confirmed?t.rules.length+' confirmed':'Awaiting confirmation'}</td>
            <td className="text-right font-mono">{bidders.filter(b=>b.tender_id===t.id).length}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
    </>}
  </div>
}
