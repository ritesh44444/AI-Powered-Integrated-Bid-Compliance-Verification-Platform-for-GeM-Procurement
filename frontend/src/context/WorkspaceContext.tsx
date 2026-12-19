import {Login} from '../components/Login'
import React,{createContext,useContext,useState} from 'react'
import {loadWorkspace,locateBreak,login,request} from '../services/complianceApi'
import type {DecisionStatus,IntegrityCheckResult,NavView,ToastMessage} from '../types/compliance'

function useSession(){
  const [workspace,setWorkspace]=useState<Awaited<ReturnType<typeof loadWorkspace>>>()
  const [activeView,setActiveView]=useState<NavView>('dashboard')
  const [activeTenderId,setActiveTenderId]=useState('')
  const [selectedBidderId,setSelectedBidderId]=useState('')
  const [selectedCheckCode,setSelectedCheckCode]=useState('')
  const [freshEvaluationId,setFresh]=useState('')
  const [decisionModalBidderId,modal]=useState<string|null>(null)
  const [lastIntegrityResult,proof]=useState<IntegrityCheckResult|null>(null)
  const [toasts,notify]=useState<ToastMessage[]>([])
  const {tenders,bidders,audit}=workspace??{tenders:[],bidders:[],audit:[]}
  const activeTender=tenders.find(t=>t.id===activeTenderId)??tenders[0]
  const activeTenderBidders=bidders.filter(b=>b.tender_id===activeTender?.id)
  const selectedBidder=bidders.find(b=>b.id===selectedBidderId)??activeTenderBidders[0]??bidders[0]
  const dismissToast=(id:string)=>notify(list=>list.filter(x=>x.id!==id))
  function pushToast(message:Omit<ToastMessage,'id'>){
    const id=String(Date.now())+'-'+Math.random()
    notify(list=>[...list,{id,...message}])
    setTimeout(()=>dismissToast(id),4500)
  }
  async function refreshWorkspace(){
    const next=await loadWorkspace()
    setWorkspace(next);proof(null)
    return next
  }
  // fresh: the evaluation has just been run, so its log prints line by line.
  function openEvidence(id:string,key?:string,fresh=false){
    const tender=bidders.find(b=>b.id===id)?.tender_id
    if(tender)setActiveTenderId(tender)
    setSelectedBidderId(id);setSelectedCheckCode(key??'');setFresh(fresh?id:'')
    setActiveView('evidence')
  }
  async function commitDecision(id:string,status:DecisionStatus,reason:string){
    const outcome=({APPROVED:'APPROVE',REJECTED:'REJECT',CLARIFICATION:'CLARIFY'} as Record<string,string>)[status]
    await request('/evaluations/'+id+'/decision',{outcome,reason})
    await refreshWorkspace()
  }
  async function runIntegrityVerification(){
    proof(null)
    try{
      const result=await request<{valid:boolean,count:number}>('/audit/verify')
      // The server decides validity. The browser only works out which entry to mark.
      const brokenAtSequence=result.valid?null:await locateBreak().catch(()=>null)
      proof({valid:result.valid,checkedCount:result.count,verifiedAt:new Date().toISOString(),brokenAtSequence})
    }catch(e){pushToast({kind:'error',title:String(e)})}
  }
  return {workspace,refreshWorkspace,loading:false,tenders,bidders,audit,activeView,setActiveView,
    activeTenderId:activeTender?.id??'',setActiveTenderId,activeTender,activeTenderBidders,
    selectedBidder,setSelectedBidderId,selectedCheckCode,setSelectedCheckCode,
    openComparison:(id:string)=>{setActiveTenderId(id);setActiveView('comparison')},
    openEvidence,freshEvaluationId,openDecisionModal:(id:string)=>modal(id),decisionModalBidderId,closeDecisionModal:()=>modal(null),
    commitDecision,runIntegrityVerification,lastIntegrityResult,toasts,dismissToast,pushToast,
    pendingReviewCount:bidders.filter(b=>b.decision_status==='PENDING').length}
}
const Context=createContext<ReturnType<typeof useSession>|null>(null)
export const useWorkspace=()=>useContext(Context)!
export function WorkspaceProvider({children}:{children:React.ReactNode}){
  const session=useSession()
  if(!session.workspace) return <Login signIn={async password=>{
    await login(password)
    await session.refreshWorkspace()
  }}/>
  return <Context.Provider value={session}>{children}</Context.Provider>
}
