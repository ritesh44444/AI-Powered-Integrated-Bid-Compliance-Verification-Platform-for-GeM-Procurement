import React, { useState } from 'react';
import { RotateCcw, Server, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { testBackendHealth } from '../services/complianceApi';

export const BackendModal: React.FC = () => {
  const {
    backendModalOpen,
    setBackendModalOpen,
    apiBaseUrl,
    dataSource,
    updateApiBaseUrl,
    resetDemoData,
  } = useWorkspace();

  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  React.useEffect(() => {
    if (backendModalOpen) {
      setUrlDraft(apiBaseUrl);
      setTestResult(null);
    }
  }, [backendModalOpen, apiBaseUrl]);

  if (!backendModalOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    const result = await testBackendHealth(urlDraft);
    setTestResult(result);
    setTesting(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateApiBaseUrl(urlDraft);
    setBackendModalOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backend-modal-title"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-lg max-w-lg w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <Server className="w-4 h-4 text-[#1E3A8A]" />
            <h2
              id="backend-modal-title"
              className="font-display font-semibold text-base text-[#0F172A]"
            >
              Backend API Adapter
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setBackendModalOpen(false)}
            aria-label="Close modal"
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5">
          <div className="text-[13px] text-[#475569] leading-relaxed">
            Active data source:{' '}
            <span className="font-medium text-[#0F172A]">
              {dataSource === 'api' ? 'Live FastAPI Backend' : 'Sample Fallback Fixtures'}
            </span>
            . When Member 1 deploys FastAPI, enter its base URL below to switch from
            fallback data with zero UI changes.
          </div>

          <div className="space-y-2">
            <label
              htmlFor="fastapi-url"
              className="block text-xs font-medium text-[#334155]"
            >
              FastAPI Base URL (no API keys)
            </label>
            <div className="flex gap-2">
              <input
                id="fastapi-url"
                type="url"
                placeholder="http://localhost:8000"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 text-[13px] font-mono border border-[#CBD5E1] rounded-md bg-white text-[#0F172A] placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || !urlDraft.trim()}
                className="px-3.5 py-2 text-xs font-medium border border-[#CBD5E1] rounded-md bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#0F172A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {testing ? 'Checking…' : 'Test /health'}
              </button>
            </div>
            <p className="text-xs text-[#64748B]">
              Expected endpoints: <span className="font-mono">/api/tenders</span>,{' '}
              <span className="font-mono">/api/bidders</span>,{' '}
              <span className="font-mono">/api/audit</span>. Leave blank for fallback mode.
            </p>
          </div>

          {testResult && (
            <div
              className={`px-3.5 py-2.5 rounded-md border text-xs ${
                testResult.ok
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                  : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
              }`}
            >
              {testResult.message}
            </div>
          )}

          <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={async () => {
                await resetDemoData();
                setBackendModalOpen(false);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset sample data</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBackendModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-[#1E3A8A] hover:bg-[#1E40AF] text-white rounded-md cursor-pointer whitespace-nowrap"
              >
                Save & Sync
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
