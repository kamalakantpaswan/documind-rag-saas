import React, { useState } from 'react';
import { Check, Crown, Loader2, X } from 'lucide-react';

export default function PlanModal({ currentPlan, onSwitchPlan, onClose }) {
  const [loading, setLoading] = useState(false);

  async function handleSelect(plan) {
    setLoading(true);
    try {
      await onSwitchPlan(plan);
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-bold text-white">SaaS Workspace Plans</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Demo billing toggle — test Free vs Pro tenant quotas instantaneously.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className={`p-5 rounded-xl border ${
              currentPlan === 'free'
                ? 'border-indigo-500 bg-indigo-500/5'
                : 'border-slate-800 bg-slate-950/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white">Free Starter</h3>
              <span className="text-lg font-bold text-white">$0</span>
            </div>
            <ul className="mt-4 space-y-2 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Up to 3 indexed PDFs
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400" /> 25 AI RAG queries / day
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Page citations & PDF viewer
              </li>
            </ul>
            <button
              type="button"
              disabled={loading || currentPlan === 'free'}
              onClick={() => handleSelect('free')}
              className="mt-5 w-full py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              {currentPlan === 'free' ? 'Current Plan' : 'Switch to Free'}
            </button>
          </div>

          <div
            className={`p-5 rounded-xl border ${
              currentPlan === 'pro'
                ? 'border-amber-500 bg-amber-500/5'
                : 'border-indigo-500/40 bg-slate-950/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white inline-flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-amber-400" /> Pro SaaS
              </h3>
              <span className="text-lg font-bold text-white">
                $19<span className="text-xs font-normal text-slate-400">/mo</span>
              </span>
            </div>
            <ul className="mt-4 space-y-2 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-amber-400" /> Up to 50 indexed PDFs
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-amber-400" /> 500 AI RAG queries / day
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-amber-400" /> Priority Gemini vector retrieval
              </li>
            </ul>
            <button
              type="button"
              disabled={loading || currentPlan === 'pro'}
              onClick={() => handleSelect('pro')}
              className="mt-5 w-full py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {currentPlan === 'pro' ? 'Current Plan' : 'Activate Pro (Demo)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
