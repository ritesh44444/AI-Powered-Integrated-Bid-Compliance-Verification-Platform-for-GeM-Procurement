import type {BidderSubmission} from '../types/compliance'

const colors={'All bids':'text-ink','Pass':'text-seal','Needs review':'text-ochre-ink','Risky':'text-stamp'}
export type Filter=keyof typeof colors
export function category(b:BidderSubmission){
  const checks=b.checks.filter(c=>c.status!=='NOT_APPLICABLE')
  if(['HIGH','CRITICAL'].includes(b.risk_level)||checks.some(c=>c.status==='FAIL'))return 'Risky'
  if(b.provisional||!checks.length||checks.some(c=>c.status!=='PASS'))return 'Needs review'
  return 'Pass'
}
export function Category({bid}:{bid:BidderSubmission}){
  const label=category(bid)
  return <span className={'inline-flex items-center gap-2 whitespace-nowrap font-medium '+colors[label]}>
    <span className="size-1.5 rounded-full bg-current"/>{label}
  </span>
}
export function Filters({bids,value,onChange}:{bids:BidderSubmission[],value:Filter,onChange:(f:Filter)=>void}){
  return <div role="group" aria-label="Bid category" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
    {(Object.keys(colors) as Filter[]).map(label=><button key={label} aria-pressed={value===label}
      className={'sheet flex items-center justify-between gap-2 p-4 text-sm font-medium aria-pressed:ring-1 aria-pressed:ring-current '+colors[label]}
      onClick={()=>onChange(label)}>
      {label}<span className="font-serif text-xl">{label==='All bids'?bids.length:bids.filter(b=>category(b)===label).length}</span>
    </button>)}
  </div>
}
