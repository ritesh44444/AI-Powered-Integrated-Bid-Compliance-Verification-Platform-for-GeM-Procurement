import React from 'react';
import { AlertTriangle, Check, Info, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useWorkspace();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)] no-print"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const iconMap = {
          success: <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />,
          warning: <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />,
          error: <X className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />,
          info: <Info className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />,
        };
        return (
          <div
            key={toast.id}
            role="status"
            className="flex items-start gap-3 bg-white border border-[#CBD5E1] rounded-md px-4 py-3 text-sm text-[#0F172A] shadow-sm"
          >
            {iconMap[toast.kind]}
            <div className="flex-1 min-w-0">
              <p className="font-medium text-[13px] leading-snug">{toast.title}</p>
              {toast.detail && (
                <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                  {toast.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#64748B] hover:text-[#0F172A] p-0.5 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
