import type {DecisionStatus} from '../types/compliance'

const STAMPS:Partial<Record<DecisionStatus,[string,string]>>={
  APPROVED:['QUALIFIED','text-seal'],REJECTED:['DISQUALIFIED','text-stamp'],CLARIFICATION:['CLARIFICATION','text-ochre-ink'],
}
export function DecisionStamp({status,fresh=false,small=false}:{status:DecisionStatus,fresh?:boolean,small?:boolean}){
  const stamp=STAMPS[status]
  return stamp?<span className={`decision-stamp ${stamp[1]}${fresh?' fresh':''}${small?' small':''}`}>{stamp[0]}</span>:null
}
