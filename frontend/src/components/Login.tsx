import {useState} from 'react'
import {Brand} from './Brand'
import {request} from '../services/complianceApi'

type RegistrationMode='local'|'code'|'disabled'

export function Login({signIn}:{signIn:(username:string,password:string,registrationCode?:string)=>Promise<void>}){
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [visible,reveal]=useState(false)
  const [registering,setRegistering]=useState(false)
  const [registrationMode,setRegistrationMode]=useState<RegistrationMode>()

  async function switchForm(){
    fail('')
    reveal(false)
    setRegistering(!registering)
    if(registering)return
    setRegistrationMode(undefined)
    wait(true)
    try{
      const result=await request<{mode:RegistrationMode}>('/auth/registration')
      setRegistrationMode(result.mode)
    }catch(e){fail((e as Error).message)}finally{wait(false)}
  }

  return <main className="min-h-svh grid place-items-center p-4">
    <form className="sheet w-full max-w-md" onSubmit={async e=>{
      e.preventDefault()
      const fields=new FormData(e.currentTarget)
      const username=String(fields.get('username')).trim()
      const password=String(fields.get('password'))
      if(registering && !/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}$/.test(username)){
        fail('Start your username with a letter or number and follow the format below.')
        return
      }
      if(registering && password!==fields.get('confirmPassword')){
        fail('The passwords do not match.')
        return
      }
      wait(true);fail('')
      try{
        await signIn(username,password,registering?String(fields.get('registrationCode')??''):undefined)
      }catch(e){fail((e as Error).message)}finally{wait(false)}
    }}>
      <div className="flex items-baseline justify-between border-b border-ink px-5 py-3">
        <Brand/>
      </div>
      <div className="space-y-4 p-5">
        <h1 className="text-xl">
          <span lang="hi">{registering?'अधिकारी पंजीकरण':'अधिकारी प्रवेश'}</span>{' '}
          <span className="font-normal text-muted">/</span> {registering?'Register officer account':'Officer sign-in'}
        </h1>
        {registering&&registrationMode==='disabled'&&<p className="text-sm text-muted">Registration is closed for this workspace.</p>}
        {registering&&busy&&!registrationMode&&<p role="status" className="text-sm text-muted">Checking registration availability…</p>}
        {(!registering||registrationMode==='code'||registrationMode==='local')&&<fieldset key={String(registering)} disabled={busy} className="space-y-4">
          <label className="block text-[13px] font-medium">Username
            <input className="field mt-1" name="username" autoFocus autoComplete="username" required
              maxLength={registering?40:128} aria-describedby={registering?'username-format':undefined}/>
          </label>
          {registering&&<p id="username-format" className="text-xs text-muted">Use 3–40 characters. Letters, numbers, dots, underscores and hyphens are allowed.</p>}
          <div>
            <label htmlFor="password" className="text-[13px] font-medium">Password</label>
            <div className="mt-1 flex gap-2">
              <input className="field" type={visible?'text':'password'} name="password" id="password" required
                minLength={registering?15:undefined} maxLength={256}
                autoComplete={registering?'new-password':'current-password'}
                aria-describedby={registering?'password-length':undefined}/>
              <button type="button" className="outline-action" aria-pressed={visible} onClick={()=>reveal(!visible)}>{visible?'Hide':'Show'}</button>
            </div>
            {registering&&<p id="password-length" className="mt-1 text-xs text-muted">Use at least 15 characters.</p>}
          </div>
          {registering&&<label className="block text-[13px] font-medium">Confirm password
            <input className="field mt-1" type={visible?'text':'password'} name="confirmPassword" required maxLength={256} autoComplete="new-password"/>
          </label>}
          {registering&&registrationMode==='code'&&<label className="block text-[13px] font-medium">Workspace registration code
            <input className="field mt-1" type="password" name="registrationCode" required maxLength={256} autoComplete="off"/>
          </label>}
          <button className="action w-full" type="submit">{registering?(busy?'Creating account…':'Create account'):(busy?'Signing in…':'Sign in')}</button>
        </fieldset>}
        {error&&<p role="alert" className="text-[13px] text-stamp">{error}</p>}
        <button className="link text-sm" type="button" disabled={busy} onClick={switchForm}>
          {registering?'Back to sign in':'Register'}
        </button>
      </div>
      <p className="border-t border-rule px-5 py-3 text-xs text-muted">Simulated registry checks · Fictional documents only</p>
    </form>
  </main>
}
