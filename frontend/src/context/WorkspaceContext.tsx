import {Login} from '../components/Login'
import React,{createContext,useContext,useEffect,useState} from 'react'
import {authenticate,loadWorkspace,locateBreak,request} from '../services/complianceApi'
import type {DecisionStatus,IntegrityCheckResult,NavView,ToastMessage} from '../types/compliance'

type WorkspaceNavigation={
  activeView:NavView
  activeTenderId:string
  selectedBidderId:string
  selectedCheckCode:string
}

const overview:WorkspaceNavigation={
  activeView:'dashboard',activeTenderId:'',selectedBidderId:'',selectedCheckCode:'',
}

function readNavigation():WorkspaceNavigation{
  return window.history.state?.workspaceNavigation??overview
}

function useSession(){
  const [username,setUsername]=useState('')
  const [workspace,setWorkspace]=useState<Awaited<ReturnType<typeof loadWorkspace>>>()
  const [navigation,setNavigation]=useState(readNavigation)
  const {activeView,activeTenderId,selectedBidderId,selectedCheckCode}=navigation
  const [decisionModalBidderId,modal]=useState<string|null>(null)
  const [lastIntegrityResult,proof]=useState<IntegrityCheckResult|null>(null)
  const [toasts,notify]=useState<ToastMessage[]>([])
  const {tenders,bidders,audit,history}:Awaited<ReturnType<typeof loadWorkspace>>=workspace??{tenders:[],bidders:[],audit:[],history:[]}
  const evidenceBidder=activeView==='evidence'?history.find(b=>b.id===selectedBidderId):undefined
  const tenderId=evidenceBidder?.tender_id??activeTenderId
  const activeTender=tenders.find(t=>t.id===tenderId)??tenders[0]
  const activeTenderBidders=bidders.filter(b=>b.tender_id===activeTender?.id)
  const selectedBidder=history.find(b=>b.id===selectedBidderId&&b.tender_id===activeTender?.id)??activeTenderBidders[0]

  useEffect(()=>{
    function restoreNavigation(){
      setNavigation(readNavigation())
      modal(null)
    }
    window.addEventListener('popstate',restoreNavigation)
    return ()=>window.removeEventListener('popstate',restoreNavigation)
  },[])

  function updateNavigation(changes:Partial<WorkspaceNavigation>,addEntry=false){
    // Read history directly so consecutive selection updates use the same entry.
    const current=readNavigation()
    const next={...current,...changes}
    if(Object.keys(changes).every(key=>current[key as keyof WorkspaceNavigation]===next[key as keyof WorkspaceNavigation]))return
    const state={...window.history.state,workspaceNavigation:next}
    if(addEntry)window.history.pushState(state,'')
    else window.history.replaceState(state,'')
    setNavigation(next)
  }

  function setActiveView(view:NavView,id=activeTender?.id??''){
    updateNavigation({activeView:view,activeTenderId:id},view!==activeView)
  }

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
    const tender=history.find(b=>b.id===id)?.tender_id
    updateNavigation({
      activeView:'evidence',activeTenderId:tender??activeTender?.id??'',
      selectedBidderId:id,selectedCheckCode:key??'',
    },true)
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
  return {workspace,username,setUsername,history,refreshWorkspace,loading:false,tenders,bidders,audit,activeView,setActiveView,
    activeTenderId:activeTender?.id??'',setActiveTenderId:(id:string)=>updateNavigation({activeTenderId:id}),activeTender,activeTenderBidders,
    openCreatedTender:(id:string)=>updateNavigation({activeView:'upload',activeTenderId:id}),
    selectedBidder,setSelectedBidderId:(id:string)=>updateNavigation({selectedBidderId:id}),
    selectedCheckCode,setSelectedCheckCode:(code:string)=>updateNavigation({selectedCheckCode:code}),
    openEvidence,openDecisionModal:(id:string)=>modal(id),decisionModalBidderId,closeDecisionModal:()=>modal(null),
    commitDecision,runIntegrityVerification,lastIntegrityResult,toasts,dismissToast,pushToast,
    pendingReviewCount:bidders.filter(b=>b.decision_status==='PENDING').length}
}
const Context=createContext<ReturnType<typeof useSession>|null>(null)
export const useWorkspace=()=>useContext(Context)!
export function WorkspaceProvider({children}:{children:React.ReactNode}){
  const session=useSession()
  if(!session.workspace) return <Login signIn={async (username,password,registrationCode)=>{
    session.setUsername(await authenticate(username,password,registrationCode))
    await session.refreshWorkspace()
  }}/>
  return <Context.Provider value={session}>{children}</Context.Provider>
}
