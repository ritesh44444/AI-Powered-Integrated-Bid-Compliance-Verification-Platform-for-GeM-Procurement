import {useState} from 'react'
import {ArrowRight, Eye, EyeOff, LockKeyhole, FlaskConical, LoaderCircle} from 'lucide-react'
import {Brand,Seal} from './Brand'

export function Login({signIn}:{signIn:(password:string)=>Promise<void>}){
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [visible,reveal]=useState(false)
  return <main className="login-layout">
    <section className="identity">
      <Brand/>
      <div className="identity-center">
        <Seal/>
        <h1>Bid compliance,<br/><span>with evidence.</span></h1>
        <p>Check tender requirements, trace every finding to its source and record your decision.</p>
      </div>
      <div className="identity-foot"><span>Procurement workspace</span><span>CH-09</span></div>
    </section>
    <section className="access">
      <form className="access-form" onSubmit={async e=>{
        e.preventDefault()
        const password=String(new FormData(e.currentTarget).get('password'))
        wait(true);fail('')
        try{await signIn(password)}catch(e){fail((e as Error).message)}finally{wait(false)}
      }}>
        <div className="lock-tile"><LockKeyhole size={24}/></div>
        <h2>Officer sign-in</h2>
        <p>Enter your password to open the workspace.</p>
        <label htmlFor="password">Officer password</label>
        <div className="password">
          <input autoFocus type={visible?'text':'password'} name="password" id="password" required placeholder="Enter password" autoComplete="current-password"/>
          <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>reveal(!visible)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button>
        </div>
        {error&&<p role="alert">{error}</p>}
        <button className="action" disabled={busy}>{busy?<><LoaderCircle className="animate-spin" size={17}/>Signing in…</>:<>Sign in<ArrowRight size={18}/></>}</button>
        <div className="demo-note"><FlaskConical size={18}/><div><strong>Demo environment</strong><p>Use fictional documents only. All government verification services are simulated.</p></div></div>
      </form>
    </section>
  </main>
}
