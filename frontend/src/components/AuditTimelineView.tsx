import {useEffect,useMemo,useState} from 'react'
import {useWorkspace} from '../context/WorkspaceContext'
import type {AuditEventType} from '../types/compliance'
import {formatDateTime} from '../utils/hash'
import {PageHeader} from './Brand'

const EVENT_LABELS:Record<AuditEventType,string>={
  TENDER_UPLOADED:'Tender uploaded',BID_UPLOADED:'Bid uploaded',VERIFICATION_RUN:'Verification run',MISMATCH_FLAGGED:'Mismatch flagged',
  OFFICER_DECISION:'Officer decision',CHECK:'Requirement check',ATTEMPT:'Verification attempt',RULES:'Rules confirmed',CREATED:'Created',ABORTED:'Aborted',
}

export function AuditTimelineView(){
  const {audit,tenders,runIntegrityVerification,lastIntegrityResult:result,openEvidence,pushToast}=useWorkspace()
  const [query,setQuery]=useState('')
  const [event,setEvent]=useState('ALL')
  const [tender,setTender]=useState('ALL')
  const [busy,wait]=useState(false)
  const broken=result?.brokenAtSequence??null
  const rows=useMemo(()=>{
    const q=query.trim().toLowerCase()
    return audit.filter(r=>(event==='ALL'||r.event_type===event)&&(tender==='ALL'||r.tender_id===tender)&&
      (!q||[r.summary,r.actor,r.record_hash,r.bidder_name].some(x=>x?.toLowerCase().includes(q)))).sort((a,b)=>b.sequence-a.sequence)
  },[audit,query,event,tender])
  useEffect(()=>{
    if(broken==null)return
    setQuery('');setEvent('ALL');setTender('ALL')
    const timer=setTimeout(()=>document.querySelector('[data-broken=true]')?.scrollIntoView({block:'center'}),50)
    return ()=>clearTimeout(timer)
  },[broken])
  async function copy(hash:string){
    try{await navigator.clipboard.writeText(hash);pushToast({kind:'info',title:'Full hash copied'})}
    catch{pushToast({kind:'warning',title:'The browser blocked clipboard access'})}
  }
  function save(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(audit.map(r=>r.raw),null,2)],{type:'application/json'}))
    const a=document.createElement('a')
    a.href=url;a.download=`bidverify-audit-chain-${new Date().toISOString().slice(0,10)}.json`;a.click()
    URL.revokeObjectURL(url)
  }
  return <div className="space-y-4">
    <PageHeader hi="लेखा परीक्षा" en="Audit Ledger" note="Newest entry first. Each entry carries the hash of the one below it.">
      <button className="outline-action" onClick={save}>Export JSON</button>
      <button className="action" disabled={busy} onClick={async()=>{wait(true);await runIntegrityVerification();wait(false)}}>{busy?'Verifying…':'Verify chain'}</button>
    </PageHeader>
    {result&&<p role="status" className={'border px-3 py-2 text-[13px] font-medium '+(result.valid?'border-seal text-seal':'border-stamp text-stamp')}>
      {result.valid?`Chain intact. ${result.checkedCount} entries verified.`:
        broken!=null?`Chain broken at entry ${broken}. Entries after it can no longer be relied on.`:
        'The server reports a broken chain, but the affected entry could not be located.'}
      <span className="ml-3 font-mono text-xs font-normal">{formatDateTime(result.verifiedAt)}</span></p>}
    <div className="flex flex-wrap gap-3">
      <input type="search" className="field max-w-xs" aria-label="Search ledger" placeholder="Search summary, bidder or hash" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select className="field w-auto" aria-label="Filter by event" value={event} onChange={e=>setEvent(e.target.value)}>
        <option value="ALL">All events</option>{Object.entries(EVENT_LABELS).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
      <select className="field w-auto" aria-label="Filter by tender" value={tender} onChange={e=>setTender(e.target.value)}>
        <option value="ALL">All tenders</option>{tenders.map(t=><option key={t.id} value={t.id}>{t.gem_bid_id}</option>)}</select>
    </div>
    <ol className="sheet">{!rows.length&&<li className="p-5 text-sm">No entries match.</li>}
      {rows.map((r,i)=><li key={r.id} className="chain-row" data-broken={r.sequence===broken} data-gap={i<rows.length-1&&rows[i+1].sequence!==r.sequence-1}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5">
          <div className="min-w-0 flex-1 text-[13px]">
            <span className="font-mono text-xs">#{String(r.sequence).padStart(3,'0')}</span> <b className="font-semibold">{EVENT_LABELS[r.event_type]}</b>
            {r.sequence===broken&&<span className="risk-stamp ml-3">Tampered</span>}
            <span className="block wrap-anywhere">{r.summary}</span>
            <span className="block text-xs text-muted wrap-anywhere">{r.details}</span>
          </div>
          <div className="font-mono text-[11px] leading-5 sm:text-right">
            <div>{formatDateTime(r.timestamp)} · {r.actor}</div>
            <div>hash <button className="link" title={r.record_hash} aria-label="Copy full hash" onClick={()=>copy(r.record_hash)}>{r.record_hash.slice(0,8)}</button> · prev <span title={r.previous_hash}>{r.previous_hash.slice(0,8)}</span></div>
            {r.bidder_id&&<button className="link" onClick={()=>openEvidence(r.bidder_id!)}>Open file</button>}
          </div>
        </div>
      </li>)}
    </ol>
  </div>
}
