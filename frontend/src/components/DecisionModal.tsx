import {useEffect,useRef,useState} from 'react'
import {useWorkspace} from '../context/WorkspaceContext'
import type {DecisionStatus} from '../types/compliance'
import {formatDateTime} from '../utils/hash'
import {DecisionStamp} from './DecisionStamp'
import {RiskText} from './StatusText'

const OPTIONS:[DecisionStatus,string,string][]=[
  ['APPROVED','Qualified','Meets the technical requirements.'],
  ['CLARIFICATION','Seek clarification','The bidder must resolve missing or mismatched documents.'],
  ['REJECTED','Disqualified','Does not meet a mandatory requirement.'],
]

/** Note sheet for the officer's decision. A sealed evaluation opens read-only. */
export function DecisionModal(){
  const {decisionModalBidderId:id,closeDecisionModal:close,history:bidders,username,tenders,commitDecision}=useWorkspace()
  const bidder=bidders.find(b=>b.id===id)
  const [decision,choose]=useState<DecisionStatus>('PENDING')
  const [remarks,write]=useState('')
  const [override,acknowledge]=useState(false)
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  const [sealedNow,sealed]=useState(false)
  const box=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    choose('PENDING');write('');acknowledge(false);fail('');sealed(false)
    if(!id)return
    const before=document.activeElement as HTMLElement|null
    box.current?.focus()
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='Escape')close()
      if(e.key!=='Tab'||!box.current)return
      const items=[...box.current.querySelectorAll<HTMLElement>('button:enabled,input,textarea')]
      const first=items[0],last=items[items.length-1],at=document.activeElement
      if(e.shiftKey&&(at===first||at===box.current)){e.preventDefault();last?.focus()}
      else if(!e.shiftKey&&at===last){e.preventDefault();first?.focus()}
    }
    window.addEventListener('keydown',onKey)
    return ()=>{window.removeEventListener('keydown',onKey);before?.focus()}
  },[id])
  if(!bidder)return null
  const tender=tenders.find(t=>t.id===bidder.tender_id)
  const flagged=bidder.checks.filter(c=>['FAIL','MISSING','UNKNOWN'].includes(c.status))
  const risky=decision==='APPROVED'&&['HIGH','CRITICAL'].includes(bidder.risk_level)
  const done=bidder.decision_status!=='PENDING'
  async function seal(){
    if(decision==='PENDING')return fail('Choose a decision.')
    if(!remarks.trim())return fail('Enter your remarks.')
    if(risky&&!override)return fail('Confirm that you are qualifying a high-risk bid.')
    wait(true);sealed(true)
    try{await commitDecision(bidder.id,decision,remarks)}catch(e){sealed(false);fail((e as Error).message)}finally{wait(false)}
  }

  return <div role="dialog" aria-modal="true" aria-labelledby="decision-title" className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-ink/50 p-4">
    <div ref={box} tabIndex={-1} className="my-auto w-full max-w-xl border border-ink bg-sheet outline-none">
      <div className="flex items-baseline justify-between gap-4 border-b border-ink px-5 py-3">
        <h2 id="decision-title" className="text-lg"><span lang="hi">निर्णय</span> <span className="font-normal text-muted">/</span> Decision</h2>
        <span className="font-mono text-xs text-muted">{tender?.gem_bid_id} · v{bidder.revision}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3">
        <div><p className="font-medium">{bidder.company_name}</p><p className="font-mono text-xs text-muted">{bidder.gstin}</p></div>
        <div className="flex items-center gap-4"><span className="font-mono font-semibold">{bidder.compliance_score??'—'} / 100</span><RiskText level={bidder.risk_level}/></div>
      </div>
      {done?<div className="bg-noting px-5 py-6">
        <div className="grid min-h-28 place-items-center" role="status"><DecisionStamp status={bidder.decision_status} fresh={sealedNow}/></div>
        <dl className="mt-4 grid grid-cols-[6rem_1fr] gap-y-1 text-[13px] [&_dt]:text-muted">
          <dt>Officer</dt><dd>{bidder.decided_by}</dd>
          <dt>Sealed at</dt><dd className="font-mono">{bidder.decided_at&&formatDateTime(bidder.decided_at)}</dd>
          <dt>Remarks</dt><dd className="wrap-anywhere">{bidder.decision_remarks}</dd>
        </dl>
        <div className="mt-4 text-right"><button className="action" onClick={close}>Close</button></div>
      </div>:<form className="space-y-4 bg-noting px-5 py-4" onSubmit={e=>{e.preventDefault();seal()}}>
        {!!flagged.length&&<div className="border-l-3 border-stamp pl-3 text-[13px]">
          <p className="font-medium">{flagged.length} open finding{flagged.length>1?'s':''}</p>
          <ul>{flagged.map(c=><li key={c.id}>{c.label}: {c.raw.reason}</li>)}</ul></div>}
        <fieldset><legend className="text-[13px] font-medium">Decision</legend>
          {OPTIONS.map(([value,label,text])=><label key={value} className="flex items-baseline gap-2 py-1 text-sm">
            <input type="radio" name="decision" checked={decision===value} onChange={()=>{choose(value);fail('')}}/>
            <span><b className="font-semibold">{label}</b> <span className="text-[13px] text-muted">{text}</span></span></label>)}
        </fieldset>
        <p className="text-[13px]"><span className="font-medium">Officer</span> <span className="font-mono">{username}</span> <span className="text-muted">(recorded from your sign-in)</span></p>
        <label className="block text-[13px] font-medium">Remarks
          <textarea className="field mt-1 font-normal" rows={3} maxLength={300} value={remarks} onChange={e=>{write(e.target.value);fail('')}}
            placeholder="State your reasons. They are recorded in the audit ledger."/></label>
        {risky&&<label className="flex items-baseline gap-2 border border-stamp p-2 text-[13px] text-stamp">
          <input type="checkbox" checked={override} onChange={e=>{acknowledge(e.target.checked);fail('')}}/>
          I am qualifying this bid despite its {bidder.risk_level.toLowerCase()} risk and the findings above.</label>}
        {error&&<p role="alert" className="text-[13px] font-medium text-stamp">{error}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="outline-action" onClick={close}>Cancel</button>
          <button className="action" disabled={busy}>{busy?'Sealing…':'Seal'}</button></div>
      </form>}
    </div>
  </div>
}
