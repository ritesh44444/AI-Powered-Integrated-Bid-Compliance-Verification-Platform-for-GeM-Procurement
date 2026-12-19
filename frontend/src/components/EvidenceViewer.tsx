import {Fragment,useEffect,useState} from 'react'
import type {Fact} from '../contracts'
import {useWorkspace} from '../context/WorkspaceContext'
import {request} from '../services/complianceApi'
import {matchesBidder,useBidderKeys} from '../utils/useBidderKeys'
import {PageHeader} from './Brand'
import {DecisionStamp} from './DecisionStamp'
import {MiiRuler} from './MiiRuler'
import {CheckStatusText,DecisionText,RiskText} from './StatusText'
import {TeleprinterLog} from './TeleprinterLog'
import {WeightedScoreBar} from './WeightedScoreBar'

const factKey=(f:Fact)=>[f.document_id,f.page,f.field_name,f.value].join('|')

function Snippet({fact,lit,onSelect}:{fact:Fact,lit:boolean,onSelect:()=>void}){
  const text=fact.evidence_snippet,value=String(fact.value),at=text.indexOf(value)
  return <button className="snippet" data-lit={lit} aria-pressed={lit} onClick={onSelect}>
    <span className="flex justify-between gap-3 font-mono text-[11px] text-muted">
      <span>{fact.field_name}</span><span>p.{fact.page} · {fact.extraction_method} · {Math.round(fact.confidence*100)}%</span></span>
    <span className="mt-0.5 block text-[13px] leading-relaxed wrap-anywhere">
      {at<0?text:<>{text.slice(0,at)}<mark>{value}</mark>{text.slice(at+value.length)}</>}</span>
  </button>
}

