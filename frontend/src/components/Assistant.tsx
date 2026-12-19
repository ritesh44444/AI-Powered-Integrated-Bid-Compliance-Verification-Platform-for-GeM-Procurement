import {useEffect,useRef,useState} from 'react'
import {MessageCircle,SendHorizontal,X} from 'lucide-react'
import {useWorkspace} from '../context/WorkspaceContext'
import {request,stream} from '../services/complianceApi'

type Source={kind:'tender'|'bidder'|'document'|'ledger',id:string,label:string,pages:number[]}
type Entry={role:'user'|'assistant',text:string,sources?:Source[]}

/** Plain text with **bold** and "- " bullets. React escapes everything else. */
function Answer({text}:{text:string}){
  const bold=(line:string)=>line.split(/\*\*(.+?)\*\*/g).map((part,i)=>i%2?<b key={i} className="font-semibold">{part}</b>:part.replace('**',''))
  return <div className="space-y-1.5 wrap-anywhere">{text.split('\n').filter(line=>line.trim()).map((line,i)=>{
    const bullet=line.match(/^(\s*)[-*•]\s+(.*)/)
    return bullet?<p key={i} className="flex gap-2" style={{paddingLeft:bullet[1].length>1?14:0}}><span aria-hidden="true">–</span><span>{bold(bullet[2])}</span></p>
      :<p key={i}>{bold(line.replace(/^#+\s*/,''))}</p>})}</div>
}

/** Officer's question desk. It reads the case records and never changes them. */
export function Assistant(){
  const {activeTender,selectedBidder,selectedCheckCode,activeView,tenders,history:bidHistory,
    openEvidence,setActiveView}=useWorkspace()
  const [open,setOpen]=useState(false)
  const [entries,setEntries]=useState<Entry[]>([])
  const [question,write]=useState('')
  const [busy,wait]=useState(false)
  const [live,setLive]=useState('')
  const [doing,setDoing]=useState('')
  const [error,fail]=useState('')
  const [ready,setReady]=useState<boolean|null>(null)
  const box=useRef<HTMLTextAreaElement>(null)
  const log=useRef<HTMLDivElement>(null)
  const running=useRef<AbortController>(null)
  // The chat follows the screen: one bidder, one tender, or every case.
  const bidder=activeView==='evidence'?selectedBidder:undefined
  const tender=activeView==='upload'||activeView==='comparison'?activeTender:undefined
  const scope=bidder?.company_name??tender?.title??'All cases'

  useEffect(()=>{
    if(!open)return
    box.current?.focus()
    request<{ready:boolean}>('/assistant').then(s=>setReady(s.ready)).catch(e=>fail((e as Error).message))
  },[open])
  useEffect(()=>{
    if(!open)return
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!document.querySelector('[role=dialog]'))close()}
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[open])
  useEffect(()=>{log.current?.scrollTo(0,log.current.scrollHeight)},[entries,busy,live,error,open])
  useEffect(()=>()=>running.current?.abort(),[])
  function close(){setOpen(false);requestAnimationFrame(()=>document.getElementById('open-chat')?.focus())}
  if(!open)return <button id="open-chat" aria-label="Ask AI about the cases" title="Ask AI" onClick={()=>setOpen(true)}
    className="no-print fixed right-4 bottom-14 z-20 grid size-12 place-items-center rounded-full border border-ink bg-ink text-paper shadow-md hover:bg-[#363b47] sm:right-6">
    <MessageCircle size={21} aria-hidden="true"/></button>

  async function ask(text:string){
    text=text.trim()
    if(!text||busy)return
    const mine=new AbortController()
    running.current=mine
    const history=entries.slice(-10).map(({role,text})=>({role,text:text.slice(0,8000)}))
    setEntries([...entries,{role:'user',text}]);write('');fail('');setLive('');setDoing('Reading the case records…');wait(true);box.current?.focus()
    try{
      let answer='',sources:Source[]|undefined
      await stream('/assistant/stream',{question:text,history,
        view:activeView,tender_id:tender?.id??'',evaluation_id:bidder?.id??'',check_id:bidder?selectedCheckCode:''},mine.signal,event=>{
        if(mine.signal.aborted)return
        if(event.error)throw Error(String(event.error))
        if(event.status)setDoing(String(event.status))
        if(event.restart)answer=''
        if(event.text)answer+=event.text
        if(event.sources)sources=event.sources as Source[]
        setLive(answer)
      })
      if(mine.signal.aborted)return
      if(!sources)throw Error('The answer was cut short. Try again.')
      setEntries(list=>[...list,{role:'assistant',text:answer,sources}])
    }catch(e){
      if(mine.signal.aborted)return
      // Put the question back so it can be sent again.
      setEntries(list=>list.slice(0,-1));write(text);fail((e as Error).message)
    }finally{if(!mine.signal.aborted){setLive('');wait(false)}}
  }
  function clear(){running.current?.abort();setLive('');setEntries([]);fail('');wait(false);box.current?.focus()}
  function visit(source:Source){
    if(source.kind==='tender')setActiveView('comparison',source.id)
    else if(source.kind==='bidder')openEvidence(source.id)
    else setActiveView('audit')
    if(window.innerWidth<640)setOpen(false)
  }
  const canVisit=(s:Source)=>s.kind==='ledger'||s.kind==='tender'&&tenders.some(t=>t.id===s.id)||s.kind==='bidder'&&bidHistory.some(b=>b.id===s.id)
  const ideas=bidder?[`Why did ${bidder.company_name} get this score?`,'What should I ask this bidder to clarify?','Which values came from a scan?']
    :tender?['Compare the bidders on this tender','What documents does this tender ask for?','Which clauses should I double-check?']
    :['Summarise all my cases','Which bids still need my decision?','Which bidders are high risk, and why?']

  return <aside aria-label="Ask about the cases"
    className="no-print fixed inset-0 z-30 flex flex-col border-ink bg-sheet sm:inset-auto sm:right-6 sm:bottom-14 sm:h-[min(600px,calc(100svh-5rem))] sm:w-[390px] sm:border sm:shadow-lg">
    <div className="flex items-baseline justify-between gap-3 border-b border-ink px-4 py-3">
      <h2 className="text-base"><span lang="hi">पूछताछ</span> <span className="font-normal text-muted">/</span> Ask about the cases</h2>
      <div className="flex items-center gap-3 text-xs">
        {!!entries.length&&<button className="link" onClick={clear}>Clear</button>}
        <button aria-label="Close" className="self-center p-1" onClick={close}><X size={16}/></button>
      </div>
    </div>
    <p className="truncate border-b border-rule bg-paper px-4 py-1.5 text-xs text-muted">Looking at: <span className="font-medium text-ink">{scope}</span></p>
    <div ref={log} className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 text-[13px] leading-relaxed">
      {ready===false&&<p className="border-l-3 border-ochre pl-3">The assistant is not set up yet. The server needs a <span className="font-mono">GEMINI_API_KEY</span>. The rest of the portal works without it.</p>}
      {!entries.length&&<div>
        <p>Ask about tenders, bidders, uploaded documents, scores or the ledger, in English or Hindi.</p>
        <ul className="mt-3 space-y-2">{ideas.map(idea=><li key={idea}>
          <button className="link text-left" disabled={ready!==true||busy} onClick={()=>ask(idea)}>{idea}</button></li>)}</ul>
      </div>}
      <div className="space-y-4" aria-live="polite">{entries.map((entry,i)=>entry.role==='user'
        ?<p key={i} className="ml-8 border border-rule bg-paper px-3 py-2 wrap-anywhere whitespace-pre-wrap"><span className="sr-only">You asked: </span>{entry.text}</p>
        :<div key={i} className="border-l-3 border-seal pl-3"><Answer text={entry.text}/>
          {!!entry.sources?.length&&<div className="mt-2 text-xs text-muted">Records checked: {entry.sources.map((s,j)=><span key={s.kind+s.id}>{j>0&&', '}
            {canVisit(s)?<button className="link text-ink" onClick={()=>visit(s)}>{s.label}</button>:s.label}
            {!!s.pages.length&&` p. ${[...s.pages].sort((a,b)=>a-b).join(', ')}`}</span>)}</div>}
        </div>)}</div>
      {busy&&(live?<div className="border-l-3 border-seal pl-3"><Answer text={live}/></div>
        :<p role="status" className="text-muted">{doing}</p>)}
      {error&&<p role="alert" className="font-medium text-stamp">{error}</p>}
    </div>
    <form className="border-t border-rule bg-noting px-4 py-3" onSubmit={e=>{e.preventDefault();ask(question)}}>
      <div className="flex items-end gap-2">
        <textarea ref={box} aria-label="Your question" className="field resize-none" rows={2} maxLength={1000} value={question}
          placeholder={scope==='All cases'?'Ask about all cases':`Ask about ${scope}`} onChange={e=>write(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();ask(question)}}}/>
        <button className="action h-9" aria-label="Send" disabled={busy||ready!==true||!question.trim()}><SendHorizontal size={15}/></button>
      </div>
      <p className="mt-2 text-[11px] text-muted">AI answers can be wrong, so check the records. It cannot change anything; the decision is yours. Questions and case data are sent to Google Gemini.</p>
    </form>
  </aside>
}
