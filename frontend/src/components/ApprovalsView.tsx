import React, { useMemo, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { DecisionStatus } from '../types/compliance';
import { formatDateTime, formatINRCompact } from '../utils/hash';
import { summarizeChecks } from '../utils/scoring';
import { DecisionText, RiskText } from './StatusText';

export const ApprovalsView: React.FC = () => {
  const { tenders, bidders, openEvidence, openDecisionModal } = useWorkspace();
  const [filter, setFilter] = useState<'QUEUE' | 'ALL' | DecisionStatus>('QUEUE');

  const filteredBidders = useMemo(() => {
    const list = bidders.filter((b) => {
      if (filter === 'QUEUE') {
        return b.decision_status === 'PENDING';
      }
      if (filter === 'ALL') return true;
      return b.decision_status === filter;
    });
    return [...list].sort((a, b) => a.compliance_score - b.compliance_score);
  }, [bidders, filter]);

  const counts = useMemo(
    () => ({
      queue: bidders.filter(
        (b) => b.decision_status === 'PENDING'
      ).length,
      approved: bidders.filter((b) => b.decision_status === 'APPROVED').length,
      rejected: bidders.filter((b) => b.decision_status === 'REJECTED').length,
      total: bidders.length,
    }),
    [bidders]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Officer Approval Interface
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Review automated risk findings, record mandatory remarks, and commit auditable procurement decisions.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#64748B] font-mono tabular-nums whitespace-nowrap shrink-0">
          <span>{counts.queue} pending</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#15803D]">{counts.approved} approved</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#B91C1C]">{counts.rejected} rejected</span>
        </div>
      </div>

      <div
        className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md overflow-x-auto max-w-full"
        role="tablist"
        aria-label="Filter decisions"
      >
        {(
          [
            { id: 'QUEUE', label: `Needs Review (${counts.queue})` },
            { id: 'ALL', label: `All (${counts.total})` },
            { id: 'APPROVED', label: 'Approved' },
            { id: 'CLARIFICATION', label: 'Clarification' },
            { id: 'CLARIFICATION', label: 'Clarification' },
            { id: 'REJECTED', label: 'Rejected' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {filteredBidders.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#0F172A]">No bidders in this view</p>
          <p className="text-xs text-[#64748B] mt-1">
            Switch tabs to view other decision states.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
          {filteredBidders.map((bidder) => {
            const tender = tenders.find((t) => t.id === bidder.tender_id);
            const summary = summarizeChecks(bidder.checks);
            const flagged = bidder.checks.filter(
              (c) => c.status === 'FAIL' || c.status === 'UNKNOWN' || c.status === 'MISSING'
            );

            return (
              <article
                key={bidder.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display font-semibold text-[15px] text-[#0F172A]">
                      {bidder.company_name}
                    </h2>
                    <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                    <DecisionText status={bidder.decision_status} />
                    <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                    <RiskText level={bidder.risk_level} />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B] font-mono tabular-nums">
                    <span>{tender?.gem_bid_id ?? bidder.tender_id}</span>
                    <span aria-hidden="true">·</span>
                    <span>Score {bidder.compliance_score}/100</span>
                    <span aria-hidden="true">·</span>
                    <span>Coverage {bidder.coverage}%</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {summary.pass}P / {summary.missing} missing · {summary.unknown} unknown / {summary.fail}F
                    </span>
                  </div>

                  {flagged.length > 0 && (
                    <div className="space-y-1 pt-0.5">
                      {flagged.slice(0, 3).map((chk) => (
                        <p key={chk.id} className="text-xs text-[#334155]">
                          <button
                            type="button"
                            onClick={() => openEvidence(bidder.id, chk.check)}
                            className={`font-mono font-medium hover:underline cursor-pointer ${
                              chk.status === 'FAIL' ? 'text-[#B91C1C]' : 'text-[#B45309]'
                            }`}
                          >
                            {chk.check}
                          </button>
                          <span className="text-[#64748B]"> — {chk.reason}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  {bidder.decision_remarks && (
                    <p className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-3 py-2">
                      <span className="font-medium text-[#0F172A]">Officer remark:</span>{' '}
                      {bidder.decision_remarks}
                      {bidder.decided_at && (
                        <span className="text-[#64748B]">
                          {' '}
                          ({bidder.decided_by} · {formatDateTime(bidder.decided_at)})
                        </span>
                      )}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      openEvidence(
                        bidder.id,
                        flagged[0]?.check ?? bidder.checks[0]?.check
                      )
                    }
                    className="px-3.5 py-2 text-xs font-medium border border-[#CBD5E1] rounded-md bg-white hover:bg-[#F8FAFC] text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View Evidence
                  </button>
                  <button
                    type="button"
                    disabled={bidder.decision_status!=='PENDING'} onClick={() => openDecisionModal(bidder.id)}
                    className="px-4 py-2 text-xs font-medium bg-[#1E3A8A] hover:bg-[#1E40AF] text-white rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {bidder.decision_status === 'PENDING' ? 'Make Decision' : 'Signed'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
