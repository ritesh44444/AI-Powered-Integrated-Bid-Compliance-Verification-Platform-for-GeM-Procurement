/**
 * Finds where an audit chain breaks by recomputing each digest the way backend/app/db.py does:
 * SHA-256 over JSON with sorted keys, compact separators and ASCII-only strings.
 * Numbers keep their original text because Python writes 100.0 where JavaScript writes 100.
 */
const NUM='\uE000'
type Json=null|boolean|string|Json[]|{[key:string]:Json}

export function parseKeepingNumbers(text:string):Json{
  return JSON.parse(text.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,t=>t[0]==='"'?t:`"${NUM}${t}"`))
}
const number=(v:Json)=>typeof v==='string'&&v[0]===NUM?v.slice(1):undefined

function canonical(v:Json):string{
  if(typeof v==='string')return number(v)??JSON.stringify(v).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
  if(v===null||typeof v!=='object')return String(v)
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
  return '{'+Object.keys(v).sort().map(k=>canonical(k)+':'+canonical(v[k])).join(',')+'}'
}

/** Sequence number of the first altered or out-of-place row, or null when every row matches. */
export async function findBreak(text:string):Promise<number|null>{
  const {events}=parseKeepingNumbers(text) as {events:{[key:string]:Json}[]}
  let previous='0'.repeat(64)
  for(const [i,{event_hash,...row}] of events.entries()){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(row)))
    const digest=[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('')
    if(number(row.sequence)!==String(i+1)||row.previous_hash!==previous||digest!==event_hash)return Number(number(row.sequence))
    previous=digest
  }
  return null
}
