import {
  buildInitialAuditChain,
  DEFAULT_REQUIREMENTS,
  INITIAL_BIDDERS,
  INITIAL_TENDERS,
} from '../data/fixtures';
import type {
  AgreedCheckPayload,
  AuditRecord,
  BidderSubmission,
  DataSourceMode,
  DecisionStatus,
  Tender,
  VerificationCheck,
  WorkspaceSnapshot,
} from '../types/compliance';
import { createLinkedAuditRecord } from '../utils/hash';
import { calculateComplianceScore, classifyRiskLevel } from '../utils/scoring';

const STORAGE_KEY = 'gem_comply_workspace_v1';
const API_URL_KEY = 'gem_comply_api_base_url';

export function getConfiguredApiBaseUrl(): string {
  const stored =
    typeof window !== 'undefined' ? window.localStorage.getItem(API_URL_KEY) : null;
  if (stored !== null && stored.trim().length > 0) {
    return stored.trim().replace(/\/+$/, '');
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  return typeof envUrl === 'string' ? envUrl.trim().replace(/\/+$/, '') : '';
}

export function saveConfiguredApiBaseUrl(url: string): void {
  if (typeof window === 'undefined') return;
  const cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned) {
    window.localStorage.removeItem(API_URL_KEY);
  } else {
    window.localStorage.setItem(API_URL_KEY, cleaned);
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 2800
): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(id);
  }
}

function readLocalSnapshot(): Omit<WorkspaceSnapshot, 'source'> | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Omit<WorkspaceSnapshot, 'source'>;
    if (!Array.isArray(parsed.tenders) || !Array.isArray(parsed.bidders)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLocalSnapshot(
  tenders: Tender[],
  bidders: BidderSubmission[],
  audit: AuditRecord[]
): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ tenders, bidders, audit })
    );
  } catch {
    // Ignore storage quota errors in restricted iframe sessions
  }
}

export async function resetLocalSnapshot(): Promise<WorkspaceSnapshot> {
  window.localStorage.removeItem(STORAGE_KEY);
  const audit = await buildInitialAuditChain();
  const snapshot: WorkspaceSnapshot = {
    tenders: INITIAL_TENDERS,
    bidders: INITIAL_BIDDERS,
    audit,
    source: 'fallback',
  };
  writeLocalSnapshot(snapshot.tenders, snapshot.bidders, snapshot.audit);
  return snapshot;
}

export async function testBackendHealth(
  baseUrl: string
): Promise<{ ok: boolean; message: string }> {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (!cleaned) {
    return { ok: false, message: 'No backend URL configured.' };
  }
  try {
    const res = await fetchWithTimeout(`${cleaned}/api/health`, {}, 2500);
    if (res.ok) {
      return { ok: true, message: `Connected to FastAPI backend (${res.status} OK).` };
    }
    return {
      ok: false,
      message: `Server responded with HTTP ${res.status}. Verify /api/health endpoint.`,
    };
  } catch {
    return {
      ok: false,
      message: 'Could not reach backend URL (offline or CORS blocked). Using fallback mode.',
    };
  }
}

export async function loadWorkspace(): Promise<WorkspaceSnapshot> {
  const baseUrl = getConfiguredApiBaseUrl();
  if (baseUrl) {
    try {
      const [tendersRes, biddersRes, auditRes] = await Promise.all([
        fetchWithTimeout(`${baseUrl}/api/tenders`),
        fetchWithTimeout(`${baseUrl}/api/bidders`),
        fetchWithTimeout(`${baseUrl}/api/audit`),
      ]);
      if (tendersRes.ok && biddersRes.ok) {
        const tenders = (await tendersRes.json()) as Tender[];
        const bidders = (await biddersRes.json()) as BidderSubmission[];
        const audit = auditRes.ok ? ((await auditRes.json()) as AuditRecord[]) : [];
        return { tenders, bidders, audit, source: 'api' };
      }
    } catch {
      // Seamless fallback to local sample data when FastAPI is unavailable
    }
  }

  const cached = readLocalSnapshot();
  if (cached && cached.audit.length > 0) {
    return { ...cached, source: 'fallback' };
  }

  const audit = await buildInitialAuditChain();
  const initial: WorkspaceSnapshot = {
    tenders: INITIAL_TENDERS,
    bidders: INITIAL_BIDDERS,
    audit,
    source: 'fallback',
  };
  writeLocalSnapshot(initial.tenders, initial.bidders, initial.audit);
  return initial;
}

