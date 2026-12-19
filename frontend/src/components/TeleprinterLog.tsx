import {useEffect,useState} from 'react'
import type {VerificationCheck} from '../types/compliance'

function clock(iso:string){
  const d=new Date(iso)
  return Number.isNaN(d.getTime())?'--:--:--.---':d.toLocaleTimeString('en-GB')+'.'+String(d.getMilliseconds()).padStart(3,'0')
}

/** Prints checks one at a time after a new run, or all at once for a stored evaluation. */
export function TeleprinterLog({checks,live}:{checks:VerificationCheck[],live:boolean}){
  const still=!live||window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [shown,show]=useState(still?checks.length:0)
  useEffect(()=>{
    if(shown>=checks.length)return
    const timer=setTimeout(()=>show(n=>n+1),260)
    return ()=>clearTimeout(timer)
  },[shown,checks.length])
  return <ol className="teleprinter overflow-x-auto px-3 py-2 font-mono text-xs leading-6" aria-live={still?undefined:'polite'}>
    {checks.slice(0,shown).map(c=><li key={c.id} className="flex gap-x-4 whitespace-nowrap">
      <time>{clock(c.checked_at)}</time>
      <span className="w-28 shrink-0">{c.check}</span>
      <span className={'w-28 shrink-0 font-semibold '+(c.status==='PASS'?'text-seal':c.status==='FAIL'?'text-stamp':c.status==='MISSING'?'text-ochre-ink':'')}>{c.status}</span>
      <span>{c.raw.reason} <span className="text-muted">[{c.raw.registry?'simulated registry':c.raw.evidence.length?'document p.'+c.page_number:'no document'}]</span></span>
    </li>)}
    {shown<checks.length&&<li aria-hidden="true">_</li>}
  </ol>
}
