export type CheckCode =
  | 'GSTN'
  | 'UDYAM'
  | 'PAN_MCA21'
  | 'EPFO'
  | 'ESIC'
  | 'DIGILOCKER'
  | 'MII_CONTENT'
  | 'EMD';

export type CheckStatus = 'PASS' | 'FAIL' | 'WARN' | 'PENDING';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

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
  | 'CHAIN_VERIFIED';

export type DataSourceMode = 'api' | 'fallback';

export type NavView =
  | 'dashboard'
  | 'upload'
  | 'comparison'
  | 'evidence'
  | 'approvals'
  | 'audit'
  | 'deck';

/**
 * Agreed cross-team verification contract shared by Member 2 (OCR/Connectors),
 * Member 1 (FastAPI Compliance Engine), and Member 3 (Frontend).
 */
export interface AgreedCheckPayload {
  check: CheckCode | string;
  status: CheckStatus;
  reason: string;
  extracted_value: string;
  verified_value: string;
  simulated: boolean;
}

export interface VerificationCheck extends AgreedCheckPayload {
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

export interface EligibilityRequirement {
  code: CheckCode;
  label: string;
  weight: number;
  mandatory: boolean;
  clause_ref: string;
  description: string;
}

export interface Tender {
  id: string;
  gem_bid_id: string;
  title: string;
  department: string;
  ministry: string;
  category: string;
  estimated_value_inr: number;
  closing_date: string;
  document_name: string;
  status: 'EVALUATING' | 'UNDER_REVIEW' | 'COMPLETED';
  requirements: EligibilityRequirement[];
  created_at: string;
}

export interface UploadedDocumentMeta {
  id: string;
  name: string;
  type: string;
  size_kb: number;
  pages: number;
  ocr_method: 'PyMuPDF' | 'Tesseract OCR';
  uploaded_at: string;
}

export interface BidderSubmission {
  id: string;
  tender_id: string;
  company_name: string;
  gstin: string;
  pan: string;
  udyam_number: string | null;
  bid_value_inr: number;
  mii_class: 'Class-I' | 'Class-II' | 'Non-Local';
  mii_percent: number;
  mse_exempt: boolean;
  emd_status: 'EXEMPT_MSE' | 'PAID_BG' | 'PAID_ONLINE' | 'MISSING';
  submitted_at: string;
  compliance_score: number;
  risk_level: RiskLevel;
  decision_status: DecisionStatus;
  decision_remarks: string;
  decided_by: string | null;
  decided_at: string | null;
  documents: UploadedDocumentMeta[];
  checks: VerificationCheck[];
}

export interface AuditRecord {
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