export interface CreateTenderInput {
  gem_bid_id: string;
  title: string;
  department: string;
  ministry: string;
  category: string;
  estimated_value_inr: number;
  closing_date: string;
  document_name: string;
  weights: Record<string, number>;
}

export async function submitTenderUpload(
  input: CreateTenderInput,
  currentAudit: AuditRecord[],
  mode: DataSourceMode
): Promise<{ tender: Tender; auditEntry: AuditRecord; source: DataSourceMode }> {
  const baseUrl = getConfiguredApiBaseUrl();
  if (mode === 'api' && baseUrl) {
    try {
      const res = await fetchWithTimeout(
        `${baseUrl}/api/tenders`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        4000
      );
      if (res.ok) {
        const data = (await res.json()) as { tender: Tender; auditEntry: AuditRecord };
        return { ...data, source: 'api' };
      }
    } catch {
      // Fall through to local simulation
    }
  }

  const requirements = DEFAULT_REQUIREMENTS.map((req) => ({
    ...req,
    weight: input.weights[req.code] ?? req.weight,
  }));

  const tender: Tender = {
    id: `tnd-${Date.now()}`,
    gem_bid_id: input.gem_bid_id.trim(),
    title: input.title.trim(),
    department: input.department.trim(),
    ministry: input.ministry.trim() || 'Ministry of Petroleum & Natural Gas',
    category: input.category.trim() || 'Goods & Services',
    estimated_value_inr: input.estimated_value_inr,
    closing_date: input.closing_date,
    document_name: input.document_name || 'Uploaded_Tender_ATC.pdf',
    status: 'EVALUATING',
    requirements,
    created_at: new Date().toISOString(),
  };

  const prevHash = currentAudit.length
    ? [...currentAudit].sort((a, b) => a.sequence - b.sequence)[currentAudit.length - 1]
        .record_hash
    : '0'.repeat(64);
  const nextSeq = currentAudit.length
    ? Math.max(...currentAudit.map((a) => a.sequence)) + 1
    : 1;

  const auditEntry = await createLinkedAuditRecord({
    id: `aud-${Date.now()}`,
    sequence: nextSeq,
    timestamp: new Date().toISOString(),
    actor: 'R. Menon',
    role: 'Procurement Officer',
    event_type: 'TENDER_UPLOADED',
    tender_id: tender.id,
    tender_label: tender.gem_bid_id,
    bidder_id: null,
    bidder_name: null,
    summary: `Uploaded tender ${tender.gem_bid_id} with ${requirements.length} compliance clauses`,
    details: `Parsed ${tender.document_name} and saved weighted eligibility matrix.`,
    previous_hash: prevHash,
  });

  return { tender, auditEntry, source: 'fallback' };
}

export interface CreateBidderInput {
  tender: Tender;
  company_name: string;
  gstin: string;
  pan: string;
  udyam_number: string;
  bid_value_inr: number;
  mii_percent: number;
  mse_exempt: boolean;
  emd_paid: boolean;
  document_names: string[];
  simulate_mismatch: boolean;
  ocr_method: 'PyMuPDF' | 'Tesseract OCR';
}

