import React, { useRef, useState } from 'react';
import { Check, FileText, Loader2, Upload, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { DEFAULT_REQUIREMENTS } from '../data/fixtures';

type IntakeMode = 'bidder' | 'tender';

const VERIFICATION_STAGES = [
  'Extracting text with PyMuPDF / Tesseract OCR',
  'Matching tender eligibility clauses',
  'Querying GSTN, Udyam, PAN/MCA21, EPFO, ESIC & DigiLocker',
  'Computing weighted compliance score & hash-linked audit entry',
];

export const UploadView: React.FC = () => {
  const {
    tenders,
    activeTenderId,
    setActiveTenderId,
    createTender,
    createBidder,
    openEvidence,
    setActiveView,
  } = useWorkspace();

  const [mode, setMode] = useState<IntakeMode>('bidder');
  const [dragOver, setDragOver] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [processingStage, setProcessingStage] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Bidder form state
  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [udyam, setUdyam] = useState('');
  const [bidValue, setBidValue] = useState('45500000');
  const [miiPercent, setMiiPercent] = useState('56');
  const [mseExempt, setMseExempt] = useState(true);
  const [emdPaid, setEmdPaid] = useState(true);
  const [ocrMethod, setOcrMethod] = useState<'PyMuPDF' | 'Tesseract OCR'>('PyMuPDF');
  const [simulateMismatch, setSimulateMismatch] = useState(false);

  // Tender form state
  const [gemBidId, setGemBidId] = useState('GEM/2026/B/5901124');
  const [tenderTitle, setTenderTitle] = useState('');
  const [department, setDepartment] = useState('Refinery Instrumentation');
  const [ministry, setMinistry] = useState('Ministry of Petroleum & Natural Gas (CPCL)');
  const [category, setCategory] = useState('Goods · Electrical & Control');
  const [estValue, setEstValue] = useState('32000000');
  const [closingDate, setClosingDate] = useState('2027-01-14');
  const [weights, setWeights] = useState<Record<string, number>>(() =>
    Object.fromEntries(DEFAULT_REQUIREMENTS.map((r) => [r.code, r.weight]))
  );
  const [error, setError] = useState('');

  const selectedTender = tenders.find((t) => t.id === activeTenderId) ?? tenders[0];

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList) return;
    const names = Array.from(fileList).map((f) => f.name);
    setFiles((prev) => Array.from(new Set([...prev, ...names])));
    setError('');
  };

  const removeFile = (name: string) => {
    setFiles((prev) => prev.filter((f) => f !== name));
  };

  const loadSampleBidder = (withMismatch: boolean) => {
    setMode('bidder');
    if (withMismatch) {
      setCompanyName('Narmada Controls');
      setGstin('24AABCN4102D1Z7');
      setPan('AABCN4102D');
      setUdyam('UDYAM-GJ-06-0039112');
      setBidValue('43900000');
      setMiiPercent('34');
      setMseExempt(true);
      setEmdPaid(false);
      setOcrMethod('Tesseract OCR');
      setSimulateMismatch(true);
      setFiles(['Narmada_Controls_GST_Scan.pdf', 'Narmada_EPFO_Bundle.pdf']);
    } else {
      setCompanyName('Bharath Telemetry Pvt. Ltd.');
      setGstin('33AABCB8821K1Z4');
      setPan('AABCB8821K');
      setUdyam('UDYAM-TN-02-0088214');
      setBidValue('46800000');
      setMiiPercent('68');
      setMseExempt(true);
      setEmdPaid(true);
      setOcrMethod('PyMuPDF');
      setSimulateMismatch(false);
      setFiles(['Bharath_Telemetry_Statutory_Bundle.pdf', 'MII_Auditor_Cert.pdf']);
    }
    setError('');
  };

  const loadSampleTender = () => {
    setMode('tender');
    setGemBidId('GEM/2026/B/5904480');
    setTenderTitle('Pipeline Leak Detection Sensors & Edge Gateways');
    setDepartment('Pipeline Operations & Safety');
    setMinistry('Ministry of Petroleum & Natural Gas (CPCL)');
    setCategory('Goods · Telemetry Hardware');
    setEstValue('38500000');
    setClosingDate('2027-01-18');
    setFiles(['GeM_Bid_5904480_ATC.pdf']);
    setError('');
  };

  const handleBidderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTender) {
      setError('Select or create a tender before uploading a bidder package.');
      return;
    }
    if (!companyName.trim() || !gstin.trim() || !pan.trim()) {
      setError('Company legal name, GSTIN, and PAN are required.');
      return;
    }
    setError('');

    for (let i = 0; i < VERIFICATION_STAGES.length; i++) {
      setProcessingStage(i);
      await new Promise((r) => window.setTimeout(r, 380));
    }

    const newBidder = await createBidder({
      tender: selectedTender,
      company_name: companyName,
      gstin,
      pan,
      udyam_number: udyam,
      bid_value_inr: Math.max(0, Number(bidValue) || 0),
      mii_percent: Math.min(100, Math.max(0, Number(miiPercent) || 0)),
      mse_exempt: mseExempt,
      emd_paid: emdPaid,
      document_names: files.length > 0 ? files : [`${companyName.replace(/\s+/g, '_')}_Bundle.pdf`],
      simulate_mismatch: simulateMismatch,
      ocr_method: ocrMethod,
    });

    setProcessingStage(null);
    openEvidence(newBidder.id);
  };

  const handleTenderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gemBidId.trim() || !tenderTitle.trim()) {
      setError('GeM Bid ID and tender title are required.');
      return;
    }
    setError('');
    setProcessingStage(0);
    await new Promise((r) => window.setTimeout(r, 350));
    setProcessingStage(1);
    await new Promise((r) => window.setTimeout(r, 350));

    await createTender({
      gem_bid_id: gemBidId,
      title: tenderTitle,
      department,
      ministry,
      category,
      estimated_value_inr: Math.max(0, Number(estValue) || 0),
      closing_date: closingDate,
      document_name: files[0] || `${gemBidId.replace(/\//g, '_')}_ATC.pdf`,
      weights,
    });

    setProcessingStage(null);
    setActiveView('comparison');
  };

  const totalWeight = Object.values(weights).reduce((s, v) => s + v, 0);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Upload Tender & Bidder Documents
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Ingest GeM tender ATC clauses or bidder compliance PDFs to run automated statutory verification.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md shrink-0 self-start sm:self-auto"
          role="tablist"
          aria-label="Upload mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'bidder'}
            onClick={() => {
              setMode('bidder');
              setError('');
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'bidder'
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Bidder Packet
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'tender'}
            onClick={() => {
              setMode('tender');
              setError('');
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'tender'
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            New Tender PDF
          </button>
        </div>
      </div>

      {/* Quick Demo Presets */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
        <span>Quick load for demo:</span>
        {mode === 'bidder' ? (
          <>
            <button
              type="button"
              onClick={() => loadSampleBidder(false)}
              className="font-medium text-[#1E3A8A] hover:underline cursor-pointer"
            >
              Compliant bidder packet
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => loadSampleBidder(true)}
              className="font-medium text-[#B91C1C] hover:underline cursor-pointer"
            >
              Bidder with GSTN mismatch
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={loadSampleTender}
            className="font-medium text-[#1E3A8A] hover:underline cursor-pointer"
          >
            Sample GeM tender ATC
          </button>
        )}
      </div>

      {processingStage !== null && (
        <section
          aria-live="polite"
          className="bg-white border border-[#1E3A8A]/30 rounded-lg p-6 space-y-3"
        >
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#0F172A]">
            <Loader2 className="w-4 h-4 text-[#1E3A8A] animate-spin" />
            <span>
              {mode === 'bidder'
                ? 'Running Bid Compliance Pipeline'
                : 'Parsing Tender Eligibility Rules'}
            </span>
          </div>
          <ol className="space-y-2 pt-1">
            {(mode === 'bidder' ? VERIFICATION_STAGES : VERIFICATION_STAGES.slice(0, 2)).map(
              (stage, idx) => {
                const done = idx < processingStage;
                const active = idx === processingStage;
                return (
                  <li
                    key={stage}
                    className={`flex items-center gap-2.5 text-[13px] ${
                      done
                        ? 'text-[#15803D]'
                        : active
                        ? 'text-[#0F172A] font-medium'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    {done ? (
                      <Check className="w-4 h-4 shrink-0" />
                    ) : active ? (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[#1E3A8A]" />
                    ) : (
                      <span className="w-3.5 h-3.5 inline-block border border-[#CBD5E1] rounded-full shrink-0" />
                    )}
                    <span>{stage}</span>
                  </li>
                );
              }
            )}
          </ol>
        </section>
      )}

      <form
        onSubmit={mode === 'bidder' ? handleBidderSubmit : handleTenderSubmit}
        className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]"
      >
        {/* File Dropzone */}
        <div className="p-6 space-y-4">
          <div>
            <h2 className="font-display font-semibold text-[15px] text-[#0F172A]">
              {mode === 'bidder' ? '1. Bidder Statutory Documents' : '1. GeM Tender ATC Document'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Attach PDF, PNG, or JPG certificates (GSTN, Udyam, PAN, EPFO, ESIC, MII declaration, EMD proof).
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFilesAdded(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`border border-dashed rounded-md px-6 py-8 text-center transition-colors cursor-pointer ${
              dragOver
                ? 'border-[#1E3A8A] bg-[#EFF6FF]'
                : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple={mode === 'bidder'}
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => handleFilesAdded(e.target.files)}
              className="hidden"
            />
            <Upload className="w-5 h-5 text-[#475569] mx-auto mb-2" />
            <p className="text-[13.5px] font-medium text-[#0F172A]">
              Drop documents here or click to browse
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Supports native text PDFs (PyMuPDF) and scanned images (Tesseract OCR)
            </p>
          </div>

          {files.length > 0 && (
            <ul className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md">
              {files.map((name) => (
                <li
                  key={name}
                  className="flex items-center justify-between px-3.5 py-2.5 text-[13px]"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#475569] shrink-0" />
                    <span className="font-mono text-xs text-[#0F172A] truncate">{name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(name)}
                    aria-label={`Remove ${name}`}
                    className="p-1 text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {mode === 'bidder' ? (
          <div className="p-6 space-y-5">
            <div>
              <h2 className="font-display font-semibold text-[15px] text-[#0F172A]">
                2. Bidder Metadata & Verification Inputs
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                In live FastAPI mode these fields are auto-extracted by Member 2’s OCR pipeline.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label htmlFor="target-tender" className="block text-xs font-medium text-[#334155] mb-1">
                  Target GeM Tender
                </label>
                <select
                  id="target-tender"
                  value={activeTenderId}
                  onChange={(e) => setActiveTenderId(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md bg-white text-[#0F172A]"
                >
                  {tenders.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.gem_bid_id} — {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="company-name" className="block text-xs font-medium text-[#334155] mb-1">
                  Bidder Legal Name
                </label>
                <input
                  id="company-name"
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Demo Technologies"
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="gstin" className="block text-xs font-medium text-[#334155] mb-1">
                  GSTIN
                </label>
                <input
                  id="gstin"
                  type="text"
                  required
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="e.g. 27AABCD8810F1Z2"
                  className="w-full px-3 py-2 text-[13px] font-mono border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="pan" className="block text-xs font-medium text-[#334155] mb-1">
                  Corporate PAN
                </label>
                <input
                  id="pan"
                  type="text"
                  required
                  value={pan}
                  onChange={(e) => setPan(e.target.value.toUpperCase())}
                  placeholder="e.g. AABCD8810F"
                  className="w-full px-3 py-2 text-[13px] font-mono border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="udyam" className="block text-xs font-medium text-[#334155] mb-1">
                  Udyam Number (optional for non-MSE)
                </label>
                <input
                  id="udyam"
                  type="text"
                  value={udyam}
                  onChange={(e) => setUdyam(e.target.value.toUpperCase())}
                  placeholder="e.g. UDYAM-TN-02-0048192"
                  className="w-full px-3 py-2 text-[13px] font-mono border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="bid-value" className="block text-xs font-medium text-[#334155] mb-1">
                  Bid Value (INR)
                </label>
                <input
                  id="bid-value"
                  type="number"
                  min={0}
                  value={bidValue}
                  onChange={(e) => setBidValue(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] font-mono tabular-nums border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="mii-percent" className="block text-xs font-medium text-[#334155] mb-1">
                  Declared Make in India Local Content (%)
                </label>
                <input
                  id="mii-percent"
                  type="number"
                  min={0}
                  max={100}
                  value={miiPercent}
                  onChange={(e) => setMiiPercent(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] font-mono tabular-nums border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="ocr-method" className="block text-xs font-medium text-[#334155] mb-1">
                  Extraction Pipeline
                </label>
                <select
                  id="ocr-method"
                  value={ocrMethod}
                  onChange={(e) => setOcrMethod(e.target.value as 'PyMuPDF' | 'Tesseract OCR')}
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md bg-white text-[#0F172A]"
                >
                  <option value="PyMuPDF">PyMuPDF (Native PDF text)</option>
                  <option value="Tesseract OCR">Tesseract OCR (Scanned image/PDF)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1 text-[13px] text-[#334155]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mseExempt}
                  onChange={(e) => setMseExempt(e.target.checked)}
                />
                <span>Claim MSE EMD exemption</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emdPaid}
                  onChange={(e) => setEmdPaid(e.target.checked)}
                />
                <span>EMD e-Bank Guarantee attached</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#B91C1C]">
                <input
                  type="checkbox"
                  checked={simulateMismatch}
                  onChange={(e) => setSimulateMismatch(e.target.checked)}
                />
                <span>Simulate GSTN name mismatch (demo)</span>
              </label>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-5">
            <div>
              <h2 className="font-display font-semibold text-[15px] text-[#0F172A]">
                2. Tender Details & Clause Weights
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Review extracted GeM bid metadata and adjust scoring weights for the compliance engine.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="gem-bid-id" className="block text-xs font-medium text-[#334155] mb-1">
                  GeM Bid Number
                </label>
                <input
                  id="gem-bid-id"
                  type="text"
                  required
                  value={gemBidId}
                  onChange={(e) => setGemBidId(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] font-mono border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="closing-date" className="block text-xs font-medium text-[#334155] mb-1">
                  Closing Date
                </label>
                <input
                  id="closing-date"
                  type="date"
                  value={closingDate}
                  onChange={(e) => setClosingDate(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] font-mono border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="tender-title" className="block text-xs font-medium text-[#334155] mb-1">
                  Tender Title
                </label>
                <input
                  id="tender-title"
                  type="text"
                  required
                  value={tenderTitle}
                  onChange={(e) => setTenderTitle(e.target.value)}
                  placeholder="e.g. Pipeline Leak Detection Sensors & Edge Gateways"
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="department" className="block text-xs font-medium text-[#334155] mb-1">
                  Department
                </label>
                <input
                  id="department"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="est-value" className="block text-xs font-medium text-[#334155] mb-1">
                  Estimated Value (INR)
                </label>
                <input
                  id="est-value"
                  type="number"
                  min={0}
                  value={estValue}
                  onChange={(e) => setEstValue(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] font-mono tabular-nums border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="ministry" className="block text-xs font-medium text-[#334155] mb-1">
                  Ministry / Organisation
                </label>
                <input
                  id="ministry"
                  type="text"
                  value={ministry}
                  onChange={(e) => setMinistry(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="category" className="block text-xs font-medium text-[#334155] mb-1">
                  Category
                </label>
                <input
                  id="category"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                />
              </div>
            </div>

            <div className="pt-2 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#334155]">
                  Rule Weights (Total: <span className="font-mono tabular-nums">{totalWeight}</span>)
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {DEFAULT_REQUIREMENTS.map((req) => (
                  <div key={req.code} className="space-y-1">
                    <label
                      htmlFor={`weight-${req.code}`}
                      className="block text-[11px] font-mono text-[#475569]"
                    >
                      {req.code}
                    </label>
                    <input
                      id={`weight-${req.code}`}
                      type="number"
                      min={0}
                      max={50}
                      value={weights[req.code] ?? req.weight}
                      onChange={(e) =>
                        setWeights((prev) => ({
                          ...prev,
                          [req.code]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-[#CBD5E1] rounded-md"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="px-6 py-4 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
          {error ? (
            <p className="text-xs font-medium text-[#B91C1C]" role="alert">
              {error}
            </p>
          ) : (
            <p className="text-xs text-[#64748B]">
              Results are generated in the agreed JSON contract and logged to the SHA-256 audit chain.
            </p>
          )}
          <button
            type="submit"
            disabled={processingStage !== null}
            className="px-5 py-2 rounded-md bg-[#1E3A8A] hover:bg-[#1E40AF] text-white text-[13px] font-medium disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {mode === 'bidder' ? 'Run Compliance Verification' : 'Save Tender & Rules'}
          </button>
        </div>
      </form>
    </div>
  );
};
