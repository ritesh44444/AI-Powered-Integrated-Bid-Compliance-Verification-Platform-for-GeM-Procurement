import {useWorkspace} from '../context/WorkspaceContext'
import {formatShortDate} from '../utils/hash'
import {summarizeChecks} from '../utils/scoring'
import {RiskText} from './StatusText'
import {PageHeader} from './Brand'

export function DashboardView(){
  const {tenders,bidders,audit,setActiveView,setActiveTenderId,openComparison,openEvidence,openDecisionModal}=useWorkspace()
  const queue=bidders.filter(b=>b.decision_status==='PENDING').sort((a,b)=>a.compliance_score-b.compliance_score)
  const scored=bidders.filter(b=>b.compliance_score!=null)
  const average=scored.length?Math.round(scored.reduce((sum,b)=>sum+b.compliance_score,0)/scored.length)+'%':'—'
  const figures=[
    ['Tenders',tenders.length],['Evaluations',bidders.length],['Average score',average],
    ['Pending decisions',queue.length],['High risk',bidders.filter(b=>['HIGH','CRITICAL'].includes(b.risk_level)).length],
    ['Ledger entries',audit.length],
  ]
  const checks=bidders.flatMap(b=>b.checks).filter(c=>c.status!=='NOT_APPLICABLE')
  const labels=[...new Set(checks.map(c=>c.label))]
  return <div className="space-y-5">
    <PageHeader hi="कार्य पंजी" en="Case Register" note="Tenders on file, evaluations awaiting a decision and check outcomes.">
      <button className="action" onClick={()=>setActiveView('upload')}>{tenders.length?'Add documents':'Open first tender'}</button>
    </PageHeader>
    {!tenders.length?<section className="sheet p-5">
      <h2 className="text-base">No tenders on file</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
        <li>Upload a tender PDF and confirm the requirements it contains.</li>
        <li>Upload bidder documents and run verification against seven simulated registries.</li>
        <li>Review each finding, then seal a decision with your remarks.</li>
      </ol>
    </section>:<>
      <dl className="sheet grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {figures.map(([label,value])=><div key={label} className="border-rule px-3 py-2 not-last:border-r">
          <dt className="text-xs text-muted">{label}</dt><dd className="font-mono text-lg font-semibold">{value}</dd>
        </div>)}
      </dl>
      <section className="sheet">
        <div className="sheet-title"><h2>Awaiting decision</h2><button className="link text-xs" onClick={()=>setActiveView('approvals')}>All decisions</button></div>
        {!queue.length?<p className="p-3 text-[13px] text-muted">{bidders.length?'Every evaluation has a decision.':'No bidder has been verified yet.'}</p>:
        <div className="overflow-x-auto"><table className="register">
          <thead><tr><th>Bidder</th><th className="text-right">Score</th><th>Risk</th><th>Open findings</th><th/></tr></thead>
          <tbody>{queue.map(b=>{
            const flagged=b.checks.filter(c=>['FAIL','MISSING','UNKNOWN'].includes(c.status))
            return <tr key={b.id}>
              <td><button className="link text-left font-medium" onClick={()=>openEvidence(b.id,flagged[0]?.check)}>{b.company_name}</button></td>
              <td className="text-right font-mono">{b.compliance_score??'—'}</td>
              <td><RiskText level={b.risk_level}/></td>
              <td>{flagged.map(c=>c.label+' '+c.status.toLowerCase()).join(', ')||(b.risk_level==='N/A'?'No applicable checks':'None')}</td>
              <td className="text-right"><button className="outline-action" onClick={()=>openDecisionModal(b.id)}>Decide</button></td>
            </tr>})}</tbody>
        </table></div>}
      </section>
      <section className="sheet">
        <div className="sheet-title"><h2>Tenders</h2></div>
        <div className="overflow-x-auto"><table className="register">
          <thead><tr><th>File no.</th><th>Title</th><th>Evaluation date</th><th>Requirements</th><th className="text-right">Evaluations</th></tr></thead>
          <tbody>{tenders.map(t=><tr key={t.id}>
            <td className="font-mono whitespace-nowrap">{t.gem_bid_id}</td>
            <td><button className="link text-left font-medium" onClick={()=>{setActiveTenderId(t.id);t.confirmed?openComparison(t.id):setActiveView('upload')}}>{t.title}</button></td>
            <td className="font-mono whitespace-nowrap">{formatShortDate(t.closing_date)}</td>
            <td>{t.confirmed?t.rules.length+' confirmed':'Awaiting confirmation'}</td>
            <td className="text-right font-mono">{bidders.filter(b=>b.tender_id===t.id).length}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      {!!labels.length&&<section className="sheet">
        <div className="sheet-title"><h2>Outcomes by requirement</h2></div>
        <div className="overflow-x-auto"><table className="register">
          <thead><tr><th>Requirement</th>{['Pass','Fail','Missing','Unverified'].map(h=><th key={h} className="text-right">{h}</th>)}</tr></thead>
          <tbody>{labels.map(label=>{
            const s=summarizeChecks(checks.filter(c=>c.label===label))
            return <tr key={label}><td>{label}</td>{[[s.pass,'text-seal'],[s.fail,'text-stamp'],[s.missing,'text-ochre-ink'],[s.unknown,'']].map(([n,tone],i)=>
              <td key={i} className={'text-right font-mono '+(n?tone+' font-semibold':'text-muted')}>{n}</td>)}</tr>
          })}</tbody>
        </table></div>
      </section>}
    </>}
  </div>
}
