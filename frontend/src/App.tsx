/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect} from 'react'
import {ApprovalsView} from './components/ApprovalsView'
import {Assistant} from './components/Assistant'
import {AuditTimelineView} from './components/AuditTimelineView'
import {CaseTrail} from './components/CaseTrail'
import {ComparisonView} from './components/ComparisonView'
import {DashboardView} from './components/DashboardView'
import {DecisionModal} from './components/DecisionModal'

import {EvidenceViewer} from './components/EvidenceViewer'
import {ToastContainer} from './components/ToastContainer'
import {UploadView} from './components/UploadView'
import {WorkspaceProvider,useWorkspace} from './context/WorkspaceContext'

const VIEWS={dashboard:DashboardView,upload:UploadView,newTender:()=> <UploadView startNewTender/>,comparison:ComparisonView,evidence:EvidenceViewer,
  approvals:ApprovalsView,audit:AuditTimelineView}

function WorkspaceShell(){
  const {activeView}=useWorkspace()
  useEffect(()=>{window.scrollTo(0,0)},[activeView])
  const View=VIEWS[activeView]
  return <div className="flex min-h-svh flex-col">
    <CaseTrail/>
    <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pt-5 pb-20 sm:px-6"><View/></main>
    <Assistant/>
    <DecisionModal/>
    <ToastContainer/>
  </div>
}

export default function App(){
  return <WorkspaceProvider><WorkspaceShell/></WorkspaceProvider>
}
