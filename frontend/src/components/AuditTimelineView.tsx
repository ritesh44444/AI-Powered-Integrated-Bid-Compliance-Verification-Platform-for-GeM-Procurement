import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AuditEventType } from '../types/compliance';
import { formatDateTime, truncateHash } from '../utils/hash';

const EVENT_LABELS: Record<AuditEventType, string> = {
  TENDER_UPLOADED: 'Tender Upload',
  BID_UPLOADED: 'Bid Upload',
  VERIFICATION_RUN: 'Verification Run',
  MISMATCH_FLAGGED: 'Mismatch Flagged',
  OFFICER_DECISION: 'Officer Decision',
  CHECK:'Requirement check', ATTEMPT:'Verification attempt', RULES:'Confirmed rules', CREATED:'Created', ABORTED:'Aborted',
};

export const AuditTimelineView: React.FC = () => {
  const {
    audit,
    tenders,
    runIntegrityVerification,
    lastIntegrityResult,
    openEvidence,
    pushToast,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [eventFilter, setEventFilter] = useState<'ALL' | AuditEventType>('ALL');
  const [tenderFilter, setTenderFilter] = useState<string>('ALL');
  const [verifying, setVerifying] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const orderedRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...audit]
      .filter((r) => {
        if (eventFilter !== 'ALL' && r.event_type !== eventFilter) return false;
        if (tenderFilter !== 'ALL' && r.tender_id !== tenderFilter) return false;
        if (!q) return true;
        return (
          r.summary.toLowerCase().includes(q) ||
          r.actor.toLowerCase().includes(q) ||
          r.record_hash.toLowerCase().includes(q) ||
          (r.bidder_name?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.sequence - a.sequence);
  }, [audit, query, eventFilter, tenderFilter]);

  const handleVerify = async () => {
    setVerifying(true);
    await runIntegrityVerification();
    setVerifying(false);
  };

  const handleCopyHash = async (id: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(id);
      pushToast({ kind: 'info', title: 'SHA-256 hash copied to clipboard' });
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      pushToast({ kind: 'warning', title: 'Clipboard access unavailable in this browser' });
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(audit.map(item=>item.raw), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bidverify-audit-chain-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ kind: 'success', title: 'Exported audit chain JSON' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Hash-Linked Audit Timeline
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Tamper-evident chronological record where every event commits the preceding SHA-256 digest.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#CBD5E1] rounded-md bg-white hover:bg-[#F8FAFC] text-[#0F172A] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1E3A8A] hover:bg-[#1E40AF] text-white rounded-md disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{verifying ? 'Verifying…' : 'Verify Chain Integrity'}</span>
          </button>
        </div>
      </div>

      {lastIntegrityResult && (
        <div
          role="status"
          className={`flex items-center justify-between gap-4 px-4 py-3 rounded-md border text-[13px] ${
            lastIntegrityResult.valid
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {lastIntegrityResult.valid ? (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>
              {lastIntegrityResult.valid
                ? `All ${lastIntegrityResult.checkedCount} SHA-256 chain links verified intact with zero mismatches.`
                : `Audit integrity verification failed.`}
            </span>
          </div>
          <span className="font-mono text-xs tabular-nums whitespace-nowrap shrink-0 opacity-80">
            {formatDateTime(lastIntegrityResult.verifiedAt)}
          </span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search summary, actor, bidder, or hash"
            className="w-full pl-9 pr-3 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A]"
          />
        </div>

        <select
          aria-label="Filter by event type"
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value as 'ALL' | AuditEventType)}
          className="px-3 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A]"
        >
          <option value="ALL">All event types</option>
          {(Object.keys(EVENT_LABELS) as AuditEventType[]).map((key) => (
            <option key={key} value={key}>
              {EVENT_LABELS[key]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by tender"
          value={tenderFilter}
          onChange={(e) => setTenderFilter(e.target.value)}
          className="px-3 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A]"
        >
          <option value="ALL">All tenders</option>
          {tenders.map((t) => (
            <option key={t.id} value={t.id}>
              {t.gem_bid_id}
            </option>
          ))}
        </select>
      </div>

      {/* Timeline List */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
        {orderedRecords.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#0F172A]">No matching audit records</p>
            <p className="text-xs text-[#64748B] mt-1">
              Clear your filters to inspect the complete hash-linked history.
            </p>
          </div>
        ) : (
          orderedRecords.map((rec) => {
            const eventColor =
              rec.event_type === 'MISMATCH_FLAGGED'
                ? 'text-[#B91C1C]'
                : rec.event_type === 'OFFICER_DECISION'
                ? 'text-[#1E3A8A]'
                : 'text-[#334155]';

            return (
              <article key={rec.id} className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#64748B] tabular-nums">
                      #{String(rec.sequence).padStart(3, '0')}
                    </span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                    <span className={`font-semibold ${eventColor}`}>
                      {EVENT_LABELS[rec.event_type]}
                    </span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                    <span className="font-mono text-[#475569]">{rec.tender_label}</span>
                  </div>
                  <span className="font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                    {formatDateTime(rec.timestamp)}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="text-[14px] font-medium text-[#0F172A] leading-snug">
                    {rec.summary}
                  </p>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {rec.details}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                  <div className="text-[#64748B]">
                    Actor: <span className="font-medium text-[#334155]">{rec.actor}</span> ({rec.role})
                    {rec.bidder_id && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          onClick={() => openEvidence(rec.bidder_id!)}
                          className="text-[#1E3A8A] font-medium hover:underline cursor-pointer"
                        >
                          Inspect bidder
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#64748B]">
                    <span title={rec.previous_hash}>
                      prev: {truncateHash(rec.previous_hash, 6)}
                    </span>
                    <span aria-hidden="true">→</span>
                    <button
                      type="button"
                      onClick={() => handleCopyHash(rec.id, rec.record_hash)}
                      title={`Copy full hash: ${rec.record_hash}`}
                      className="inline-flex items-center gap-1 text-[#0F172A] hover:text-[#1E3A8A] cursor-pointer"
                    >
                      <span>{truncateHash(rec.record_hash, 6)}</span>
                      {copiedId === rec.id ? (
                        <Check className="w-3 h-3 text-[#15803D]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[#64748B]" />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
};
