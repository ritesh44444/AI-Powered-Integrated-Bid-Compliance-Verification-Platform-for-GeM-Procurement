import {useState} from 'react'
import {Brand} from './Brand'

export function Login({signIn}:{signIn:(password:string)=>Promise<void>}){
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [visible,reveal]=useState(false)
  return <main className="min-h-svh grid place-items-center p-4">
    <form className="sheet w-full max-w-md" onSubmit={async e=>{
      e.preventDefault()
      const password=String(new FormData(e.currentTarget).get('password'))
      wait(true);fail('')
      try{await signIn(password)}catch(e){fail((e as Error).message)}finally{wait(false)}
    }}>
      <div className="flex items-baseline justify-between border-b border-ink px-5 py-3">
        <Brand/><span className="font-mono text-xs text-muted">CH-09</span>
      </div>
      <div className="space-y-4 p-5">
        <p className="text-[13px] text-muted">Bid Compliance Verification Portal</p>
        <h1 className="text-xl"><span lang="hi">अधिकारी प्रवेश</span> <span className="font-normal text-muted">/</span> Officer sign-in</h1>
        <div>
          <label htmlFor="password" className="text-[13px] font-medium">Officer password</label>
          <div className="mt-1 flex gap-2">
            <input className="field" autoFocus type={visible?'text':'password'} name="password" id="password" required autoComplete="current-password"/>
            <button type="button" className="outline-action" aria-pressed={visible} onClick={()=>reveal(!visible)}>{visible?'Hide':'Show'}</button>
          </div>
        </div>
        {error&&<p role="alert" className="text-[13px] text-stamp">{error}</p>}
        <button className="action w-full" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
      </div>
      <p className="border-t border-rule px-5 py-3 text-xs text-muted">Hackathon demo, not a government website. Use fictional documents only. All registry checks are simulated.</p>
    </form>
  </main>
}
