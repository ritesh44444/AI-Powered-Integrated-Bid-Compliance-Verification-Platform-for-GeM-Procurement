import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MessageSquareText,
  Printer,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatINRCompact } from '../utils/hash';

interface Slide {
  id: string;
  kicker: string;
  title: string;
  notes: string;
  content: React.ReactNode;
}

export const DemoDeckView: React.FC = () => {
  const { tenders, bidders, audit, setActiveView } = useWorkspace();
  const [slideIndex, setSlideIndex] = useState(0);
  const [showNotes, setShowNotes] = useState(false);

  const stats = useMemo(() => {
    const totalBidders = bidders.length;
    const avgScore = totalBidders
      ? Math.round(bidders.reduce((s, b) => s + b.compliance_score, 0) / totalBidders)
      : 0;
    const flagged = bidders.filter(
      (b) => b.risk_level === 'HIGH' || b.risk_level === 'CRITICAL'
    ).length;
    const totalValue = tenders.reduce((s, t) => s + t.rules.length, 0);
    return { totalBidders, avgScore, flagged, totalValue };
  }, [bidders, tenders]);

  const slides = useMemo<Slide[]>(
    () => [
      {
        id: 'slide-1',
        kicker: 'Slide 01 · Problem Statement',
        title: 'AI-Powered Integrated Bid Compliance Verification for GeM Procurement',
        notes:
          'Open by explaining how GeM procurement officers manually inspect dozens of PDFs per bidder (GSTN, Udyam, PAN, EPFO, ESIC, MII, local content) under strict evaluation deadlines—prone to missed name mismatches and expired challans.',
        content: (
          <div className="space-y-6">
            <p className="text-base text-muted max-w-2xl leading-relaxed">
              Procurement teams evaluating Government e-Marketplace (GeM) bids cross-check statutory certificates manually across fragmented portals. Missed mismatches delay awards or expose tenders to compliance challenges.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="border border-rule rounded-md p-4 bg-paper">
                <p className="font-display font-semibold text-sm text-ink">Fragmented Evidence</p>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  GSTN, Udyam, PAN/MCA21, EPFO, ESIC, and MII self-declarations arrive as mixed native and scanned PDFs.
                </p>
              </div>
              <div className="border border-rule rounded-md p-4 bg-paper">
                <p className="font-display font-semibold text-sm text-ink">Hidden Mismatches</p>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  Subtle legal-name differences, expired ECR challans, or unverified MSE waivers slip through manual review.
                </p>
              </div>
              <div className="border border-rule rounded-md p-4 bg-paper">
                <p className="font-display font-semibold text-sm text-ink">Audit Accountability</p>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  Every officer approval, clarification, or disqualification needs documented remarks and tamper-evident traceability.
                </p>
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'slide-2',
        kicker: 'Slide 02 · Team Architecture',
        title: 'Three Independent Parallel Modules',
        notes:
          'Highlight why the project was split into 3 independent branches so backend, document intelligence, and frontend shipped simultaneously and integrated cleanly before evaluation.',
        content: (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-rule rounded-md p-4 bg-sheet space-y-2">
                <p className="font-mono text-xs text-ink font-medium">feature/backend</p>
                <h3 className="font-display font-semibold text-sm text-ink">Member 1 · Backend & Engine</h3>
                <p className="text-xs text-muted leading-relaxed">
                  FastAPI REST endpoints, PostgreSQL schema, weighted compliance scoring, risk tiers, officer decisions, and hash-linked audit service.
                </p>
              </div>
              <div className="border border-rule rounded-md p-4 bg-sheet space-y-2">
                <p className="font-mono text-xs text-ink font-medium">feature/document-intelligence</p>
                <h3 className="font-display font-semibold text-sm text-ink">Member 2 · AI & Verification</h3>
                <p className="text-xs text-muted leading-relaxed">
                  PyMuPDF & Tesseract OCR parsing, NLP clause extraction, cross-document mismatch detection, and mock GSTN/Udyam/PAN/EPFO/ESIC/DigiLocker connectors.
                </p>
              </div>
              <div className="border border-ink rounded-md p-4 bg-noting space-y-2">
                <p className="font-mono text-xs text-ink font-medium">feature/frontend (This App)</p>
                <h3 className="font-display font-semibold text-sm text-ink">Member 3 · Frontend & UX</h3>
                <p className="text-xs text-muted leading-relaxed">
                  React + TypeScript + Tailwind workspace: intake uploads, dashboard, comparison matrix, side-by-side evidence diffs, approvals, audit timeline, and demo deck.
                </p>
              </div>
            </div>

            <pre className="font-mono text-xs text-ink bg-paper border border-rule rounded-md p-4 overflow-x-auto leading-relaxed">
{`Frontend (Member 3)  <── REST API ──>  FastAPI Backend (Member 1)
                                          │
                                          ├──> OCR & NLP + Mock APIs (Member 2)
                                          └──> Rule Engine + Postgres + SHA-256 Audit`}
            </pre>
          </div>
        ),
      },
      {
        id: 'slide-3',
        kicker: 'Slide 03 · Shared Data Contract',
        title: 'Evaluation evidence from FastAPI',
        notes:
          'Show evaluators that all three modules consume the exact same check object, with simulated provenance explicitly surfaced in the UI.',
        content: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            <pre className="font-mono text-[13px] bg-ink text-paper rounded-md p-5 overflow-x-auto leading-relaxed">
{JSON.stringify(bidders[0]?.checks[0]?.raw??'Upload a bidder to view evidence',null,2)}
            </pre>
            <div className="space-y-3 text-[13px] text-muted">
              <p className="leading-relaxed">
                Member 2 returns normalized check payloads. Member 1 calculates weighted compliance scores and risk tiers. Member 3 renders token-level diffs and flags simulated connectors transparently.
              </p>
              <ul className="space-y-1.5 text-xs text-muted border-t border-rule pt-3">
                <li>· Officer authentication required</li>
                <li>· Missing and unavailable evidence shown separately</li>
                <li>· Scoring and audit verification run on the server</li>
              </ul>
            </div>
          </div>
        ),
      },
      {
        id: 'slide-4',
        kicker: 'Slide 04 · Live Workspace Snapshot',
        title: 'Real-Time Compliance Metrics from This Session',
        notes:
          'These figures update dynamically if you upload a new bidder packet or commit an officer decision during the live demo.',
        content: (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 border border-rule rounded-md divide-x divide-rule bg-sheet">
              <div className="p-5">
                <p className="text-xs text-muted">Active tenders</p>
                <p className="font-mono text-2xl font-semibold text-ink tabular-nums mt-1">
                  {tenders.length}
                </p>
                <p className="text-xs text-muted font-mono tabular-nums mt-1">
                  {stats.totalValue} requirements
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs text-muted">Bidders evaluated</p>
                <p className="font-mono text-2xl font-semibold text-ink tabular-nums mt-1">
                  {stats.totalBidders}
                </p>
                <p className="text-xs text-muted mt-1">Checks follow confirmed tender rules</p>
              </div>
              <div className="p-5">
                <p className="text-xs text-muted">Avg. score</p>
                <p className="font-mono text-2xl font-semibold text-ink tabular-nums mt-1">
                  {stats.avgScore}/100
                </p>
                <p className="text-xs text-muted mt-1">Weighted engine</p>
              </div>
              <div className="p-5">
                <p className="text-xs text-muted">High / critical risk</p>
                <p className="font-mono text-2xl font-semibold text-stamp tabular-nums mt-1">
                  {stats.flagged}
                </p>
                <p className="text-xs text-muted mt-1 font-mono tabular-nums">
                  {audit.length} audit links
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 no-print">
              <button
                type="button"
                onClick={() => setActiveView('comparison')}
                className="px-4 py-2 text-xs font-medium bg-ink text-paper rounded-md hover:bg-ink/85 cursor-pointer"
              >
                Open Live Comparison Matrix
              </button>
              <button
                type="button"
                onClick={() => setActiveView('evidence')}
                className="px-4 py-2 text-xs font-medium border border-rule text-ink rounded-md hover:bg-paper cursor-pointer"
              >
                Inspect Demo River Office Mismatch
              </button>
            </div>
          </div>
        ),
      },
      {
        id: 'slide-5',
        kicker: 'Slide 05 · Evidence & Diff Walkthrough',
        title: 'Side-by-Side Document Verification',
        notes:
          'Demonstrate how clicking GSTN FAIL on Demo River Office immediately highlights "River Office" vs "Delta Supply" alongside the extracted PDF excerpt.',
        content: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-rule rounded-md p-4 bg-paper space-y-2">
              <p className="text-xs font-medium text-muted">Extracted Value (Uploaded PDF)</p>
              <p className="font-mono text-sm bg-sheet border border-rule rounded px-3 py-2.5">
                Demo <span className="bg-stamp/10 text-stamp px-1 rounded-xs font-semibold">River Office</span>
              </p>
              <p className="text-xs text-muted">OCR source excerpt with document ID & page reference.</p>
            </div>
            <div className="border border-rule rounded-md p-4 bg-paper space-y-2">
              <p className="text-xs font-medium text-muted">Verified Value (GSTN Connector)</p>
              <p className="font-mono text-sm bg-sheet border border-rule rounded px-3 py-2.5">
                Demo <span className="bg-noting text-seal px-1 rounded-xs font-semibold">Delta Supply</span>
              </p>
              <p className="text-xs text-muted">Explicitly tagged as simulated mock connector output during prototype phase.</p>
            </div>
            <div className="md:col-span-2 text-[13px] text-muted border-t border-rule pt-4 leading-relaxed">
              Risk tiers escalate automatically when mandatory checks (GSTN, PAN/MCA21, local content) fail. Officers retain full judgment with mandatory remarks and risk-override acknowledgments.
            </div>
          </div>
        ),
      },
      {
        id: 'slide-6',
        kicker: 'Slide 06 · Auditability & Integrity',
        title: 'Tamper-Evident Officer Decisions & SHA-256 Chain',
        notes:
          'Run "Verify Chain Integrity" in the Audit Trail tab live to prove every record links to the preceding SHA-256 digest.',
        content: (
          <div className="space-y-4">
            <p className="text-sm text-muted leading-relaxed max-w-2xl">
              Every tender upload, automated verification run, flagged discrepancy, and officer decision appends a hash-linked record chained to its predecessor’s SHA-256 digest.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-rule rounded-md p-4 bg-sheet">
                <p className="font-mono text-xs text-muted">#001 · Tender Intake</p>
                <p className="text-[13px] font-medium text-ink mt-1">Rules & Weights Locked</p>
                <p className="font-mono text-[11px] text-muted mt-2">prev: 000000…000000</p>
              </div>
              <div className="border border-rule rounded-md p-4 bg-sheet">
                <p className="font-mono text-xs text-muted">#002 · Verification</p>
                <p className="text-[13px] font-medium text-ink mt-1">8 Checks + Risk Score</p>
                <p className="font-mono text-[11px] text-muted mt-2">links to hash(#001)</p>
              </div>
              <div className="border border-rule rounded-md p-4 bg-sheet">
                <p className="font-mono text-xs text-muted">#003 · Decision</p>
                <p className="text-[13px] font-medium text-ink mt-1">Approve / Clarify / Reject</p>
                <p className="font-mono text-[11px] text-muted mt-2">links to hash(#002)</p>
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'slide-7',
        kicker: 'Slide 07 · Delivery & Integration Roadmap',
        title: 'Evaluation Readiness & Next Steps',
        notes:
          'Close with the 10:30 / 10:45 / 11:00 integration schedule and explain how the browser calls FastAPI.',
        content: (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-rule rounded-md p-4 bg-paper">
                <p className="font-mono text-xs font-semibold text-ink">10:30 AM</p>
                <p className="font-display font-semibold text-sm text-ink mt-1">Parallel Module Freeze</p>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  FastAPI + scoring ready, PyMuPDF + mock connectors ready, React upload & compliance UI complete.
                </p>
              </div>
              <div className="border border-rule rounded-md p-4 bg-paper">
                <p className="font-mono text-xs font-semibold text-ink">10:45 AM</p>
                <p className="font-display font-semibold text-sm text-ink mt-1">Branch Integration</p>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  Merge feature/frontend, feature/backend, and feature/document-intelligence; verify the integrated API.
                </p>
              </div>
              <div className="border border-rule rounded-md p-4 bg-paper">
                <p className="font-mono text-xs font-semibold text-ink">11:00 AM</p>
                <p className="font-display font-semibold text-sm text-ink mt-1">Evaluation Demo</p>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  Walk through live upload, GSTN mismatch diff, risk override warning, and SHA-256 chain verification.
                </p>
              </div>
            </div>
            <p className="text-xs text-muted">
              Post-hackathon roadmap: integrate live API Setu / GSTN / DigiLocker production credentials, multi-officer committee approvals, and digital signature tokens (DSC).
            </p>
          </div>
        ),
      },
    ],
    [audit.length, setActiveView, stats, tenders.length, bidders]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        setSlideIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setSlideIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length]);

  const current = slides[slideIndex];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Demo Slide Deck
          </h1>
          <p className="text-sm text-muted mt-1">
            Presentation outline synced with live workspace metrics. Use arrow keys or print to PDF for your PPT handoff.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowNotes((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-rule rounded-md bg-sheet hover:bg-paper text-ink whitespace-nowrap cursor-pointer"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>{showNotes ? 'Hide Notes' : 'Speaker Notes'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-ink hover:bg-ink/85 text-paper rounded-md whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF Deck</span>
          </button>
        </div>
      </div>

      {/* Active Slide Canvas */}
      <article className="bg-sheet border border-rule rounded-lg p-8 sm:p-10 min-h-[420px] flex flex-col justify-between gap-8 print-slide">
        <div className="space-y-5">
          <p className="font-mono text-xs font-medium text-ink">
            {current.kicker}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink text-balance max-w-3xl">
            {current.title}
          </h2>
          <div className="pt-2">{current.content}</div>
        </div>

        <div className="flex items-center justify-between pt-6 border-t border-rule text-xs text-muted">
          <span className="font-display font-semibold text-ink">BidVerify AI</span>
          <span className="font-mono tabular-nums">
            {String(slideIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </span>
        </div>
      </article>

      {showNotes && (
        <aside className="bg-paper border border-rule rounded-lg p-4 text-[13px] text-muted leading-relaxed no-print">
          <span className="font-semibold text-ink">Speaker notes: </span>
          {current.notes}
        </aside>
      )}

      {/* Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <button
          type="button"
          onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
          disabled={slideIndex === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-rule rounded-md bg-sheet hover:bg-paper text-ink disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>

        <div className="flex items-center gap-1.5">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlideIndex(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-sm cursor-pointer transition-colors ${
                idx === slideIndex
                  ? 'bg-ink text-paper'
                  : 'text-muted hover:bg-rule'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setSlideIndex((i) => Math.min(slides.length - 1, i + 1))}
          disabled={slideIndex === slides.length - 1}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-rule rounded-md bg-sheet hover:bg-paper text-ink disabled:opacity-40 cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Print-only full deck output */}
      <div className="hidden print:block space-y-6">
        {slides.map((slide, idx) =>
          idx === slideIndex ? null : (
            <article
              key={slide.id}
              className="bg-sheet border border-rule rounded-lg p-8 space-y-4 print-slide"
            >
              <p className="font-mono text-xs font-medium text-ink">
                {slide.kicker}
              </p>
              <h2 className="font-display text-2xl font-bold text-ink">
                {slide.title}
              </h2>
              <div>{slide.content}</div>
            </article>
          )
        )}
      </div>
    </div>
  );
};