export function EvidenceViewer(){
  const {tenders,bidders,activeTenderBidders,selectedBidder:bidder,setSelectedBidderId,selectedCheckCode,setSelectedCheckCode,
    freshEvaluationId,openDecisionModal,refreshWorkspace,openEvidence,pushToast,setActiveView}=useWorkspace()
  const [query,setQuery]=useState('')
  const [raw,showRaw]=useState(false)
  const [busy,wait]=useState(false)
  const pick=(id:string)=>{setSelectedBidderId(id);setSelectedCheckCode('')}
  const family=bidder?bidders.filter(b=>b.tender_id===bidder.tender_id):activeTenderBidders
  const files=family.filter(b=>matchesBidder(b,query))
  useBidderKeys(files.map(b=>b.id),bidder?.id,pick)
  const active=bidder?.checks.find(c=>c.check===selectedCheckCode)??bidder?.checks.find(c=>c.status==='FAIL')??bidder?.checks[0]
  useEffect(()=>{
    // Scroll only inside the snippet panel, never the page.
    const hit=document.querySelector('.snippet[data-lit=true]'),panel=hit?.closest('section')
    if(hit&&panel)panel.scrollTop+=hit.getBoundingClientRect().top-panel.getBoundingClientRect().top-72
  },[active?.id,bidder?.id])

  if(!bidder||!active)return <div className="space-y-4">
    <PageHeader hi="बोलीदाता फ़ाइल" en="Bidder File"/>
    <div className="sheet p-5 text-sm">No bidder has been verified yet. <button className="link" onClick={()=>setActiveView('upload')}>Add bidder documents</button></div>
  </div>

  const tender=tenders.find(t=>t.id===bidder.tender_id)
  const facts=[...new Map(bidder.checks.flatMap(c=>c.raw.evidence).map(f=>[factKey(f),f] as const)).values()]
  const documents=[...new Set(facts.map(f=>f.document_id))]
  const lit=new Set(active.raw.evidence.map(factKey))
  const notes=bidder.checks.filter(c=>c.raw.recommendation)
  const fresh=freshEvaluationId===bidder.id
  function selectFact(f:Fact){
    const check=bidder.checks.find(c=>c.check===f.field_name)??bidder.checks.find(c=>c.raw.evidence.some(x=>factKey(x)===factKey(f)))
    if(check)setSelectedCheckCode(check.check)
  }
  async function rerun(){
    wait(true)
    try{
      const result=await request<{id:string}>('/bidders/'+bidder.bidder_id+'/verify',{})
      await refreshWorkspace();openEvidence(result.id,'',true)
    }catch(e){pushToast({kind:'error',title:(e as Error).message})}finally{wait(false)}
  }

  return <div className="space-y-4">
    <PageHeader hi="बोलीदाता फ़ाइल" en="Bidder File" note={<>{tender?.title} <span className="font-mono">{tender?.gem_bid_id}</span></>}>
      <input data-search type="search" className="field w-56" aria-label="Search bidders" placeholder="Search name or GSTIN   ( / )" value={query}
        onChange={e=>{
          const text=e.target.value,hit=family.filter(b=>matchesBidder(b,text))
          setQuery(text)
          if(text.trim()&&hit.length&&!hit.some(b=>b.id===bidder.id))pick(hit[0].id)
        }}/>
      <select className="field w-auto max-w-64" aria-label="Bidder evaluation" value={bidder.id} onChange={e=>pick(e.target.value)}>
        {(files.some(b=>b.id===bidder.id)?files:[bidder,...files]).map(b=><option key={b.id} value={b.id}>{b.company_name} · {b.compliance_score??'—'} · {b.id.slice(0,6)}</option>)}
      </select>
    </PageHeader>
    {!!query.trim()&&!files.length&&<p role="status" className="text-[13px] text-stamp">No bidder matches this search.</p>}

    <section className="sheet space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl wrap-anywhere">{bidder.company_name}</h2>
          <p className="text-xs text-muted [&_b]:font-mono [&_b]:font-normal [&_b]:text-ink">GSTIN <b>{bidder.gstin}</b> · PAN <b>{bidder.pan}</b> · Coverage <b>{bidder.coverage??'—'}%</b> · Rules <b>v{bidder.rules_version}</b></p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <RiskText level={bidder.risk_level}/>
          {bidder.decision_status==='PENDING'?<DecisionText status="PENDING"/>:<DecisionStamp status={bidder.decision_status} small/>}
          <button className="outline-action" disabled={busy} onClick={rerun}>{busy?'Verifying…':'Run verification again'}</button>
          <button className="action" onClick={()=>openDecisionModal(bidder.id)}>{bidder.decision_status==='PENDING'?'Record decision':'View seal'}</button>
        </div>
      </div>
      <WeightedScoreBar checks={bidder.checks} score={bidder.compliance_score} provisional={bidder.provisional} active={active.check} onSelect={setSelectedCheckCode}/>
    </section>

    <details key={bidder.id+fresh} className="sheet" open={fresh}>
      <summary className="px-3 py-2 text-[13px] font-medium">Verification log <span className="font-mono text-xs text-muted">{bidder.checks.length} checks</span></summary>
      <div className="border-t border-rule"><TeleprinterLog checks={bidder.checks} live={fresh}/></div>
    </details>

    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="sheet max-h-80 overflow-y-auto lg:sticky lg:top-3 lg:max-h-[calc(100svh-70px)]">
        <div className="sheet-title sticky top-0 bg-sheet"><h2>Source snippets</h2><span className="text-xs text-muted">As read from the PDFs</span></div>
        {!lit.size&&<p className="border-b border-rule bg-noting px-3 py-2 text-[13px]">No document text supports {active.label}.</p>}
        {documents.map(id=><div key={id}>
          <p className="border-b border-rule bg-paper px-3 py-1 font-mono text-[11px] text-muted">Document {id.slice(0,8)}</p>
          {facts.filter(f=>f.document_id===id).map(f=><Snippet key={factKey(f)} fact={f} lit={lit.has(factKey(f))} onSelect={()=>selectFact(f)}/>)}
        </div>)}
        {!facts.length&&<p className="p-3 text-[13px] text-muted">No evidence was extracted from this bidder's documents.</p>}
      </section>

      <div className="min-w-0 space-y-4">
        <section className="sheet">
          <div className="sheet-title"><h2>Checks</h2><button className="link text-xs" aria-pressed={raw} onClick={()=>showRaw(!raw)}>{raw?'Hide data':'Show data'}</button></div>
          <div className="overflow-x-auto"><table className="register">
            <thead><tr><th>Requirement</th><th className="text-right">Weight</th><th>Result</th><th>Finding</th></tr></thead>
            <tbody>{bidder.checks.map(c=>{
              const open=c.id===active.id,registry=c.raw.registry,rule=c.raw.rule
              return <Fragment key={c.id}><tr className="cursor-pointer" onClick={()=>setSelectedCheckCode(c.check)}>
                <td><button className={'text-left '+(open?'font-bold':'font-medium')} aria-expanded={open}>{c.label}</button>{rule.critical&&<span className="ml-1.5 text-[11px] text-muted">critical</span>}</td>
                <td className="text-right font-mono">{c.weight}</td><td><CheckStatusText status={c.status} compact/></td><td>{c.raw.reason}</td>
              </tr>
              {open&&<tr className="bg-noting/60"><td colSpan={4}>
                <dl className="grid gap-x-4 gap-y-1.5 py-1 text-[13px] sm:grid-cols-[8rem_minmax(0,1fr)] [&_dt]:text-muted [&_dd]:wrap-anywhere">
                  <dt>Document says</dt><dd className="font-mono">{c.extracted_value}</dd>
                  {registry?<><dt>Registry says</dt><dd><span className="font-mono">{[registry.status,...Object.values(registry.verified_fields)].join(' · ')}</span>
                    <span className="block text-xs text-muted">{registry.explanation}</span></dd>
                    <dt>Request</dt><dd className="font-mono text-xs">{registry.request_id}<br/>{registry.checked_at}</dd></>:
                    <><dt>Tender requires</dt><dd>{c.check==='LOCAL_CONTENT'?`At least ${rule.expected_value}%`:c.check==='OEM'?`Valid on ${tender?.closing_date}`:c.check==='DEBARMENT'?'No debarment record for this bidder':'Active registration in the same name'}</dd></>}
                  <dt>Tender clause</dt><dd>{rule.source_page?<>p.{rule.source_page} · {rule.source_snippet}</>:'No matching clause'}</dd>
                </dl>
                {c.check==='LOCAL_CONTENT'&&<MiiRuler minimum={typeof rule.expected_value==='number'?rule.expected_value:null}
                  declared={[...new Set(c.raw.evidence.filter(f=>f.field_name==='LOCAL_CONTENT').map(f=>f.value).filter((v):v is number=>typeof v==='number'))]}/>}
                {raw&&<pre className="mt-2 max-h-72 overflow-auto border border-rule bg-sheet p-2 font-mono text-[11px]">{JSON.stringify(c.raw,null,2)}</pre>}
              </td></tr>}</Fragment>
            })}</tbody>
          </table></div>
        </section>
        <aside className="border border-rule bg-noting px-4 py-3">
          <h2 className="text-[15px]">Advisory note — not a decision</h2>
          {notes.length?<ul className="mt-1.5 space-y-1 text-[13px] text-muted italic">{notes.map(c=><li key={c.id}>{c.label}: {c.raw.recommendation}.</li>)}</ul>:
            <p className="mt-1 text-[13px] text-muted italic">No follow-up suggested by the automated checks.</p>}
        </aside>
      </div>
    </div>
  </div>
}
