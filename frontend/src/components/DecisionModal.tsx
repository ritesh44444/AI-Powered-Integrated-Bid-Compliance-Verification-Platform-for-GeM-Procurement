import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { DecisionStatus } from '../types/compliance';
import { RiskText } from './StatusText';

const OPTIONS: Array<{
  value: DecisionStatus;
  label: string;
  description: string;
}> = [
  {
    value: 'APPROVED',
    label: 'Approve Bid',
    description: 'Mark technically compliant for financial bid opening.',
  },
  {
    value: 'CONDITIONAL',
    label: 'Conditional Approval',
    description: 'Accept subject to post-award statutory verification.',
  },
  {
    value: 'CLARIFICATION',
    label: 'Request Clarification',
    description: 'Ask bidder to resolve missing or mismatched documents.',
  },
  {
    value: 'REJECTED',
    label: 'Reject Bid',
    description: 'Disqualify on mandatory eligibility non-compliance.',
  },
];

export const DecisionModal: React.FC = () => {
  const {
    decisionModalBidderId,
    closeDecisionModal,
    bidders,
    tenders,
    commitDecision,
  } = useWorkspace();

  const bidder = bidders.find((b) => b.id === decisionModalBidderId) ?? null;
  const tender = bidder ? tenders.find((t) => t.id === bidder.tender_id) ?? null : null;

  const [decision, setDecision] = useState<DecisionStatus>('CLARIFICATION');
  const [remarks, setRemarks] = useState('');
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (bidder) {
      const defaultDecision: DecisionStatus =
        bidder.risk_level === 'LOW'
          ? 'APPROVED'
          : bidder.risk_level === 'CRITICAL'
          ? 'REJECTED'
          : 'CLARIFICATION';
      setDecision(defaultDecision);
      setRemarks(bidder.decision_remarks || '');
      setConfirmOverride(false);
      setError('');
    }
  }, [bidder]);

  if (!bidder || !tender) return null;

  const isRiskyOverride =
    decision === 'APPROVED' &&
    (bidder.risk_level === 'HIGH' || bidder.risk_level === 'CRITICAL');
  const failedChecks = bidder.checks.filter((c) => c.status === 'FAIL');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (decision !== 'APPROVED' && remarks.trim().length < 10) {
      setError('Please enter at least 10 characters explaining your officer remark.');
      return;
    }
    if (isRiskyOverride && !confirmOverride) {
      setError('Please confirm the risk override acknowledgment before approving.');
      return;
    }
    setSubmitting(true);
    await commitDecision(bidder.id, decision, remarks);
    setSubmitting(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="decision-modal-title"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-lg max-w-xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2
              id="decision-modal-title"
              className="font-display font-semibold text-base text-[#0F172A]"
            >
              Record Officer Decision
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 font-mono">
              {tender.gem_bid_id}
            </p>
          </div>
          <button
            type="button"
            onClick={closeDecisionModal}
            aria-label="Close modal"
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
            <div>
              <p className="font-medium text-sm text-[#0F172A]">{bidder.company_name}</p>
              <p className="font-mono text-xs text-[#64748B] mt-0.5">
                {bidder.gstin} · PAN {bidder.pan}
              </p>
            </div>
            <div className="text-right">
              <div className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                {bidder.compliance_score} / 100
              </div>
              <RiskText level={bidder.risk_level} />
            </div>
          </div>

          {failedChecks.length > 0 && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-md px-4 py-3 space-y-1">
              <p className="text-xs font-semibold text-[#B91C1C]">
                {failedChecks.length} failed statutory check{failedChecks.length > 1 ? 's' : ''}
              </p>
              {failedChecks.map((chk) => (
                <p key={chk.id} className="text-xs text-[#7F1D1D]">
                  <span className="font-mono font-medium">{chk.check}:</span> {chk.reason}
                </p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {OPTIONS.map((opt) => {
              const selected = decision === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setDecision(opt.value);
                    setError('');
                  }}
                  className={`text-left p-3 rounded-md border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#1E3A8A] bg-[#EFF6FF]'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <p
                    className={`text-[13px] font-semibold ${
                      selected ? 'text-[#1E3A8A]' : 'text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="officer-remarks"
              className="block text-xs font-medium text-[#334155]"
            >
              Officer Remarks {decision !== 'APPROVED' ? '(required)' : '(optional)'}
            </label>
            <textarea
              id="officer-remarks"
              rows={3}
              value={remarks}
              onChange={(e) => {
                setRemarks(e.target.value);
                setError('');
              }}
              placeholder="Document reasoning, clause citations, or clarification deadline for the audit trail..."
              className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md bg-white text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>

          {isRiskyOverride && (
            <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#FDE68A] bg-[#FFFBEB] cursor-pointer">
              <input
                type="checkbox"
                checked={confirmOverride}
                onChange={(e) => {
                  setConfirmOverride(e.target.checked);
                  setError('');
                }}
                className="mt-0.5"
              />
              <span className="text-xs text-[#92400E] leading-relaxed flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  I acknowledge this bid carries a <strong>{bidder.risk_level}</strong>{' '}
                  compliance risk and authorize overriding automated flags. This decision
                  will be permanently chained to the SHA-256 audit log.
                </span>
              </span>
            </label>
          )}

          {error && (
            <p className="text-xs font-medium text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={closeDecisionModal}
              className="px-4 py-2 text-xs font-medium border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium bg-[#1E3A8A] hover:bg-[#1E40AF] text-white rounded-md disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Recording…' : 'Commit & Log Decision'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
