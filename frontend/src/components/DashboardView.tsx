import {ArrowRight, ArrowUpRight, Files, ClipboardCheck, ChartNoAxesCombined, ShieldAlert, FileText, ScanLine, Scale, Upload, CheckCheck, ChevronRight} from 'lucide-react'
import {useWorkspace} from '../context/WorkspaceContext'
import {formatShortDate} from '../utils/hash'
import {RiskText} from './StatusText'
import {Seal} from './Brand'
import type {BidderSubmission} from '../types/compliance'

const steps=[
  {icon:FileText,title:'Upload a tender',text:'Check the extracted clauses and confirm the scoring rules.'},
  {icon:ScanLine,title:'Verify bidder evidence',text:'Compare declarations against the tender and seven simulated registries.'},
  {icon:Scale,title:'Record your decision',text:'Review flagged checks and sign with a reason in the audit trail.'},
]

function RiskChart({items}:{items:BidderSubmission[]}){
  const groups=[
    {name:'Low',color:'#16ac89',count:items.filter(x=>x.risk_level==='LOW').length},
    {name:'Medium',color:'#f5ae43',count:items.filter(x=>x.risk_level==='MEDIUM').length},
    {name:'High',color:'#ef6170',count:items.filter(x=>['HIGH','CRITICAL'].includes(x.risk_level)).length},
  ]
  const total=groups.reduce((sum,g)=>sum+g.count,0)
  const gap=groups.filter(g=>g.count).length>1?1:0
  return <section className="paper distribution">
    <h2>Risk distribution</h2>
    <div className="donut">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="50" stroke="#eff2f8"/>
        {groups.map((g,i)=>g.count>0&&<circle key={g.name} cx="60" cy="60" r="50" stroke={g.color}
          pathLength="100" strokeDasharray={Math.max(.1,100*g.count/total-gap)+' 100'}
          strokeDashoffset={-100*groups.slice(0,i).reduce((sum,x)=>sum+x.count,0)/total}/>)}
      </svg>
      <div><b>{total}</b><small>{total===1?'Evaluation':'Evaluations'}</small></div>
    </div>
    {groups.map(g=><div key={g.name} className="legend"><i style={{background:g.color}}/>{g.name} risk
      <b>{g.count}</b><span>{total?Math.round(g.count*100/total)+'%':'—'}</span></div>)}
  </section>
}

