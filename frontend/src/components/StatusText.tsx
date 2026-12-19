import React from 'react';
import { AlertTriangle, Check, Clock, Minus, X } from 'lucide-react';
import type { CheckStatus, DecisionStatus, RiskLevel } from '../types/compliance';

export const CheckStatusText: React.FC<{
  status: CheckStatus;
  compact?: boolean;
}> = ({ status, compact = false }) => {
  const styles: Record<CheckStatus, { color: string; label: string; icon: React.ReactNode }> = {
    PASS: {
      color: 'text-[#15803D]',
      label: 'Pass',
      icon: <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />,
    },
    FAIL: {
      color: 'text-[#B91C1C]',
      label: 'Fail',
      icon: <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />,
    },
    NOT_APPLICABLE:{color:'text-slate-500',label:'N/A',icon:<Minus size={14}/>},
    MISSING: {
      color: 'text-[#B45309]',
      label: 'Missing',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />,
    },
    UNKNOWN: {
      color: 'text-[#475569]',
      label: 'Unknown',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />,
    },
  };
  const cfg = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1 font-medium whitespace-nowrap shrink-0 ${
        compact ? 'text-xs' : 'text-[13px]'
      } ${cfg.color}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const RiskText: React.FC<{ level: RiskLevel }> = ({ level }) => {
  const cfg: Record<RiskLevel, { color: string; label: string }> = {
    'N/A': {color:'text-slate-500',label:'No applicable checks'},
    LOW: { color: 'text-[#15803D]', label: 'Low risk' },
    MEDIUM: { color: 'text-[#B45309]', label: 'Medium risk' },
    HIGH: { color: 'text-[#B91C1C]', label: 'High risk' },
    CRITICAL: { color: 'text-[#7F1D1D] font-semibold', label: 'Critical risk' },
  };
  return (
    <span data-risk={level} className={`text-xs font-medium whitespace-nowrap shrink-0 ${cfg[level].color}`}>
      {cfg[level].label}
    </span>
  );
};

export const DecisionText: React.FC<{ status: DecisionStatus }> = ({ status }) => {
  const cfg: Record<DecisionStatus, { color: string; label: string; icon: React.ReactNode }> = {
    APPROVED: {
      color: 'text-[#15803D]',
      label: 'Approved',
      icon: <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />,
    },
    CONDITIONAL: {
      color: 'text-[#B45309]',
      label: 'Conditional',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />,
    },
    CLARIFICATION: {
      color: 'text-[#B45309]',
      label: 'Clarification',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />,
    },
    REJECTED: {
      color: 'text-[#B91C1C]',
      label: 'Rejected',
      icon: <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />,
    },
    PENDING: {
      color: 'text-[#475569]',
      label: 'Pending review',
      icon: <Minus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />,
    },
  };
  const item = cfg[status];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${item.color}`}>
      {item.icon}
      <span>{item.label}</span>
    </span>
  );
};