export async function submitBidderUpload(
  input: CreateBidderInput,
  currentAudit: AuditRecord[],
  mode: DataSourceMode
): Promise<{
  bidder: BidderSubmission;
  auditEntries: AuditRecord[];
  source: DataSourceMode;
}> {
  const baseUrl = getConfiguredApiBaseUrl();
  if (mode === 'api' && baseUrl) {
    try {
      const res = await fetchWithTimeout(
        `${baseUrl}/api/tenders/${input.tender.id}/bidders`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        5000
      );
      if (res.ok) {
        const data = (await res.json()) as {
          bidder: BidderSubmission;
          auditEntries: AuditRecord[];
        };
        return { ...data, source: 'api' };
      }
    } catch {
      // Fall through to local simulation
    }
  }

  const now = new Date().toISOString();
  const bidderId = `bid-${Date.now()}`;
  const docName = input.document_names[0] || 'Bidder_Statutory_Packet.pdf';
  const miiClass: BidderSubmission['mii_class'] =
    input.mii_percent >= 50
      ? 'Class-I'
      : input.mii_percent >= 20
      ? 'Class-II'
      : 'Non-Local';

  const weightFor = (code: string, fallback: number) =>
    input.tender.requirements.find((r) => r.code === code)?.weight ?? fallback;

  const clauseFor = (code: string, fallback: string) =>
    input.tender.requirements.find((r) => r.code === code)?.clause_ref ?? fallback;

  const gstMismatch = input.simulate_mismatch;
  const miiFail = input.mii_percent < 20;
  const miiWarn = input.mii_percent >= 20 && input.mii_percent < 50;
  const emdPass = input.mse_exempt && input.udyam_number.trim().length > 0
    ? true
    : input.emd_paid;

  const agreedPayloads: Array<{
    payload: AgreedCheckPayload;
    label: string;
    connector: string;
    page: number;
    snippet: string;
    note: string;
  }> = [
    {
      payload: {
        check: 'GSTN',
        status: gstMismatch ? 'FAIL' : 'PASS',
        reason: gstMismatch
          ? 'Company name mismatch'
          : 'GSTIN legal entity name and active filing status verified.',
        extracted_value: input.company_name.trim(),
        verified_value: gstMismatch
          ? `${input.company_name.trim().split(' ')[0]} Industries`
          : input.company_name.trim(),
        simulated: true,
      },
      label: 'GSTN Registration',
      connector: 'GSTN Verification Connector',
      page: 1,
      snippet: `Legal Name: ${input.company_name.trim()} | GSTIN: ${input.gstin.trim()} | Filing Status: Active`,
      note: gstMismatch
        ? 'Mock GSTN registry returned a legal entity name differing from the uploaded document.'
        : 'Mock GSTN registry matched entity name and active status.',
    },
    {
      payload: {
        check: 'PAN_MCA21',
        status: 'PASS',
        reason: 'PAN aligns with active corporate registry entry.',
        extracted_value: `${input.pan.trim().toUpperCase()} · Active`,
        verified_value: `${input.pan.trim().toUpperCase()} · Active`,
        simulated: true,
      },
      label: 'PAN & MCA21 Filing',
      connector: 'PAN / MCA21 Connector',
      page: 3,
      snippet: `Corporate PAN: ${input.pan.trim().toUpperCase()} | Status: Active`,
      note: 'Mock PAN/MCA21 connector confirmed incorporation validity.',
    },
    {
      payload: {
        check: 'UDYAM',
        status: input.udyam_number.trim()
          ? gstMismatch
            ? 'WARN'
            : 'PASS'
          : input.mse_exempt
          ? 'FAIL'
          : 'PASS',
        reason: input.udyam_number.trim()
          ? gstMismatch
            ? 'Trade name differs slightly from bidder cover sheet.'
            : 'Valid Udyam MSME registration confirmed.'
          : input.mse_exempt
          ? 'MSE exemption claimed without a valid Udyam registration number.'
          : 'Non-MSE bidder; no exemption claimed.',
        extracted_value: input.udyam_number.trim() || (input.mse_exempt ? 'Missing Udyam ID' : 'Non-MSE'),
        verified_value: input.udyam_number.trim() || (input.mse_exempt ? 'Not Registered' : 'Non-MSE (Verified)'),
        simulated: true,
      },
      label: 'Udyam / MSME Status',
      connector: 'Udyam Registry Connector',
      page: 5,
      snippet: `Udyam Registration: ${input.udyam_number.trim() || 'Not Declared'}`,
      note: 'Evaluated against mock Udyam enterprise registry.',
    },
    {
      payload: {
        check: 'EPFO',
        status: gstMismatch ? 'WARN' : 'PASS',
        reason: gstMismatch
          ? 'Most recent ECR challan is 104 days old (exceeds 90-day ATC window).'
          : 'Latest ECR remittance confirmed within the last 30 days.',
        extracted_value: gstMismatch ? 'Last Paid Aug 2026' : 'Paid Nov 2026',
        verified_value: gstMismatch ? 'Required within 90 days' : 'Paid Nov 2026',
        simulated: true,
      },
      label: 'EPFO Compliance',
      connector: 'EPFO ECR Connector',
      page: 7,
      snippet: `EPFO Compliance Status: ${gstMismatch ? 'Aug 2026 ECR attached' : 'Nov 2026 ECR confirmed'}`,
      note: 'Mock EPFO connector checked wage remittance date.',
    },
    {
      payload: {
        check: 'ESIC',
        status: 'PASS',
        reason: 'Employer ESIC registration active.',
        extracted_value: 'Active & Compliant',
        verified_value: 'Active & Compliant',
        simulated: true,
      },
      label: 'ESIC Compliance',
      connector: 'ESIC Employer Connector',
      page: 8,
      snippet: 'ESIC Employer Code verified active with no pending notices.',
      note: 'Mock ESIC portal check passed.',
    },
    {
      payload: {
        check: 'DIGILOCKER',
        status: input.ocr_method === 'Tesseract OCR' ? 'PENDING' : 'PASS',
        reason:
          input.ocr_method === 'Tesseract OCR'
            ? 'Scanned document submitted; DigiLocker URI not embedded.'
            : 'Digital issuer signature verified via DigiLocker URI.',
        extracted_value:
          input.ocr_method === 'Tesseract OCR' ? 'Not Provided (Scanned)' : 'URI Verified',
        verified_value:
          input.ocr_method === 'Tesseract OCR' ? 'Optional Issuer URI' : 'URI Verified',
        simulated: true,
      },
      label: 'DigiLocker Attestation',
      connector: 'DigiLocker Issuer API',
      page: 9,
      snippet:
        input.ocr_method === 'Tesseract OCR'
          ? 'OCR extraction completed; no embedded DigiLocker QR code.'
          : 'DigiLocker issuer hash verified against submitted PDF.',
      note: 'Optional verification layer.',
    },
    {
      payload: {
        check: 'MII_CONTENT',
        status: miiFail ? 'FAIL' : miiWarn ? 'WARN' : 'PASS',
        reason: miiFail
          ? `Non-local supplier (${input.mii_percent}%) below 20% Class-II floor.`
          : miiWarn
          ? `Class-II Local Supplier (${input.mii_percent}%) — below Class-I preference.`
          : `Class-I Local Supplier (${input.mii_percent}%) meets domestic threshold.`,
        extracted_value: `${input.mii_percent}% Local Content (${miiClass})`,
        verified_value: miiFail
          ? 'Minimum 20% Required'
          : miiWarn
          ? '50% Required for Class-I'
          : `${input.mii_percent}% Local Content (${miiClass})`,
        simulated: true,
      },
      label: 'Make in India Content',
      connector: 'MII Policy Rule Engine',
      page: 10,
      snippet: `PPP-MII Local Content Declaration: ${input.mii_percent}% (${miiClass}).`,
      note: 'Evaluated against PPP-MII Order local content thresholds.',
    },
    {
      payload: {
        check: 'EMD',
        status: emdPass ? 'PASS' : 'FAIL',
        reason: emdPass
          ? input.mse_exempt
            ? 'EMD exemption backed by Udyam registration.'
            : 'e-Bank Guarantee verified against bid security clause.'
          : 'Missing valid EMD deposit or Udyam exemption certificate.',
        extracted_value: input.mse_exempt
          ? 'Exempt (MSE Udyam)'
          : input.emd_paid
          ? 'e-BG Submitted'
          : 'Missing Proof',
        verified_value: emdPass
          ? input.mse_exempt
            ? 'Exempt (MSE Udyam)'
            : 'e-BG Verified'
          : 'Deposit or Valid MSE Exemption Required',
        simulated: true,
      },
      label: 'EMD / Bid Security',
      connector: 'Bid Security Rule Check',
      page: 11,
      snippet: `EMD Declaration: ${
        input.mse_exempt
          ? 'MSE Exemption Claimed'
          : input.emd_paid
          ? 'Bank Guarantee Attached'
          : 'No Instrument Found'
      }`,
      note: 'Cross-checked against tender bid security rules.',
    },
  ];

  const checks: VerificationCheck[] = agreedPayloads.map((item, index) => ({
    ...item.payload,
    id: `chk-${bidderId}-${index}`,
    label: item.label,
    weight: weightFor(item.payload.check, 10),
    clause_ref: clauseFor(item.payload.check, 'ATC'),
    connector: item.connector,
    document_name: docName,
    page_number: item.page,
    extracted_snippet: item.snippet,
    verified_source_note: item.note,
    checked_at: now,
  }));

  const compliance_score = calculateComplianceScore(checks);
  const risk_level = classifyRiskLevel(compliance_score, checks);

  const bidder: BidderSubmission = {
    id: bidderId,
    tender_id: input.tender.id,
    company_name: input.company_name.trim(),
    gstin: input.gstin.trim().toUpperCase(),
    pan: input.pan.trim().toUpperCase(),
    udyam_number: input.udyam_number.trim() || null,
    bid_value_inr: input.bid_value_inr,
    mii_class: miiClass,
    mii_percent: input.mii_percent,
    mse_exempt: input.mse_exempt,
    emd_status: input.mse_exempt
      ? 'EXEMPT_MSE'
      : input.emd_paid
      ? 'PAID_BG'
      : 'MISSING',
    submitted_at: now,
    compliance_score,
    risk_level,
    decision_status: 'PENDING',
    decision_remarks: '',
    decided_by: null,
    decided_at: null,
    documents: (input.document_names.length > 0
      ? input.document_names
      : [docName]
    ).map((name, idx) => ({
      id: `doc-${bidderId}-${idx}`,
      name,
      type: idx === 0 ? 'Statutory Bundle' : 'Supporting Certificate',
      size_kb: 820 + idx * 340,
      pages: 8 + idx * 4,
      ocr_method: input.ocr_method,
      uploaded_at: now,
    })),
    checks,
  };

  const orderedAudit = [...currentAudit].sort((a, b) => a.sequence - b.sequence);
  let prevHash = orderedAudit.length
    ? orderedAudit[orderedAudit.length - 1].record_hash
    : '0'.repeat(64);
  let seq = orderedAudit.length ? orderedAudit[orderedAudit.length - 1].sequence + 1 : 1;

  const uploadAudit = await createLinkedAuditRecord({
    id: `aud-${Date.now()}-1`,
    sequence: seq,
    timestamp: now,
    actor: 'Compliance Engine',
    role: 'Automated Pipeline',
    event_type: 'VERIFICATION_RUN',
    tender_id: input.tender.id,
    tender_label: input.tender.gem_bid_id,
    bidder_id: bidder.id,
    bidder_name: bidder.company_name,
    summary: `Verified ${bidder.company_name} — Score ${compliance_score}/100 (${risk_level} risk)`,
    details: `Executed 8 statutory checks via ${input.ocr_method} + mock government connectors.`,
    previous_hash: prevHash,
  });

  const auditEntries: AuditRecord[] = [uploadAudit];
  prevHash = uploadAudit.record_hash;
  seq += 1;

  const failed = checks.filter((c) => c.status === 'FAIL');
  if (failed.length > 0) {
    const mismatchAudit = await createLinkedAuditRecord({
      id: `aud-${Date.now()}-2`,
      sequence: seq,
      timestamp: now,
      actor: 'Compliance Engine',
      role: 'Automated Pipeline',
      event_type: 'MISMATCH_FLAGGED',
      tender_id: input.tender.id,
      tender_label: input.tender.gem_bid_id,
      bidder_id: bidder.id,
      bidder_name: bidder.company_name,
      summary: `Flagged ${failed.length} failed check${failed.length > 1 ? 's' : ''}: ${failed
        .map((c) => c.check)
        .join(', ')}`,
      details: failed.map((c) => `${c.check}: ${c.reason}`).join(' | '),
      previous_hash: prevHash,
    });
    auditEntries.push(mismatchAudit);
  }

  return { bidder, auditEntries, source: 'fallback' };
}