export function DashboardView(){
  const {tenders,bidders,audit,setActiveView,setActiveTenderId,openComparison,openEvidence,openDecisionModal}=useWorkspace()
  const queue=bidders.filter(b=>b.decision_status==='PENDING').sort((a,b)=>a.compliance_score-b.compliance_score)
  const scored=bidders.filter(b=>b.compliance_score!=null)
  const average=scored.length?Math.round(scored.reduce((sum,b)=>sum+b.compliance_score,0)/scored.length)+'%':'—'
  const metrics=[
    {icon:Files,label:'Tenders',value:tenders.length,tone:'blue',note:tenders.filter(t=>t.confirmed).length+' confirmed'},
    {icon:ChartNoAxesCombined,label:'Average score',value:average,tone:'green',note:scored.length===1?'1 evaluation':scored.length+' evaluations'},
    {icon:ClipboardCheck,label:'Pending review',value:queue.length,tone:'gold',note:'Unsigned'},
    {icon:ShieldAlert,label:'High risk',value:bidders.filter(b=>['HIGH','CRITICAL'].includes(b.risk_level)).length,tone:'red',note:'Flagged for review'},
  ]
  const checks=bidders.flatMap(b=>b.checks).filter(c=>c.status!=='NOT_APPLICABLE')
  const labels=[...new Set(checks.map(c=>c.label))]
  return <div className="overview">
    <div className="title-line">
      <div><h1>Bid compliance</h1>
      <p>{tenders.length?'Review tender activity, bidder risk and outstanding decisions.':'Start your first evaluation with a fictional tender PDF.'}</p></div>
      {!!audit.length&&<button className="text-link" onClick={()=>setActiveView('audit')}>{audit.length} audit events <ArrowUpRight size={15}/></button>}
    </div>
    {!tenders.length?<div className="onboard">
      <section className="intro">
        <div><small>Officer workspace</small><h2>Start a bid review</h2>
        <p>Upload your tender to extract requirements, set weights and check bidder documents.</p>
        <button className="action" onClick={()=>setActiveView('upload')}><Upload size={17}/>Upload tender</button></div>
        <Seal/>
      </section>
      <h2>How it works</h2>
      <div className="steps">{steps.map(({icon:Icon,title,text},i)=><article key={title} className="paper">
        <div><i className={'square '+['blue','green','gold'][i]}><Icon size={21}/></i><small>0{i+1}</small></div>
        <h3>{title}</h3><p>{text}</p>
      </article>)}</div>
    </div>:<>
      <section className="metrics">{metrics.map(({icon:Icon,label,value,tone,note})=>
        <article key={label} className="paper"><div><i className={'square '+tone}><Icon size={19}/></i>{label}</div>
          <strong>{value}</strong> <small>{note}</small>
        </article>)}</section>
      <div className="dashboard-grid">
        <div className="dashboard-left">
          <section className="paper">
            <div className="section-title"><h2>Review queue <sup>{queue.length}</sup></h2>
              <button className="text-link" onClick={()=>setActiveView('approvals')}>Approvals <ArrowRight size={15}/></button></div>
            {!queue.length&&<div className="all-clear"><CheckCheck size={23}/>{bidders.length?'All evaluations reviewed':'Upload bidder documents to begin verification.'}</div>}
            {queue.map(b=>{
              const flagged=b.checks.filter(c=>['FAIL','MISSING','UNKNOWN'].includes(c.status))
              const first=flagged[0]
              return <div className="review-line" key={b.id}>
                <button className="bid-name" onClick={()=>openEvidence(b.id,first?.check)} title="Inspect evidence">
                  <span>{b.company_name}</span>
                  <small>{first?first.label+' · '+first.status.toLowerCase()+(flagged.length>1?' +'+(flagged.length-1):''):b.risk_level==='N/A'?'No applicable checks':'All applicable checks passed'}</small>
                </button>
                <RiskText level={b.risk_level}/>
                <div className="score">{b.compliance_score==null?'—':b.compliance_score+'%'}<small>{b.provisional?'Provisional':'Score'}</small></div>
                <button className="outline-action" onClick={()=>openDecisionModal(b.id)}>Review <ChevronRight size={14}/></button>
              </div>
            })}
          </section>
          <section className="paper">
            <div className="section-title"><h2>Tenders</h2><button className="text-link" onClick={()=>setActiveView('upload')}>Upload <Upload size={15}/></button></div>
            {tenders.map(t=><button key={t.id} className="tender-line" onClick={()=>{setActiveTenderId(t.id);t.confirmed?openComparison(t.id):setActiveView('upload')}}>
              <FileText size={19}/><div><strong>{t.title}</strong><small>{t.gem_bid_id} · {formatShortDate(t.closing_date)} · {t.confirmed?t.rules.length+' rules':'Draft'}</small></div>
              <span>{bidders.filter(b=>b.tender_id===t.id).length} evaluated</span><ChevronRight size={16}/>
            </button>)}
          </section>
        </div>
        <RiskChart items={bidders}/>
      </div>
      {!!labels.length&&<section className="paper">
        <div className="section-title"><h2>Check outcomes</h2><small>Pass rate by requirement</small></div>
        <div className="outcomes">{labels.map(label=>{
          const group=checks.filter(c=>c.label===label)
          const passed=group.filter(c=>c.status==='PASS').length
          return <div key={label}><div>{label}<span>{passed} / {group.length} passed</span></div>
            <div className="track">{['PASS','FAIL','MISSING','UNKNOWN'].map(status=>{
              const count=group.filter(c=>c.status===status).length
              return <i key={status} data-status={status} title={count+' '+status.toLowerCase()} style={{width:100*count/group.length+'%'}}/>
            })}</div></div>
        })}</div>
      </section>}
    </>}
  </div>
}
