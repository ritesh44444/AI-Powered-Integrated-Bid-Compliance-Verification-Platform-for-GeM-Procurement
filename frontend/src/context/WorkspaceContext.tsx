import React,{createContext,useContext,useState} from 'react'
import {loadWorkspace,login,request} from '../services/complianceApi'
import type {DecisionStatus,IntegrityCheckResult,NavView,ToastMessage} from '../types/compliance'

function useSession(){
  const [workspace,setWorkspace]=useState<Awaited<ReturnType<typeof loadWorkspace>>>()
  const [activeView,setActiveView]=useState<NavView>('dashboard')
  const [activeTenderId,setActiveTenderId]=useState('')
  const [selectedBidderId,setSelectedBidderId]=useState('')
  const [selectedCheckCode,setSelectedCheckCode]=useState('')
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
  function openEvidence(id:string,key?:string){
    setSelectedBidderId(id);setSelectedCheckCode(key??'')
    setActiveView('evidence')
  }
  function openDecisionModal(id:string){
    const b=bidders.find(item=>item.id===id)
    if(b?.decision_status==='PENDING') modal(id)
    else pushToast({kind:'info',title:'Decision already recorded',detail:'Run a new verification for another review.'})
  }
  async function commitDecision(id:string,status:DecisionStatus,reason:string){
    const outcome=({APPROVED:'APPROVE',REJECTED:'REJECT',CLARIFICATION:'CLARIFY'} as Record<string,string>)[status]
    await request('/evaluations/'+id+'/decision',{outcome,reason})
    modal(null)
    await refreshWorkspace()
    pushToast({kind:'success',title:'Officer decision recorded'})
  }
  async function runIntegrityVerification(){
    proof(null)
    try{
      const result=await request<{valid:boolean,count:number}>('/audit/verify')
      proof({valid:result.valid,checkedCount:result.count,verifiedAt:new Date().toISOString(),brokenAtSequence:null})
    }catch(e){pushToast({kind:'error',title:String(e)})}
  }
  return {workspace,refreshWorkspace,loading:false,tenders,bidders,audit,activeView,setActiveView,
    activeTenderId:activeTender?.id??'',setActiveTenderId,activeTender,activeTenderBidders,
    selectedBidder,setSelectedBidderId,selectedCheckCode,setSelectedCheckCode,
    openComparison:(id:string)=>{setActiveTenderId(id);setActiveView('comparison')},
    openEvidence,openDecisionModal,decisionModalBidderId,closeDecisionModal:()=>modal(null),
    commitDecision,runIntegrityVerification,lastIntegrityResult,toasts,dismissToast,pushToast,
    pendingReviewCount:bidders.filter(b=>b.decision_status==='PENDING').length}
}
const Context=createContext<ReturnType<typeof useSession>|null>(null)
export const useWorkspace=()=>useContext(Context)!
export function WorkspaceProvider({children}:{children:React.ReactNode}){
  const session=useSession()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  if(!session.workspace)return <main className="min-h-screen grid place-items-center bg-slate-100">
    <form className="bg-white rounded-xl border border-slate-200 shadow-sm p-8 space-y-5 w-full max-w-sm"
      onSubmit={async event=>{
        event.preventDefault(); setBusy(true)
        const password=String(new FormData(event.currentTarget).get('password'))
        try{await login(password);await session.refreshWorkspace()}
        catch(e){setError((e as Error).message)}finally{setBusy(false)}
      }}>
      <h1 className="font-display font-bold text-2xl text-blue-900">BidVerify AI</h1>
      <p className="text-sm">Procurement officer sign-in</p>
      <label className="block text-sm">Officer password<input className="border border-slate-300 w-full rounded p-2 mt-1" autoFocus type="password" required name="password"/></label>
      {error&&<p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} className="rounded bg-blue-900 text-white p-2 w-full">{busy?'Signing in…':'Sign in'}</button>
      <p className="text-xs text-slate-500">CH-09 · Fictional documents only. All government checks are simulated.</p>
    </form></main>
  return <Context.Provider value={session}>{children}</Context.Provider>
}
