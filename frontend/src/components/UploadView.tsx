import {useState} from 'react'
import {CloudUpload, FileCheck2, Check, LoaderCircle} from 'lucide-react'
import {useWorkspace} from '../context/WorkspaceContext'
import {PageHeader} from './Brand'
import {request,upload} from '../services/complianceApi'
import type {Rule,Fact,Evaluation} from '../contracts'

const panel='intake-panel space-y-4'
const input='field mt-1'
const button='action'
type Packet={document_id:string,facts:Fact[],warnings:string[],name:string}

function DocumentPicker({multiple=false}:{multiple?:boolean}){
  const [names,setNames]=useState<string[]>([])
  const [over,hover]=useState(false)
  return <label className={'picker'+(over?' over':'')}>
    {names.length?<FileCheck2 size={26}/>:<CloudUpload size={28}/>}
    <strong>{multiple?'Bidder PDFs':'Tender PDF'}</strong>
    <span>{names.length?names.join(' · '):'Drop '+(multiple?'files':'a file')+' here or click to browse'}</span>
    <input type="file" aria-label={multiple?'Bidder PDFs':'Tender PDF'} name="pdf" accept=".pdf" multiple={multiple} required
      onDragEnter={()=>hover(true)} onDragLeave={()=>hover(false)} onDrop={()=>hover(false)}
      onChange={e=>setNames(Array.from(e.target.files??[],f=>f.name))}/>
  </label>
}