export async function submitOfficerDecision(
  bidder: BidderSubmission,
  tender: Tender,
  decision: DecisionStatus,
  remarks: string,
  actorName: string,
  currentAudit: AuditRecord[],
  mode: DataSourceMode
): Promise<{
  updatedBidder: BidderSubmission;
  auditEntry: AuditRecord;
  source: DataSourceMode;
}> {
  const baseUrl = getConfiguredApiBaseUrl();
  if (mode === 'api' && baseUrl) {
    try {
      const res = await fetchWithTimeout(
        `${baseUrl}/api/bidders/${bidder.id}/decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, remarks, actor: actorName }),
        },
        4000
      );
      if (res.ok) {
        const data = (await res.json()) as {
          updatedBidder: BidderSubmission;
          auditEntry: AuditRecord;
        };
        return { ...data, source: 'api' };
      }
    } catch {
      // Fall through to local update
    }
  }

  const now = new Date().toISOString();
  const updatedBidder: BidderSubmission = {
    ...bidder,
    decision_status: decision,
    decision_remarks: remarks.trim(),
    decided_by: `${actorName} (Procurement Officer)`,
    decided_at: now,
  };

  const orderedAudit = [...currentAudit].sort((a, b) => a.sequence - b.sequence);
  const prevHash = orderedAudit.length
    ? orderedAudit[orderedAudit.length - 1].record_hash
    : '0'.repeat(64);
  const nextSeq = orderedAudit.length
    ? orderedAudit[orderedAudit.length - 1].sequence + 1
    : 1;

  const decisionLabel: Record<DecisionStatus, string> = {
    APPROVED: 'Approved technical bid',
    CONDITIONAL: 'Conditionally approved technical bid',
    CLARIFICATION: 'Requested clarification from bidder',
    REJECTED: 'Rejected technical bid',
    PENDING: 'Reset decision to pending',
  };

  const auditEntry = await createLinkedAuditRecord({
    id: `aud-${Date.now()}`,
    sequence: nextSeq,
    timestamp: now,
    actor: actorName,
    role: 'Procurement Officer',
    event_type: 'OFFICER_DECISION',
    tender_id: tender.id,
    tender_label: tender.gem_bid_id,
    bidder_id: bidder.id,
    bidder_name: bidder.company_name,
    summary: `${decisionLabel[decision]} — ${bidder.company_name}`,
    details: remarks.trim() || `Officer committed ${decision} at score ${bidder.compliance_score}/100.`,
    previous_hash: prevHash,
  });

  return { updatedBidder, auditEntry, source: 'fallback' };
}
