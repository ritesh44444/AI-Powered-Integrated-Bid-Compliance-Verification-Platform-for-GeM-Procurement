import { request } from '../services/complianceApi';
import React, { useMemo, useState } from 'react';
import { Code2, FileText } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { computeTokenDiff, formatDateTime, formatINR } from '../utils/hash';
import { CheckStatusText, DecisionText, RiskText } from './StatusText';

export const EvidenceViewer: React.FC = () => {
  const {
    tenders,
    bidders,
    selectedBidder,
    setSelectedBidderId,
    selectedCheckCode,
    setSelectedCheckCode,
    openDecisionModal, refreshWorkspace, openEvidence, pushToast,
  } = useWorkspace();

  const [showRawJson, setShowRawJson] = useState(false);

  const tender = useMemo(
    () =>
      selectedBidder
        ? tenders.find((t) => t.id === selectedBidder.tender_id) ?? null
        : null,
    [tenders, selectedBidder]
  );

  const activeCheck = useMemo(() => {
    if (!selectedBidder) return null;
    return (
      selectedBidder.checks.find((c) => c.check === selectedCheckCode) ??
      selectedBidder.checks[0] ??
      null
    );
  }, [selectedBidder, selectedCheckCode]);

  const diff = useMemo(() => {
    if (!activeCheck) return null;
    return computeTokenDiff(activeCheck.extracted_value, activeCheck.verified_value);
  }, [activeCheck]);

  if (!selectedBidder || !activeCheck || !diff) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
        <p className="text-sm font-medium text-[#0F172A]">No bidder selected</p>
        <p className="text-xs text-[#64748B] mt-1">
          Choose a bidder from the dashboard or comparison matrix to inspect verification evidence.
        </p>
      </div>
    );
  }

  const agreedJson = activeCheck.raw;

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Side-by-Side Evidence Viewer
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Inspect extracted PDF/OCR field values directly alongside simulated registry records and tender requirements.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 shrink-0">
          <div className="min-w-[240px]">
            <label htmlFor="evidence-bidder" className="block text-xs font-medium text-[#64748B] mb-1">
              Bidder Submission
            </label>
            <select
              id="evidence-bidder"
              value={selectedBidder.id}
              onChange={(e) => {
                setSelectedBidderId(e.target.value);
                const next = bidders.find((b) => b.id === e.target.value);
                if (next) {
                  const first = next.checks.find((c) => c.status === 'FAIL') ?? next.checks[0];
                  if (first) setSelectedCheckCode(first.check);
                }
              }}
              className="w-full px-3 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A]"
            >
              {bidders.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.company_name} ({b.compliance_score}/100) · {b.id.slice(0,6)}
                </option>
              ))}
            </select>
          </div>

          <button className="text-sm text-blue-900 underline" onClick={async()=>{
            try{
              const result=await request<{id:string}>('/bidders/'+selectedBidder.bidder_id+'/verify',{})
              await refreshWorkspace()
              openEvidence(result.id)
            }catch(e){pushToast({kind:'error',title:String(e)})}
          }}>Rerun verification</button>
          <button
            type="button" disabled={selectedBidder.decision_status!=='PENDING'}
            onClick={() => openDecisionModal(selectedBidder.id)}
            className="px-4 py-2 rounded-md bg-[#1E3A8A] hover:bg-[#1E40AF] text-white text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            {selectedBidder.decision_status==='PENDING'?'Record Officer Decision':'Decision signed'}
          </button>
        </div>
      </div>

      {/* Bidder Summary Line */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display font-semibold text-base text-[#0F172A]">
              {selectedBidder.company_name}
            </h2>
            <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
            <DecisionText status={selectedBidder.decision_status} />
          </div>
          <p className="text-xs text-[#64748B] flex flex-wrap items-center gap-1.5 font-mono">
            <span>{tender?.gem_bid_id}</span>
            <span aria-hidden="true">·</span>
            <span>GSTIN {selectedBidder.gstin}</span>
            <span aria-hidden="true">·</span>
            <span>PAN {selectedBidder.pan}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Coverage {selectedBidder.coverage}% · {selectedBidder.provisional?"Provisional":"Rules v"+selectedBidder.rules_version}</span>
          </p>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          <div className="text-right">
            <p className="text-[11px] text-[#64748B]">Weighted Score</p>
            <p className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums leading-tight">
              {selectedBidder.compliance_score}
              <span className="text-xs font-normal text-[#64748B]"> / 100</span>
            </p>
          </div>
          <div className="h-8 w-px bg-[#E2E8F0]" aria-hidden="true" />
          <div className="text-right">
            <p className="text-[11px] text-[#64748B]">Risk Tier</p>
            <div className="mt-0.5">
              <RiskText level={selectedBidder.risk_level} />
            </div>
          </div>
        </div>
      </div>

      {/* Three-zone Evidence Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Check Rail */}
        <aside className="lg:col-span-3 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <p className="text-xs font-semibold text-[#334155]">
              Tender checks ({selectedBidder.checks.length})
            </p>
          </div>
          <ul className="divide-y divide-[#E2E8F0]">
            {selectedBidder.checks.map((chk) => {
              const selected = chk.check === activeCheck.check;
              return (
                <li key={chk.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedCheckCode(chk.check)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#EFF6FF] text-[#1E3A8A]'
                        : 'bg-white hover:bg-[#F8FAFC] text-[#0F172A]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold truncate">{chk.check}</p>
                      <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                        {chk.clause_ref} · w:{chk.weight}
                      </p>
                    </div>
                    <CheckStatusText status={chk.status} compact />
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Right Side-by-Side Document + Field Diff */}
        <div className="lg:col-span-9 space-y-5">
          {/* Diff Comparison Card */}
          <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display font-semibold text-[16px] text-[#0F172A]">
                    {activeCheck.label}
                  </h3>
                  <CheckStatusText status={activeCheck.status} />
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {activeCheck.clause_ref} · Weight{' '}
                  <span className="font-mono tabular-nums">{activeCheck.weight} pts</span> ·{' '}
                  {activeCheck.connector}
                  {activeCheck.simulated ? ' (Simulated)' : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowRawJson((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#CBD5E1] rounded-md bg-white hover:bg-[#F8FAFC] text-[#334155] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{showRawJson ? 'Hide JSON' : 'Contract JSON'}</span>
              </button>
            </div>

            {/* Assessment Reason */}
            <div
              className={`px-5 py-3 border-b border-[#E2E8F0] text-[13px] ${
                activeCheck.status === 'FAIL'
                  ? 'bg-[#FEF2F2] text-[#7F1D1D]'
                  : ['MISSING','UNKNOWN'].includes(activeCheck.status)
                  ? 'bg-[#FFFBEB] text-[#92400E]'
                  : activeCheck.status === 'PASS'
                  ? 'bg-[#F0FDF4] text-[#14532D]'
                  : 'bg-[#F8FAFC] text-[#334155]'
              }`}
            >
              <span className="font-semibold">Finding:</span> {activeCheck.reason}
            </div>

            {/* Side-by-side field diff */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0]">
              <div className="p-5 space-y-2">
                <p className="text-[11px] font-medium text-[#64748B]">
                  Extracted Value (Uploaded Document)
                </p>
                <div className="font-mono text-[14px] leading-relaxed text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-3.5 py-3 break-words">
                  {diff.extractedTokens.map((tok, i) => (
                    <span
                      key={i}
                      className={
                        tok.changed
                          ? 'bg-[#FEE2E2] text-[#991B1B] px-0.5 rounded-xs font-medium'
                          : undefined
                      }
                    >
                      {tok.text}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-[#64748B]">
                  Source: <span className="font-mono">{activeCheck.document_name}</span> · Page{' '}
                  <span className="font-mono tabular-nums">{activeCheck.page_number??'—'}</span>
                </p>
              </div>

              <div className="p-5 space-y-2">
                <p className="text-[11px] font-medium text-[#64748B]">
                  Verified Value ({activeCheck.simulated ? 'Simulated Connector' : 'Tender rule'})
                </p>
                <div className="font-mono text-[14px] leading-relaxed text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-3.5 py-3 break-words">
                  {diff.verifiedTokens.map((tok, i) => (
                    <span
                      key={i}
                      className={
                        tok.changed
                          ? 'bg-[#DCFCE7] text-[#166534] px-0.5 rounded-xs font-medium'
                          : undefined
                      }
                    >
                      {tok.text}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-[#64748B]">
                  {activeCheck.verified_source_note}
                </p>
              </div>
            </div>

            {showRawJson && (
              <div className="border-t border-[#E2E8F0] bg-[#0F172A] p-4 overflow-x-auto">
                <p className="text-[11px] font-mono text-[#94A3B8] mb-2">
                  API check and source evidence
                </p>
                <pre className="font-mono text-xs text-[#F8FAFC] leading-relaxed">
                  {JSON.stringify(agreedJson, null, 2)}
                </pre>
              </div>
            )}
          </section>

          {/* Simulated Source Document Excerpt */}
          <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#475569] shrink-0" />
                <span className="font-mono text-xs font-medium text-[#0F172A] truncate">
                  {activeCheck.document_name}
                </span>
              </div>
              <span className="text-xs text-[#64748B] font-mono tabular-nums whitespace-nowrap shrink-0">
                Page {activeCheck.page_number??'—'} · Checked {formatDateTime(activeCheck.checked_at)}
              </span>
            </div>

            <div className="p-6 bg-[#F8FAFC]">
              <div className="bg-white border border-[#CBD5E1] rounded-sm p-6 max-w-2xl mx-auto space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 text-[11px] font-mono text-[#64748B]">
                  <span>EXTRACTED DOCUMENT EXCERPT</span>
                  <span>{activeCheck.clause_ref}</span>
                </div>
                <p className="font-mono text-[13px] text-[#0F172A] leading-relaxed bg-[#FEF9C3]/50 border border-[#FDE047] rounded-xs px-3.5 py-3">
                  {activeCheck.extracted_snippet}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-[#64748B]">
                  <span>
                    Engine:{' '}
                    {activeCheck.raw.evidence[0]?.extraction_method ?? 'No evidence'}
                  </span>
                  <span>
                    Provenance:{' '}
                    {activeCheck.simulated
                      ? 'Mock connector response (simulated: true)'
                      : 'Confirmed tender rules'}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
