import React, { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import "./style.css"

function Workspace() {
  const [status, setStatus] = useState("Checking API…")
  useEffect(() => {
    fetch("/api/health")
      .then(response => response.json())
      .then(data => setStatus(data.status === "ok" ? "API connected" : "API unavailable"))
      .catch(() => setStatus("API unavailable"))
  }, [])
  return <main className="mx-auto max-w-5xl p-10 text-slate-900">
    <header className="flex items-center justify-between border-b border-slate-200 pb-5">
      <h1 className="text-2xl font-bold">BidVerify AI</h1>
      <span role="status">{status}</span>
    </header>
    <p className="mt-6 text-amber-900">Demo only · All government connectors are simulated.</p>
  </main>
}

createRoot(document.getElementById("root")!).render(<Workspace />)
