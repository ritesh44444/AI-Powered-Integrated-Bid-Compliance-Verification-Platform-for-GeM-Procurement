import { ShieldCheck } from 'lucide-react'

export function Brand(){
  return <span className="brand"><i><ShieldCheck size={22} strokeWidth={2.2}/></i>BidVerify <span>AI</span></span>
}

// The shield, platform and signal paths are drawn locally for offline use.
export function Seal(){
  return <svg viewBox="0 0 540 365" className="seal" aria-hidden="true">
    <defs>
      <linearGradient id="plate" x2="1" y2="0.85">
        <stop stopColor="#92bfff" stopOpacity=".48"/><stop offset=".6" stopColor="#465cf2" stopOpacity=".25"/><stop offset="1" stopColor="#85d9ff" stopOpacity=".5"/>
      </linearGradient>
      <linearGradient id="edge" x2="1" y2=".4">
        <stop stopColor="#628eff"/><stop offset=".5" stopColor="#deffff"/><stop offset="1" stopColor="#678cff"/>
      </linearGradient>
      <linearGradient id="glass" x2=".9" y2="1">
        <stop stopColor="#a6f5ff"/><stop offset=".34" stopColor="#699aff"/><stop offset=".74" stopColor="#415af9"/><stop offset="1" stopColor="#212d9c"/>
      </linearGradient>
      <radialGradient id="halo"><stop stopColor="#437cff" stopOpacity=".9"/><stop offset="1" stopColor="#436fff" stopOpacity="0"/></radialGradient>
      <path id="tile" d="M107 222 Q93 215 107 208 L253 143 Q270 135 287 143 L433 208 Q447 215 433 222 L287 287 Q270 295 253 287Z"/>
      <path id="crest" d="M270 27 C290 41 324 55 354 58 V124 Q354 201 270 239 Q186 201 186 124 V58 C216 55 250 41 270 27Z"/>
    </defs>
    <ellipse cx="270" cy="190" rx="245" ry="171" fill="url(#halo)"/>
    <g stroke="#739cff" strokeOpacity=".65" fill="none">
      <path d="M0 157L270 289 540 157M0 275L270 143 540 275M80 38L505 246M30 246L455 38" strokeDasharray="3 6"/>
      <ellipse cx="270" cy="224" rx="244" ry="107" opacity=".48"/>
      <ellipse cx="270" cy="224" rx="216" ry="94" opacity=".52"/>
    </g>
    <g fill="url(#plate)" stroke="url(#edge)" strokeWidth="1.6">
      <use href="#tile" y="48" opacity=".47"/><use href="#tile" y="32" opacity=".72"/><use href="#tile" y="16"/><use href="#tile"/>
    </g>
    <ellipse cx="270" cy="223" rx="118" ry="44" fill="url(#halo)"/>
    <g className="float-seal">
      <use href="#crest" y="7" fill="#253ec7" stroke="#769cff" strokeWidth="3"/>
      <use href="#crest" fill="url(#glass)" stroke="url(#edge)" strokeWidth="4"/>
      <use href="#crest" transform="translate(32.4 15.96) scale(.88)" fill="none" stroke="#e2f6ff" strokeWidth="1.4" opacity=".78"/>
      <path d="M270 29 C251 43 213 58 188 60 V124 Q188 199 270 237Z" fill="white" opacity=".12"/>
      <path d="M230 124l28 28 54-59" fill="none" stroke="#1e37c4" strokeWidth="19" strokeLinecap="round" strokeLinejoin="round" opacity=".45" transform="translate(0 5)"/>
      <path d="M230 124l28 28 54-59" fill="none" stroke="white" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    {[[74,193],[450,117],[420,291],[119,108]].map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
      <circle className="signal" style={{animationDelay:i*.5+'s'}} r="9" fill="#77eaff" opacity=".28"/><circle r="3.3" fill="#bcfaff"/>
    </g>)}
  </svg>
}