export function UploadView({startNewTender=false}:{startNewTender?:boolean}){
  const {activeTender,tenders,setActiveTenderId,refreshWorkspace,openEvidence,openCreatedTender,activeTenderBidders}=useWorkspace()
  const [creating,create]=useState(startNewTender||!activeTender)
  const [rules,edit]=useState<Rule[]>(activeTender?.rules??[])
  const [review,setReview]=useState(!activeTender?.confirmed)
  const [company,setCompany]=useState('')
  const [replaces,replace]=useState('')
  const [bid,setBid]=useState('')
  const [packets,add]=useState<Packet[]>([])
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  const [day,date]=useState(new Date().toLocaleDateString('sv-SE'))
  async function run(action:()=>Promise<void>){
    wait(true);fail('')
    try{await action()}catch(e){fail((e as Error).message)}finally{wait(false)}
  }
  function reset(){replace('');setCompany('');setBid('');add([]);fail('')}
  function update(i:number,patch:Partial<Rule>){
    edit(rules.map((r,index)=>i===index?{...r,...patch}:r))
  }
  const step=creating?0:review?1:packets.length?3:2
  return <fieldset disabled={busy} className="intake min-w-0 text-sm">
    <PageHeader hi="निविदा" en="Tender" note="Fictional PDFs only · Up to 5 MiB and 20 scanned pages per file · All registry checks are simulated."/>
    <ol className="progress-steps">{['Tender','Requirements','Bidder','Verification'].map((label,i)=>
      <li key={label} data-state={step===i?'here':step>i?'done':'next'} aria-current={step===i?'step':undefined}>
        <i>{step>i?<Check size={15}/>:i+1}</i>{label}
      </li>)}</ol>
    {(tenders.length>0)&&<div className="flex flex-wrap gap-3 items-end mb-5">
      <label className="grow">Tender<select className={input} value={creating?'':activeTender?.id} onChange={e=>{
        const t=tenders.find(x=>x.id===e.target.value)
        reset();create(!t)
        if(t){setActiveTenderId(t.id);edit(t.rules);setReview(!t.confirmed)}
      }}><option value="">New tender</option>{tenders.map(t=><option key={t.id} value={t.id}>{t.title} · {t.gem_bid_id}</option>)}</select></label>
      {!creating&&<button className={button} onClick={()=>{reset();create(true)}}>New tender</button>}
    </div>}
    {creating?<form className={panel} onSubmit={e=>{
      e.preventDefault();const form=new FormData(e.currentTarget)
      run(async()=>{
        const {id}=await request<{id:string}>('/tenders',{title:form.get('title'),evaluation_date:day})
        const doc=await upload<{rules:Rule[]}>('/tenders/'+id,form.get('pdf') as File)
        await refreshWorkspace();openCreatedTender(id);edit(doc.rules);create(false);setReview(true)
      })
    }}>
      <label className="block">Tender title<input required className={input} name="title" placeholder="Enter tender title"/></label>
      <label className="block">Evaluation date<input className={input} type="date" required value={day} onChange={e=>date(e.target.value)}/></label>
      <DocumentPicker/>
      <button className={button}>Extract tender rules</button>
    </form>:review?<section className={panel}>
      <h2 className="font-semibold text-base">Confirm tender requirements</h2>
      {activeTender?.warnings.map((w,i)=><p key={i} className="text-ochre-ink">{w}</p>)}
      {!rules.length&&<p>No supported rules. Start a new tender with a readable PDF.</p>}
      {rules.map((rule,i)=><div key={rule.id} className="flex flex-wrap gap-4 items-center border-t border-rule pt-3">
        <label><input type="checkbox" checked={rule.applicable} onChange={()=>update(i,{applicable:!rule.applicable})}/> Apply</label>
        <div className="flex-1 min-w-48"><b>{rule.label}</b><p className="text-xs text-muted">{rule.source_page ? 'p.'+rule.source_page+' · '+rule.source_snippet : 'No matching clause'}</p></div>
        {rule.id==='LOCAL_CONTENT'&&<label>Minimum % <input className="border border-rule w-20 rounded p-1" type="number" placeholder="Set %" value={typeof rule.expected_value==='number'?rule.expected_value:''} onChange={e=>update(i,{expected_value:e.target.value?e.target.valueAsNumber:"UNSET"})}/></label>}
        <label>Weight <input className="border border-rule w-16 rounded p-1" type="number" value={rule.weight} onChange={e=>update(i,{weight:e.target.valueAsNumber})}/></label>
        <label><input type="checkbox" checked={rule.critical} onChange={()=>update(i,{critical:!rule.critical})}/> Critical</label>
      </div>)}
      <button className={button} disabled={!rules.some(r=>r.applicable)||rules.some(r=>r.applicable&&r.id==="LOCAL_CONTENT"&&typeof r.expected_value!=="number")} onClick={()=>run(async()=>{
        await request('/tenders/'+activeTender.id+'/rules',{rules},'PUT')
        await refreshWorkspace();setReview(false)
      })}>Confirm rules</button>
    </section>:<>
      <div className="flex gap-4 mb-4">{rules.length} rules confirmed
        <button className="link" onClick={()=>setReview(true)}>Review rules</button></div>
      <form className={panel} onSubmit={e=>{
        e.preventDefault();const form=e.currentTarget;const files=new FormData(form).getAll('pdf') as File[]
        run(async()=>{
          const id=bid||(await request<{id:string}>('/tenders/'+activeTender.id+'/bidders',{company_name:company,replaces:replaces||null})).id
          setBid(id)
          for(const file of files){
            const result=await upload<Packet>('/bidders/'+id,file)
            add(items=>items.some(p=>p.document_id===result.document_id)?items:[...items,{...result,name:file.name}])
          }
          form.reset()
        })
      }}>
        {!!activeTenderBidders.length&&<label className="block">Submission
          <select className={input} disabled={!!bid} value={replaces} onChange={e=>{
            const target=activeTenderBidders.find(b=>b.bidder_id===e.target.value)
            replace(e.target.value);setCompany(target?.company_name??'');fail('')
          }}>
            <option value="">New bid</option>
            <optgroup label="Revised bid">{activeTenderBidders.map(b=>
              <option key={b.id} value={b.bidder_id}>Revise {b.company_name} · v{b.revision}</option>)}</optgroup>
          </select>
        </label>}
        {replaces?<p className="text-muted">Upload the complete revised set. Once verified, it replaces the current bid and requires a new decision.</p>:
        <label className="block">Company name<input className={input} required placeholder="Registered company name" readOnly={!!bid} value={company} onChange={e=>setCompany(e.target.value)}/></label>}
        <DocumentPicker key={packets.length} multiple/>
        <button className={button}>Extract evidence</button>
        {bid&&<button className="ml-4 underline" type="button" onClick={reset}>Start over</button>}
      </form>
      {packets.map(p=><details className={panel} key={p.document_id}><summary>{p.name} · {p.facts.length} fields · {p.warnings.length} warnings</summary>
        {p.warnings.map((w,i)=><p key={i}>{w}</p>)}
        {!p.facts.length&&<p>No recognized evidence. Review manually.</p>}
        {p.facts.map((f,i)=><p key={i}>p.{f.page} · <mark>{f.evidence_snippet}</mark> · {f.extraction_method} · {Math.round(f.confidence*100)}% heuristic confidence</p>)}
      </details>)}
      {!!packets.length&&<button className={button} onClick={()=>run(async()=>{
        const result=await request<Evaluation>('/bidders/'+bid+'/verify',{})
        await refreshWorkspace();openEvidence(result.id)
      })}>Run verification</button>}

    </>}
    {busy&&<p role="status" className="processing"><LoaderCircle className="animate-spin" size={18}/>Processing documents… Scanned pages take longer, so keep this page open.</p>}
    {error&&<p role="alert" className="mt-4 rounded-lg border border-stamp text-stamp p-3">{error}</p>}
  </fieldset>
}
