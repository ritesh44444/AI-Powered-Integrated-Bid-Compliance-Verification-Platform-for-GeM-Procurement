import React from 'react';
import { AlertTriangle, Check, Clock, Minus, X } from 'lucide-react';
import type { CheckStatus, DecisionStatus, RiskLevel } from '../types/compliance';

export const CheckStatusText: React.FC<{
  status: CheckStatus;
  compact?: boolean;
}> = ({ status, compact = false }) => {
  const styles: Record<CheckStatus, { color: string; label: string; icon: React.ReactNode }> = {
    PASS: {
      color: 'text-seal',
      label: 'Pass',
      icon: <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />,
    },
    FAIL: {
      color: 'text-stamp',
      label: 'Fail',
      icon: <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />,
    },
    NOT_APPLICABLE:{color:'text-muted',label:'N/A',icon:<Minus size={14}/>},
    MISSING: {
      color: 'text-ochre-ink',
      label: 'Missing',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />,
    },
    UNKNOWN: {
      color: 'text-muted',
      label: 'Unverified',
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

/** Stamp-style risk badge. Always carries text, never colour alone. */
export const RiskText: React.FC<{ level: RiskLevel }> = ({ level }) => {
  if (level === 'N/A') return <span className="text-xs text-muted whitespace-nowrap">No applicable checks</span>;
  const tone = level === 'LOW' ? 'text-seal' : level === 'MEDIUM' ? 'text-ochre-ink' : 'text-stamp';
  return <span data-risk={level} className={'risk-stamp ' + tone}>{level} risk</span>;
};

export const DecisionText: React.FC<{ status: DecisionStatus }> = ({ status }) => {
  const cfg: Record<DecisionStatus, { color: string; label: string; icon: React.ReactNode }> = {
    APPROVED: {
      color: 'text-seal',
      label: 'Qualified',
      icon: <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />,
    },
    CONDITIONAL: {
      color: 'text-ochre-ink',
      label: 'Conditional',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />,
    },
    CLARIFICATION: {
      color: 'text-ochre-ink',
      label: 'Clarification',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />,
    },
    REJECTED: {
      color: 'text-stamp',
      label: 'Disqualified',
      icon: <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />,
    },
    PENDING: {
      color: 'text-muted',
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
