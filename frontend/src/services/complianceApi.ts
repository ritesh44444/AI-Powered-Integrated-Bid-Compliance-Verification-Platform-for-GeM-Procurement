import type { Check, Evaluation, Rule } from '../contracts'
import type { AuditRecord, BidderSubmission, DecisionStatus, Tender, VerificationCheck } from '../types/compliance'

import { findBreak } from '../utils/chain'

let token = ''
export async function request<T>(path: string, body?: unknown, method=body===undefined?'GET':'POST'):Promise<T>{
  const headers = new Headers()
  if(token) headers.set('Authorization','Bearer '+token)
  if(body!==undefined && !(body instanceof FormData)) headers.set('Content-Type','application/json')
  const response = await fetch('/api'+path, {method, headers,
    body:body instanceof FormData?body:JSON.stringify(body)})
    .catch(()=>{throw Error('Cannot reach the server. Check your connection and try again.')})
  // A host that is still starting answers with an HTML page instead of JSON.
  const data=await response.json().catch(()=>{throw Error(`The server is starting or busy (${response.status}). Wait a minute and try again.`)})
  if(!response.ok){
    if(response.status===401 && token && !path.startsWith('/auth/')) window.location.reload()
    throw Error(typeof data.detail==='string'?data.detail:'Check the submitted fields and try again.')
  }
  return data
}

/** POSTs and hands over each JSON line as it arrives. */
export async function stream(path:string, body:unknown, signal:AbortSignal, onEvent:(event:Record<string,unknown>)=>void){
  const lost=()=>{throw Error('The connection was lost. Check it and try again.')}
  const response=await fetch('/api'+path,{method:'POST',signal,body:JSON.stringify(body),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token}}).catch(lost)
  if(response.status===401)window.location.reload()
  if(!response.ok||!response.body)throw Error(`The server could not answer (${response.status}). Try again.`)
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let rest=''
  for(;;){
    const {done,value}=await reader.read().catch(lost)
    rest+=decoder.decode(value,{stream:!done})
    const lines=rest.split('\n')
    rest=lines.pop()!
    for(const line of lines)if(line)onEvent(JSON.parse(line))
    if(done)return
  }
}

export async function authenticate(username:string,password:string,registrationCode?:string){
  const path=registrationCode===undefined?'/auth/login':'/auth/register'
  const session=await request<{access_token:string,username:string}>(path,{
    username,password,registration_code:registrationCode
  })
  token=session.access_token
  return session.username
}

/** Re-reads the existing workspace route as text so number formatting survives hashing. */
export async function locateBreak(){
  const response=await fetch('/api/workspace',{headers:{Authorization:'Bearer '+token}})
  return response.ok?findBreak(await response.text()):null
}

export function upload<T>(route:string, file:File){
  const form=new FormData()
  form.append('file',file)
  return request<T>(route+'/documents',form)
}

function checkView(c:Check, time:string):VerificationCheck{
  const r=c.registry, f=c.evidence[0]
  return {
    id:c.rule.id,check:c.rule.id,label:c.rule.label,weight:c.rule.weight,status:c.status,
    clause_ref:'Tender p.'+(c.rule.source_page??'—')+(c.rule.critical?' · Critical':''),
    reason:[c.reason,c.recommendation].filter(Boolean).join(' · '),
    connector:r?.source??'Tender requirement',simulated:!!r,
    extracted_value:[...new Set(c.evidence.map(x=>String(x.value)))].join(' / ')||'No evidence',
    verified_value:r? [r.status,...Object.values(r.verified_fields)].join(' · '):
      c.rule.id==='LOCAL_CONTENT'?'Minimum '+c.rule.expected_value+'%':c.rule.source_snippet,
    verified_source_note:[c.rule.source_snippet,r?.explanation,r?.request_id].filter(Boolean).join(' · '),
    document_name:f?'Document '+f.document_id.slice(0,8):'No document',
    page_number:f?.page??null,
    extracted_snippet:c.evidence.map(x=>x.document_id.slice(0,8)+' p.'+x.page+' · '+x.evidence_snippet+
      ' ('+x.extraction_method+', '+Math.round(x.confidence*100)+'% heuristic confidence)').join(' / ')||'No supporting evidence',
    checked_at:r?.checked_at??time, raw:c,
  }
}

