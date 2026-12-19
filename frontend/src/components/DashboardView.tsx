import React, { useMemo } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatINRCompact, formatShortDate } from '../utils/hash';
import { summarizeChecks } from '../utils/scoring';
import { DecisionText, RiskText } from './StatusText';

export const DashboardView: React.FC = () => {
  const {
    tenders,
    bidders,
    audit,
    setActiveView,
    openComparison,
    openEvidence,
    openDecisionModal,
  } = useWorkspace();

  const metrics = useMemo(() => {
    const totalBidders = bidders.length;
    const avgScore = totalBidders
      ? Math.round(bidders.reduce((sum, b) => sum + b.compliance_score, 0) / totalBidders)
      : 0;
    const pendingReview = bidders.filter(
      (b) => b.decision_status === 'PENDING' || b.decision_status === 'CLARIFICATION'
    ).length;
    const highRiskCount = bidders.filter(
      (b) => b.risk_level === 'HIGH' || b.risk_level === 'CRITICAL'
    ).length;
    const totalValue = tenders.reduce((sum, t) => sum + t.estimated_value_inr, 0);

    const riskCounts = {
      LOW: bidders.filter((b) => b.risk_level === 'LOW').length,
      MEDIUM: bidders.filter((b) => b.risk_level === 'MEDIUM').length,
      HIGH: bidders.filter((b) => b.risk_level === 'HIGH').length,
      CRITICAL: bidders.filter((b) => b.risk_level === 'CRITICAL').length,
    };

    return { totalBidders, avgScore, pendingReview, highRiskCount, totalValue, riskCounts };
  }, [bidders, tenders]);

  const reviewQueue = useMemo(
    () =>
      [...bidders]
        .filter((b) => b.decision_status === 'PENDING' || b.decision_status === 'CLARIFICATION')
        .sort((a, b) => a.compliance_score - b.compliance_score),
    [bidders]
  );

  const checkHealth = useMemo(() => {
    const totals = new Map<string, { code: string; pass: number; warn: number; fail: number; total: number }>();
    for (const bidder of bidders) {
      for (const chk of bidder.checks) {
        const entry = totals.get(chk.check) ?? {
          code: chk.check,
          pass: 0,
          warn: 0,
          fail: 0,
          total: 0,
        };
        entry.total += 1;
        if (chk.status === 'PASS') entry.pass += 1;
        else if (chk.status === 'WARN') entry.warn += 1;
        else if (chk.status === 'FAIL') entry.fail += 1;
        totals.set(chk.check, entry);
      }
    }
    return Array.from(totals.values());
  }, [bidders]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] text-balance">
            GeM Bid Compliance Workspace
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Automated statutory verification, mismatch evidence, and auditable officer decisions across active tenders.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#64748B] whitespace-nowrap shrink-0">
          <span className="tabular-nums font-mono">{tenders.length} tenders</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums font-mono">{audit.length} audit entries</span>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <section
        aria-label="Key procurement metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-[#E2E8F0] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Active tender value</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums mt-2">
            {formatINRCompact(metrics.totalValue)}
          </p>
          <p className="text-xs text-[#64748B] mt-1.5 tabular-nums">
            Across {tenders.length} GeM bid packages
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Average compliance score</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums mt-2">
            {metrics.avgScore}
            <span className="text-sm font-normal text-[#64748B]"> / 100</span>
          </p>
          <p className="text-xs text-[#64748B] mt-1.5 tabular-nums">
            Weighted across {metrics.totalBidders} submitted bids
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Awaiting officer decision</p>
          <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums mt-2">
            {metrics.pendingReview}
          </p>
          <p className="text-xs text-[#64748B] mt-1.5">
            Pending or in clarification
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">High / critical risk bids</p>
          <p className="font-mono text-2xl font-semibold text-[#B91C1C] tabular-nums mt-2">
            {metrics.highRiskCount}
          </p>
          <p className="text-xs text-[#64748B] mt-1.5">
            Mandatory statutory mismatch flagged
          </p>
        </div>
      </section>

      {/* Main Split: Active Tenders + Risk Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <section className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-display font-semibold text-[15px] text-[#0F172A]">
                Active GeM Tenders
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Select any tender to inspect its multi-bidder compliance matrix.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('comparison')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Compare all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
                  <th className="py-2.5 px-5">Tender ID & Title</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Est. Value</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Bids</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Closing</th>
                  <th className="py-2.5 px-5 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {tenders.map((tender) => {
                  const tBidders = bidders.filter((b) => b.tender_id === tender.id);
                  const flagged = tBidders.filter(
                    (b) => b.risk_level === 'HIGH' || b.risk_level === 'CRITICAL'
                  ).length;
                  return (
                    <tr
                      key={tender.id}
                      onClick={() => openComparison(tender.id)}
                      className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5 min-w-[260px]">
                        <div className="font-medium text-[13.5px] text-[#0F172A] leading-snug">
                          {tender.title}
                        </div>
                        <div className="text-xs text-[#64748B] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono tabular-nums">{tender.gem_bid_id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tender.department}</span>
                          {flagged > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#B91C1C] font-medium tabular-nums">
                                {flagged} flagged
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-[13px] text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatINRCompact(tender.estimated_value_inr)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-[13px] text-[#334155] tabular-nums whitespace-nowrap">
                        {tBidders.length}
                      </td>
                      <td className="py-3.5 px-4 text-[13px] text-[#475569] tabular-nums whitespace-nowrap">
                        {formatShortDate(tender.closing_date)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A]">
                          <span>Inspect</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Statutory Check Pass Rate */}
        <section className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="font-display font-semibold text-[15px] text-[#0F172A]">
              Statutory Check Breakdown
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Pass, warning, and failure counts across all evaluated bids.
            </p>
          </div>

          <div className="space-y-3">
            {checkHealth.map((item) => {
              const passPct = item.total ? (item.pass / item.total) * 100 : 0;
              const warnPct = item.total ? (item.warn / item.total) * 100 : 0;
              const failPct = item.total ? (item.fail / item.total) * 100 : 0;
              return (
                <div key={item.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-[#0F172A]">
                      {item.code}
                    </span>
                    <span className="font-mono text-[#64748B] tabular-nums">
                      {item.pass} pass · {item.warn} warn · {item.fail} fail
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#F1F5F9] rounded-sm overflow-hidden flex">
                    {passPct > 0 && (
                      <div
                        className="h-full bg-[#15803D]"
                        style={{ width: `${passPct}%` }}
                      />
                    )}
                    {warnPct > 0 && (
                      <div
                        className="h-full bg-[#D97706]"
                        style={{ width: `${warnPct}%` }}
                      />
                    )}
                    {failPct > 0 && (
                      <div
                        className="h-full bg-[#DC2626]"
                        style={{ width: `${failPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-2 gap-y-2 text-xs">
            <div className="text-[#475569]">
              Low risk: <span className="font-mono font-medium text-[#15803D] tabular-nums">{metrics.riskCounts.LOW}</span>
            </div>
            <div className="text-[#475569]">
              Medium risk: <span className="font-mono font-medium text-[#B45309] tabular-nums">{metrics.riskCounts.MEDIUM}</span>
            </div>
            <div className="text-[#475569]">
              High risk: <span className="font-mono font-medium text-[#B91C1C] tabular-nums">{metrics.riskCounts.HIGH}</span>
            </div>
            <div className="text-[#475569]">
              Critical risk: <span className="font-mono font-medium text-[#7F1D1D] tabular-nums">{metrics.riskCounts.CRITICAL}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Pending Review Queue */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="font-display font-semibold text-[15px] text-[#0F172A]">
              Pending Officer Review Queue
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Prioritized by lowest compliance score so discrepancies are addressed first.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('approvals')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Open approvals</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {reviewQueue.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-[#0F172A]">All bids have been reviewed</p>
            <p className="text-xs text-[#64748B] mt-1">
              Upload a new bidder package to run automated statutory verification.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
                  <th className="py-2.5 px-5">Bidder</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Risk</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Checks</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Score</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {reviewQueue.map((bidder) => {
                  const summary = summarizeChecks(bidder.checks);
                  const tender = tenders.find((t) => t.id === bidder.tender_id);
                  const firstFail = bidder.checks.find((c) => c.status === 'FAIL');
                  return (
                    <tr key={bidder.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-5 min-w-[230px]">
                        <div className="font-medium text-[13.5px] text-[#0F172A]">
                          {bidder.company_name}
                        </div>
                        <div className="text-xs text-[#64748B] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono">{tender?.gem_bid_id ?? bidder.tender_id}</span>
                          {firstFail && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#B91C1C]">
                                {firstFail.check}: {firstFail.reason}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <RiskText level={bidder.risk_level} />
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        {summary.pass}P · {summary.warn}W · {summary.fail}F
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[13.5px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {bidder.compliance_score}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <DecisionText status={bidder.decision_status} />
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openEvidence(bidder.id, firstFail?.check)}
                            className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                          >
                            Evidence
                          </button>
                          <button
                            type="button"
                            onClick={() => openDecisionModal(bidder.id)}
                            className="text-xs font-medium text-[#334155] hover:text-[#0F172A] cursor-pointer"
                          >
                            Decide
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
