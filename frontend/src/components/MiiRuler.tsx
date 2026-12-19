/** Declared local content against the tender's own minimum on a 0–100% scale. */
export function MiiRuler({declared,minimum}:{declared:number[],minimum:number|null}){
  const x=(v:number)=>20+v*3.6
  return <figure className="max-w-lg">
    <svg viewBox="0 0 400 84" className="w-full" role="img"
      aria-label={`Declared local content ${declared.length?declared.join('% and ')+'%':'not stated'}. Tender minimum ${minimum??'not set'}%.`}>
      <g className="fill-none stroke-ink"><path d="M20 46H380"/>
        {[0,10,20,30,40,50,60,70,80,90,100].map(v=><path key={v} d={`M${x(v)} ${v===20||v===50?36:41}V${v===20||v===50?56:51}`} strokeWidth={v===20||v===50?2:1}/>)}</g>
      <g className="fill-muted font-mono" fontSize="9" textAnchor="middle">
        <text x={x(0)} y="66">0</text><text x={x(20)} y="66">20</text><text x={x(50)} y="66">50</text><text x={x(100)} y="66">100%</text>
        <text x={x(20)} y="77">Class II</text><text x={x(50)} y="77">Class I</text>
      </g>
      {minimum!=null&&<path d={`M${x(minimum)} 16V58`} className="fill-none stroke-stamp" strokeWidth="1.5" strokeDasharray="3 2"/>}
      {declared.map(v=>{
        const at=x(Math.min(100,Math.max(0,v)))
        return <g key={v} className="fill-ink font-mono" fontSize="11"><path d={`M${at} 44l-6 -10h12z`}/>
          <text x={at} y="29" textAnchor={v>92?'end':v<8?'start':'middle'} fontWeight="600">{v}%</text></g>})}
    </svg>
    <figcaption className="flex flex-wrap gap-x-5 text-xs">
      <span>▼ Declared: <b className="font-mono">{declared.length?declared.join('%, ')+'%':'not stated'}</b></span>
      <span className="text-stamp">┆ Tender minimum: <b className="font-mono">{minimum==null?'not set':minimum+'%'}</b></span>
    </figcaption>
  </figure>
}