type EventRow = {subject:string,sequence:number,actor:string,timestamp_utc:string,
  event_hash:string,previous_hash:string,action:string,payload:Record<string,unknown>}
const decisions:Record<string,DecisionStatus>={APPROVE:'APPROVED',REJECT:'REJECTED',CLARIFY:'CLARIFICATION'}

export async function loadWorkspace(){
  const {events}=await request<{events:EventRow[]}>('/workspace')
  const tenders=new Map<string,Tender>()
  const companies=new Map<string,{company_name:string,tender_id:string}>()
  const attempts=new Map<string,string>()
  const evaluations=new Map<string,BidderSubmission>()
  const uploaded=new Set<string>()
  const revisions=new Map<string,Set<string>>()
  const audit:AuditRecord[]=[]
  for(const row of events){
    const {action,subject:id,payload:p,timestamp_utc:time}=row
    if(action==='tender') tenders.set(id,{id,title:String(p.title),gem_bid_id:'T-'+String(row.sequence).padStart(6,'0'),
      closing_date:String(p.evaluation_date),rules:[],confirmed:false,warnings:[]})
    const tender=tenders.get(id)
    if(tender && (action==='confirmed'||action==='upload')){
      uploaded.add(id)
      tender.rules=p.rules as Rule[]
      tender.confirmed=action==='confirmed'
      if(action==='upload') tender.warnings=p.warnings as string[]
    }
    if(action==='bidder') companies.set(id,{company_name:String(p.company_name),tender_id:String(p.tender_id)})
    if(action==='attempt') attempts.set(id,String(p.bidder_id))
    const bid=attempts.get(id)??id
    const company=companies.get(bid)
    const tid=company?.tender_id??id
    if(action==='evaluation' && company){
      const e=p as unknown as Evaluation
      const checks=e.checks.map(c=>checkView(c,time))
      const field=(key:string)=>checks.find(c=>c.check===key)?.extracted_value??'—'
      const group=tid+'|'+company.company_name.trim().toLowerCase().replace(/\s+/g,' ')
      const versions=revisions.get(group)??new Set<string>()
      revisions.set(group,versions.add(bid))
      evaluations.set(id,{id,group,revision:versions.size,...company,bidder_id:bid,checks,coverage:e.coverage,provisional:e.provisional,
        compliance_score:e.score,risk_level:e.risk??'N/A',decision_status:'PENDING',
        gstin:field('GSTN'),pan:field('PAN_MCA21'),rules_version:e.rules_version,
        decision_remarks:'',decided_at:null,decided_by:null})
    }
    if(action==='decision') Object.assign(evaluations.get(id)!,{
      decision_status:decisions[String(p.outcome)],decision_remarks:p.reason,decided_by:row.actor,decided_at:time})
    const type=action==='decision'?'OFFICER_DECISION':action==='check'?'CHECK':
      action==='evaluation'?'VERIFICATION_RUN':action==='upload'?(tender?'TENDER_UPLOADED':'BID_UPLOADED'):
      action==='attempt'?'ATTEMPT':action==='confirmed'?'RULES':action==='aborted'?'ABORTED':'CREATED'
    audit.push({id:String(row.sequence),sequence:row.sequence,timestamp:time,actor:row.actor,role:'Officer',
      event_type:type,tender_id:tid,tender_label:tenders.get(tid)?.title??'',bidder_name:company?.company_name??null,
      bidder_id:attempts.has(id)?id:null,summary:[company?.company_name,action,(p.rule as Rule)?.label,p.status,p.outcome].filter(Boolean).join(' · '),
      details:String(p.reason??p.error??p.sha256??('Reference '+id)),previous_hash:row.previous_hash,record_hash:row.event_hash,raw:row})
  }
  for(const item of audit) if(item.bidder_id && !evaluations.has(item.bidder_id)) item.bidder_id=null
  const history=[...evaluations.values()].reverse()
  const latest=new Map<string,BidderSubmission>()
  for(const b of history) if(!latest.has(b.group))latest.set(b.group,b)
  return {tenders:[...tenders.values()].filter(t=>uploaded.has(t.id)).reverse(),bidders:[...latest.values()],history,audit}
}
