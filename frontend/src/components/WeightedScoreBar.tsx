import type {VerificationCheck} from '../types/compliance'

const LEGEND=[['PASS','Pass'],['FAIL','Fail'],['MISSING','Missing'],['UNKNOWN','Unverified']] as const

/** One segment per applicable check, sized by its confirmed weight. */
export function WeightedScoreBar({checks,score,provisional,active,onSelect}:{checks:VerificationCheck[],score:number|null,
  provisional:boolean,active?:string,onSelect:(check:string)=>void}){
  const counted=checks.filter(c=>c.status!=='NOT_APPLICABLE')
  const total=counted.reduce((sum,c)=>sum+c.weight,0)
  let before=0
  return <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
    <div className="font-mono leading-none"><span className="text-3xl font-semibold">{score??'—'}</span><span className="text-sm text-muted"> / 100</span>
      {provisional&&<div className="mt-1 font-sans text-xs text-ochre-ink">Provisional</div>}</div>
    <div className="min-w-64 flex-1">
      <div className="score-bar" role="group" aria-label="Score by requirement weight">{counted.map(c=>{
        const flip=before>=total/2;before+=c.weight
        const word=LEGEND.find(x=>x[0]===c.status)?.[1]
        return <button key={c.id} className={`segment fill-${c.status}${flip?' flip':''}`} style={{width:100*c.weight/total+'%'}}
          aria-pressed={active===c.check} aria-label={`${c.label}, weight ${c.weight}, ${word}. ${c.raw.reason}`} onClick={()=>onSelect(c.check)}>
          <span className="tip" aria-hidden="true"><b>{c.label}</b> · {word} · weight {c.weight}<br/>{c.raw.reason}</span>
        </button>})}</div>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">{LEGEND.map(([status,word])=>{
        const weight=counted.filter(c=>c.status===status).reduce((sum,c)=>sum+c.weight,0)
        return <span key={status} className="inline-flex items-center gap-1.5"><i className={`inline-block h-2.5 w-4 border border-ink fill-${status}`}/>{word} <span className="font-mono text-muted">{weight}</span></span>
      })}</div>
    </div>
  </div>
}
