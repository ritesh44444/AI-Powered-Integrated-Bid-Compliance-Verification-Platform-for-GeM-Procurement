import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getConfiguredApiBaseUrl,
  loadWorkspace,
  resetLocalSnapshot,
  saveConfiguredApiBaseUrl,
  submitBidderUpload,
  submitOfficerDecision,
  submitTenderUpload,
  writeLocalSnapshot,
  type CreateBidderInput,
  type CreateTenderInput,
} from '../services/complianceApi';
import type {
  AuditRecord,
  BidderSubmission,
  DataSourceMode,
  DecisionStatus,
  IntegrityCheckResult,
  NavView,
  Tender,
  ToastMessage,
} from '../types/compliance';
import { verifyAuditChain } from '../utils/hash';

interface WorkspaceContextValue {
  loading: boolean;
  dataSource: DataSourceMode;
  apiBaseUrl: string;
  activeView: NavView;
  setActiveView: (view: NavView) => void;
  tenders: Tender[];
  bidders: BidderSubmission[];
  audit: AuditRecord[];
  activeTenderId: string;
  setActiveTenderId: (id: string) => void;
  activeTender: Tender | null;
  activeTenderBidders: BidderSubmission[];
  selectedBidderId: string;
  setSelectedBidderId: (id: string) => void;
  selectedBidder: BidderSubmission | null;
  selectedCheckCode: string;
  setSelectedCheckCode: (code: string) => void;
  openEvidence: (bidderId: string, checkCode?: string) => void;
  openComparison: (tenderId: string) => void;
  decisionModalBidderId: string | null;
  openDecisionModal: (bidderId: string) => void;
  closeDecisionModal: () => void;
  backendModalOpen: boolean;
  setBackendModalOpen: (open: boolean) => void;
  updateApiBaseUrl: (url: string) => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  createTender: (input: CreateTenderInput) => Promise<Tender>;
  createBidder: (input: CreateBidderInput) => Promise<BidderSubmission>;
  commitDecision: (
    bidderId: string,
    decision: DecisionStatus,
    remarks: string
  ) => Promise<void>;
  runIntegrityVerification: () => Promise<IntegrityCheckResult>;
  lastIntegrityResult: IntegrityCheckResult | null;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  pendingReviewCount: number;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<DataSourceMode>('fallback');
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(() => getConfiguredApiBaseUrl());
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [bidders, setBidders] = useState<BidderSubmission[]>([]);
  const [audit, setAudit] = useState<AuditRecord[]>([]);
  const [activeTenderId, setActiveTenderId] = useState<string>('tnd-001');
  const [selectedBidderId, setSelectedBidderId] = useState<string>('bid-102');
  const [selectedCheckCode, setSelectedCheckCode] = useState<string>('GSTN');
  const [decisionModalBidderId, setDecisionModalBidderId] = useState<string | null>(null);
  const [backendModalOpen, setBackendModalOpen] = useState(false);
  const [lastIntegrityResult, setLastIntegrityResult] =
    useState<IntegrityCheckResult | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast]
  );

  const hydrate = useCallback(async () => {
    setLoading(true);
    const snapshot = await loadWorkspace();
    setTenders(snapshot.tenders);
    setBidders(snapshot.bidders);
    setAudit(snapshot.audit);
    setDataSource(snapshot.source);
    if (snapshot.tenders.length > 0) {
      setActiveTenderId((prev) =>
        snapshot.tenders.some((t) => t.id === prev) ? prev : snapshot.tenders[0].id
      );
    }
    if (snapshot.bidders.length > 0) {
      setSelectedBidderId((prev) =>
        snapshot.bidders.some((b) => b.id === prev)
          ? prev
          : snapshot.bidders.find((b) => b.risk_level === 'HIGH')?.id ??
            snapshot.bidders[0].id
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Persist local mutations whenever running in fallback mode
  useEffect(() => {
    if (!loading && dataSource === 'fallback' && tenders.length > 0) {
      writeLocalSnapshot(tenders, bidders, audit);
    }
  }, [loading, dataSource, tenders, bidders, audit]);

  const activeTender = useMemo(
    () => tenders.find((t) => t.id === activeTenderId) ?? tenders[0] ?? null,
    [tenders, activeTenderId]
  );

  const activeTenderBidders = useMemo(
    () =>
      activeTender
        ? bidders.filter((b) => b.tender_id === activeTender.id)
        : [],
    [bidders, activeTender]
  );

  const selectedBidder = useMemo(
    () => bidders.find((b) => b.id === selectedBidderId) ?? activeTenderBidders[0] ?? bidders[0] ?? null,
    [bidders, selectedBidderId, activeTenderBidders]
  );

  const pendingReviewCount = useMemo(
    () =>
      bidders.filter(
        (b) => b.decision_status === 'PENDING' || b.decision_status === 'CLARIFICATION'
      ).length,
    [bidders]
  );

  const openEvidence = useCallback(
    (bidderId: string, checkCode?: string) => {
      const target = bidders.find((b) => b.id === bidderId);
      if (target) {
        setActiveTenderId(target.tender_id);
        setSelectedBidderId(target.id);
        if (checkCode) {
          setSelectedCheckCode(checkCode);
        } else {
          const firstFlagged =
            target.checks.find((c) => c.status === 'FAIL') ??
            target.checks.find((c) => c.status === 'WARN') ??
            target.checks[0];
          if (firstFlagged) setSelectedCheckCode(firstFlagged.check);
        }
      }
      setActiveView('evidence');
    },
    [bidders]
  );

  const openComparison = useCallback((tenderId: string) => {
    setActiveTenderId(tenderId);
    setActiveView('comparison');
  }, []);

  const openDecisionModal = useCallback((bidderId: string) => {
    setDecisionModalBidderId(bidderId);
  }, []);

  const closeDecisionModal = useCallback(() => {
    setDecisionModalBidderId(null);
  }, []);

  const updateApiBaseUrl = useCallback(
    async (url: string) => {
      saveConfiguredApiBaseUrl(url);
      setApiBaseUrl(url.trim().replace(/\/+$/, ''));
      await hydrate();
      pushToast({
        kind: 'info',
        title: url.trim() ? 'Backend URL updated' : 'Switched to sample data mode',
        detail: url.trim()
          ? 'Attempted sync against configured FastAPI endpoint.'
          : 'Using locally persisted GeM compliance fixtures.',
      });
    },
    [hydrate, pushToast]
  );

  const resetDemoData = useCallback(async () => {
    setLoading(true);
    const snapshot = await resetLocalSnapshot();
    setTenders(snapshot.tenders);
    setBidders(snapshot.bidders);
    setAudit(snapshot.audit);
    setDataSource(snapshot.source);
    setActiveTenderId(snapshot.tenders[0].id);
    setSelectedBidderId('bid-102');
    setSelectedCheckCode('GSTN');
    setLastIntegrityResult(null);
    setLoading(false);
    pushToast({
      kind: 'success',
      title: 'Sample workspace restored',
      detail: 'All tenders, bidders, and SHA-256 audit entries reset cleanly.',
    });
  }, [pushToast]);

  const createTender = useCallback(
    async (input: CreateTenderInput) => {
      const result = await submitTenderUpload(input, audit, dataSource);
      setTenders((prev) => [result.tender, ...prev]);
      setAudit((prev) => [...prev, result.auditEntry]);
      setActiveTenderId(result.tender.id);
      setLastIntegrityResult(null);
      pushToast({
        kind: 'success',
        title: 'Tender package uploaded',
        detail: `${result.tender.gem_bid_id} added with ${result.tender.requirements.length} rules.`,
      });
      return result.tender;
    },
    [audit, dataSource, pushToast]
  );

  const createBidder = useCallback(
    async (input: CreateBidderInput) => {
      const result = await submitBidderUpload(input, audit, dataSource);
      setBidders((prev) => [result.bidder, ...prev]);
      setAudit((prev) => [...prev, ...result.auditEntries]);
      setActiveTenderId(result.bidder.tender_id);
      setSelectedBidderId(result.bidder.id);
      const firstFlagged =
        result.bidder.checks.find((c) => c.status === 'FAIL') ??
        result.bidder.checks.find((c) => c.status === 'WARN') ??
        result.bidder.checks[0];
      if (firstFlagged) setSelectedCheckCode(firstFlagged.check);
      setLastIntegrityResult(null);
      pushToast({
        kind: result.bidder.risk_level === 'HIGH' || result.bidder.risk_level === 'CRITICAL' ? 'warning' : 'success',
        title: `${result.bidder.company_name} verified`,
        detail: `Score ${result.bidder.compliance_score}/100 · ${result.bidder.risk_level} risk.`,
      });
      return result.bidder;
    },
    [audit, dataSource, pushToast]
  );

  const commitDecision = useCallback(
    async (bidderId: string, decision: DecisionStatus, remarks: string) => {
      const target = bidders.find((b) => b.id === bidderId);
      if (!target) return;
      const tender = tenders.find((t) => t.id === target.tender_id);
      if (!tender) return;

      const result = await submitOfficerDecision(
        target,
        tender,
        decision,
        remarks,
        'R. Menon',
        audit,
        dataSource
      );

      setBidders((prev) =>
        prev.map((b) => (b.id === bidderId ? result.updatedBidder : b))
      );
      setAudit((prev) => [...prev, result.auditEntry]);
      setLastIntegrityResult(null);
      setDecisionModalBidderId(null);

      pushToast({
        kind:
          decision === 'APPROVED'
            ? 'success'
            : decision === 'REJECTED'
            ? 'error'
            : 'warning',
        title: `Decision recorded: ${decision}`,
        detail: `${target.company_name} · Appended to hash-linked audit log.`,
      });
    },
    [audit, bidders, dataSource, pushToast, tenders]
  );

  const runIntegrityVerification = useCallback(async () => {
    const result = await verifyAuditChain(audit);
    setLastIntegrityResult(result);
    pushToast({
      kind: result.valid ? 'success' : 'error',
      title: result.valid
        ? `Audit chain verified (${result.checkedCount} records)`
        : `Integrity break detected at #${result.brokenAtSequence}`,
      detail: result.valid
        ? 'Every SHA-256 link matches its preceding record digest.'
        : 'One or more records do not match their stored cryptographic hash.',
    });
    return result;
  }, [audit, pushToast]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      loading,
      dataSource,
      apiBaseUrl,
      activeView,
      setActiveView,
      tenders,
      bidders,
      audit,
      activeTenderId,
      setActiveTenderId,
      activeTender,
      activeTenderBidders,
      selectedBidderId,
      setSelectedBidderId,
      selectedBidder,
      selectedCheckCode,
      setSelectedCheckCode,
      openEvidence,
      openComparison,
      decisionModalBidderId,
      openDecisionModal,
      closeDecisionModal,
      backendModalOpen,
      setBackendModalOpen,
      updateApiBaseUrl,
      refreshWorkspace: hydrate,
      resetDemoData,
      createTender,
      createBidder,
      commitDecision,
      runIntegrityVerification,
      lastIntegrityResult,
      toasts,
      dismissToast,
      pushToast,
      pendingReviewCount,
    }),
    [
      loading,
      dataSource,
      apiBaseUrl,
      activeView,
      tenders,
      bidders,
      audit,
      activeTenderId,
      activeTender,
      activeTenderBidders,
      selectedBidderId,
      selectedBidder,
      selectedCheckCode,
      openEvidence,
      openComparison,
      decisionModalBidderId,
      openDecisionModal,
      closeDecisionModal,
      backendModalOpen,
      updateApiBaseUrl,
      hydrate,
      resetDemoData,
      createTender,
      createBidder,
      commitDecision,
      runIntegrityVerification,
      lastIntegrityResult,
      toasts,
      dismissToast,
      pushToast,
      pendingReviewCount,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
