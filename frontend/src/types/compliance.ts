import type { Rule, Check } from '../contracts'
export type CheckStatus = Check['status']

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'N/A';

export type DecisionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'CONDITIONAL'
  | 'CLARIFICATION'
  | 'REJECTED';

export type AuditEventType =
  | 'TENDER_UPLOADED'
  | 'BID_UPLOADED'
  | 'VERIFICATION_RUN'
  | 'MISMATCH_FLAGGED'
  | 'OFFICER_DECISION'
  | 'CHECK' | 'ATTEMPT' | 'CREATED' | 'RULES' | 'ABORTED';

export type DataSourceMode = 'api' | 'fallback';

export type NavView =
  | 'dashboard'
  | 'upload'
  | 'newTender'
  | 'comparison'
  | 'evidence'
  | 'approvals'
  | 'audit';

export interface VerificationCheck {
  raw: Check
  check: string
  status: CheckStatus
  reason: string
  extracted_value: string
  verified_value: string
  simulated: boolean
  id: string;
  label: string;
  weight: number;
  clause_ref: string;
  connector: string;
  document_name: string;
  page_number: number;
  extracted_snippet: string;
  verified_source_note: string;
  checked_at: string;
}

export interface Tender {
  id:string
  gem_bid_id:string
  title:string
  closing_date:string
  rules: Rule[]
  warnings:string[]
  confirmed:boolean
}

export interface BidderSubmission {
  id: string;
  tender_id: string;
  company_name: string;
  gstin: string;
  pan: string;
  bidder_id:string
  group:string
  revision:number
  coverage:number
  provisional:boolean
  rules_version:number
  compliance_score: number;
  risk_level: RiskLevel;
  decision_status: DecisionStatus;
  decision_remarks: string;
  decided_by: string | null;
  decided_at: string | null;

  checks: VerificationCheck[];
}

export interface AuditRecord {
  raw: unknown
  id: string;
  sequence: number;
  timestamp: string;
  actor: string;
  role: string;
  event_type: AuditEventType;
  tender_id: string;
  tender_label: string;
  bidder_id: string | null;
  bidder_name: string | null;
  summary: string;
  details: string;
  previous_hash: string;
  record_hash: string;
}

export interface IntegrityCheckResult {
  valid: boolean;
  checkedCount: number;
  brokenAtSequence: number | null;
  verifiedAt: string;
}

export interface WorkspaceSnapshot {
  tenders: Tender[];
  bidders: BidderSubmission[];
  audit: AuditRecord[];
  source: DataSourceMode;
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'warning' | 'error' | 'info';
  title: string;
  detail?: string;
}
