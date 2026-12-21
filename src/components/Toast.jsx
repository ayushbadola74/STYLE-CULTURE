import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export default function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  if (!message) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-[#181818] text-[#EFEDE8] px-5 py-3.5 shadow-2xl border border-[#333333] animate-fade-in text-xs uppercase tracking-widest font-medium">
      {type === 'success' ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
      ) : (
        <AlertCircle className="w-4 h-4 text-amber-400" />
      )}
      <span>{message}</span>
      <button onClick={onClose} className="ml-3 text-[#777777] hover:text-[#EFEDE8] transition-colors">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
