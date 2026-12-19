import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Search } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { RiskLevel } from '../types/compliance';
import { formatINRCompact } from '../utils/hash';
import { CheckStatusText, DecisionText, RiskText } from './StatusText';

type SortKey = 'score' | 'bid_value' | 'fails' | 'name';

const CHECK_COLUMNS = [
  'GSTN',
  'PAN_MCA21',
  'UDYAM',
  'EPFO',
  'ESIC',
  'DIGILOCKER',
  'DEBARMENT',
  'LOCAL_CONTENT',
  'OEM',
];

const SHORT_HEADERS: Record<string, string> = {
  GSTN: 'GSTN',
  PAN_MCA21: 'PAN/MCA',
  UDYAM: 'Udyam',
  EPFO: 'EPFO',
  ESIC: 'ESIC',
  DIGILOCKER: 'DigiLkr',
  DEBARMENT: 'Debar',
  LOCAL_CONTENT: 'Local %',
  OEM: 'OEM',
};

export const ComparisonView: React.FC = () => {
  const {
    tenders,
    activeTender,
    activeTenderId,
    setActiveTenderId,
    activeTenderBidders,
    openEvidence,
    openDecisionModal,
    setActiveView,
  } = useWorkspace();

  const columns=CHECK_COLUMNS.filter(key=>activeTenderBidders.some(b=>b.checks.some(c=>c.check===key)))
  const [query, setQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<'ALL' | RiskLevel>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('score');
  const [sortAsc, setSortAsc] = useState(false);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortAsc((prev) => !prev);
    else {
      setSortBy(key);
      setSortAsc(key === 'name' || key === 'bid_value');
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = activeTenderBidders.filter((b) => {
      if (riskFilter !== 'ALL' && b.risk_level !== riskFilter) return false;
      if (!q) return true;
      return (
        b.company_name.toLowerCase().includes(q) ||
        b.gstin.toLowerCase().includes(q) ||
        b.pan.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortBy === 'score') diff = a.compliance_score - b.compliance_score;
      else if (sortBy === 'bid_value') diff = a.coverage - b.coverage;
      else if (sortBy === 'fails') {
        const aFails = a.checks.filter((c) => c.status === 'FAIL').length;
        const bFails = b.checks.filter((c) => c.status === 'FAIL').length;
        diff = aFails - bFails;
      } else {
        diff = a.company_name.localeCompare(b.company_name);
      }
      return sortAsc ? diff : -diff;
    });
  }, [activeTenderBidders, query, riskFilter, sortBy, sortAsc]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Bidder comparison
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Select a check to inspect its source and verification result.
          </p>
        </div>

        <div className="w-full lg:w-80 shrink-0">
          <label htmlFor="tender-select" className="block text-xs font-medium text-[#64748B] mb-1">
            Active Tender
          </label>
          <select
            id="tender-select"
            value={activeTenderId}
            onChange={(e) => setActiveTenderId(e.target.value)}
            className="w-full px-3 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A]"
          >
            {tenders.map((t) => (
              <option key={t.id} value={t.id}>
                {t.gem_bid_id} — {t.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeTender && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569] border-b border-[#E2E8F0] pb-4">
          <span className="font-medium text-[#0F172A]">{activeTender.title}</span>
          <span aria-hidden="true">·</span>
          <span>{activeTender.closing_date}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {activeTender.rules.length} requirements
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {activeTenderBidders.length} bidder{activeTenderBidders.length === 1 ? '' : 's'}
          </span>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative w-full md:max-w-xs">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by bidder name, GSTIN, PAN"
            className="w-full pl-9 pr-3 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8]"
          />
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md overflow-x-auto max-w-full"
          role="group"
          aria-label="Filter by risk level"
        >
          {(['ALL', 'LOW', 'MEDIUM', 'HIGH'] as const).map((level) => {
            const active = riskFilter === level;
            const label = level === 'ALL' ? 'All Risks' : level.charAt(0) + level.slice(1).toLowerCase();
            return (
              <button
                key={level}
                type="button"
                onClick={() => setRiskFilter(level)}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Comparison Matrix */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {rows.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-[#0F172A]">
              No bidder submissions match these filters
            </p>
            <p className="text-xs text-[#64748B]">
              Clear the search or risk filter, or upload a new bidder packet for this tender.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setRiskFilter('ALL');
                }}
                className="px-3.5 py-2 text-xs font-medium border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Clear filters
              </button>
              <button
                type="button"
                onClick={() => setActiveView('upload')}
                className="px-3.5 py-2 text-xs font-medium bg-[#1E3A8A] text-white rounded-md hover:bg-[#1E40AF] cursor-pointer"
              >
                Upload Bidder Packet
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="matrix w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
                    >
                      <span>Bidder</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('score')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
                    >
                      <span>Score</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">Risk</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('bid_value')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
                    >
                      <span>Coverage</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  {columns.map((col) => (
                    <th key={col} className="py-3 px-2.5 text-center whitespace-nowrap font-mono text-[11px]">
                      {SHORT_HEADERS[col]}
                    </th>
                  ))}
                  <th className="py-3 px-3 whitespace-nowrap">Decision</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {rows.map((bidder) => (
                  <tr key={bidder.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => openEvidence(bidder.id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-medium text-[13.5px] text-[#0F172A] group-hover:text-[#1E3A8A] leading-snug">
                          {bidder.company_name}
                        </div>
                        <div className="font-mono text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                          {bidder.gstin} · v{bidder.rules_version} · {bidder.id.slice(0,6)}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-[14px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {bidder.compliance_score}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <RiskText level={bidder.risk_level} />
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-[13px] text-[#334155] tabular-nums whitespace-nowrap">
                      {bidder.coverage}%
                    </td>
                    {columns.map((col) => {
                      const check = bidder.checks.find((c) => c.check === col);
                      return (
                        <td key={col} className="py-3.5 px-2.5 text-center whitespace-nowrap">
                          {check ? (
                            <button
                              type="button"
                              onClick={() => openEvidence(bidder.id, check.check)}
                              aria-label={bidder.company_name+' · '+check.label+' · '+check.status}
                              data-check={check.status}
                              title={check.label+' · '+check.status+' · '+check.reason}
                              className="px-1.5 py-1 rounded hover:bg-[#E2E8F0]/60 transition-colors cursor-pointer"
                            >
                              <CheckStatusText status={check.status} compact />
                            </button>
                          ) : (
                            <span className="text-xs text-[#94A3B8]">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <DecisionText status={bidder.decision_status} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => bidder.decision_status==='PENDING'?openDecisionModal(bidder.id):openEvidence(bidder.id)}
                        className="outline-action"
                      >
                        {bidder.decision_status==="PENDING"?"Review":"View"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="matrix-key">
        {(['PASS','FAIL','MISSING','UNKNOWN','NOT_APPLICABLE'] as const).map(status=>
          <CheckStatusText key={status} status={status} compact/>)}
      </div>
    </div>
  );
};
