import type {VerificationCheck} from '../types/compliance'
export function summarizeChecks(checks:VerificationCheck[]){
  const count=(status:string)=>checks.filter(c=>c.status===status).length
  return {pass:count('PASS'), fail:count('FAIL'),missing:count('MISSING'),unknown:count('UNKNOWN')}
}
