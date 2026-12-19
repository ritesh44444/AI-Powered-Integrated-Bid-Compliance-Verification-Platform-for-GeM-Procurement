import {useEffect} from 'react'

/** J/K move through the visible bidders, "/" focuses the [data-search] box, Enter opens. */
export function useBidderKeys(ids:string[],current:string|undefined,select:(id:string)=>void,open?:(id:string)=>void){
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      const target=e.target as HTMLElement
      const search=document.querySelector<HTMLInputElement>('[data-search]')
      if(e.key==='Escape'&&target===search){search?.blur();return}
      if(e.ctrlKey||e.metaKey||e.altKey||target.closest('input,select,textarea')||document.querySelector('[role=dialog]'))return
      const key=e.key.toLowerCase()
      if(key==='/'){e.preventDefault();search?.focus();search?.select();return}
      const at=ids.indexOf(current??'')
      if((key==='j'||key==='k')&&ids.length){
        e.preventDefault()
        const next=at<0?0:Math.min(ids.length-1,Math.max(0,at+(key==='j'?1:-1)))
        select(ids[next])
        requestAnimationFrame(()=>document.querySelector('[data-current=true]')?.scrollIntoView({block:'nearest'}))
      }
      // Leave Enter alone when a button or link has focus.
      if(e.key==='Enter'&&open&&at>=0&&!target.closest('button,a,summary')){e.preventDefault();open(ids[at])}
    }
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  })
}

export const matchesBidder=(b:{company_name:string,gstin:string},query:string)=>{
  const q=query.trim().toLowerCase()
  return !q||b.company_name.toLowerCase().includes(q)||b.gstin.toLowerCase().includes(q)
}
