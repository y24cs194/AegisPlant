import React, { useMemo, useState } from 'react';
import { Bot, Send, ArrowUpRight, Loader2, CheckCircle2, ShoppingCart } from 'lucide-react';
import type { AIRecommendation, PartForecast } from '../types';
import { StatusLabel } from './StatusText';
import { formatINR } from '../utils/currency';

interface RecommendationsAssistantModuleProps {
  recommendations: AIRecommendation[];
  parts: PartForecast[];
  onInspectAsset: (type: 'part' | 'machine', id: string) => void;
  onScheduleMaintenance: (machineId: string, taskTitle: string, priority: string) => Promise<void>;
  onCreatePurchaseOrder: (partId: string, supplierId: string | undefined, qty: number, unitPrice: number) => Promise<string>;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  engineLabel?: string;
  isError?: boolean;
}

const SUGGESTED_QUESTIONS = [
  'Which spare parts should we reorder?',
  'Which machine requires immediate maintenance?',
  'Which machines have the highest breakdown risk?',
  'Which suppliers have delivery delays?',
  'Which Vital spare parts are at risk?',
  'How can we reduce inventory costs in INR?',
];

export const RecommendationsAssistantModule: React.FC<RecommendationsAssistantModuleProps> = ({
  recommendations,
  parts,
  onInspectAsset,
  onScheduleMaintenance,
  onCreatePurchaseOrder,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [scheduledIds, setScheduledIds] = useState<Record<string, boolean>>({});
  const [orderedIds, setOrderedIds] = useState<Record<string, string>>({});
  const [confirmRec, setConfirmRec] = useState<AIRecommendation | null>(null);
  const [executingAction, setExecutingAction] = useState(false);

  const [question, setQuestion] = useState('');
  const [loadingChat, setLoadingChat] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask any operational question about spare part shortages, incoming purchase orders, machine maintenance urgency vs. feasibility, breakdown risks, or INR inventory savings. Historical facts are strictly separated from ML predictions, and actions require your explicit confirmation.',
      engineLabel: 'AegisPlant Decision Support',
    },
  ]);

  const filteredRecs = useMemo(() => {
    return recommendations.filter((r) => {
      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      if (priorityFilter !== 'All' && r.priority !== priorityFilter) return false;
      return true;
    });
  }, [recommendations, categoryFilter, priorityFilter]);

  const sendQuestion = async (qText: string, mode: 'auto' | 'local' = 'auto') => {
    const trimmed = qText.trim();
    if (!trimmed || loadingChat) return;

    if (mode === 'auto') {
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setQuestion('');
    }
    setLoadingChat(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: data.error || 'Failed to query AI assistant.',
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.answer,
            engineLabel: data.engine_label,
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: (err as Error).message || 'Network error reaching assistant service.',
          isError: true,
        },
      ]);
    } finally {
      setLoadingChat(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmRec) return;
    setExecutingAction(true);
    try {
      if (confirmRec.target_type === 'machine') {
        await onScheduleMaintenance(confirmRec.target_id, confirmRec.title, confirmRec.priority);
        setScheduledIds((prev) => ({ ...prev, [confirmRec.id]: true }));
      } else {
        const part = parts.find((p) => p.id === confirmRec.target_id);
        if (part) {
          const qty = Math.max(1, part.recommended_reorder_qty || part.dynamic_reorder_point);
          const poId = await onCreatePurchaseOrder(part.id, part.supplier_id, qty, part.unit_cost);
          setOrderedIds((prev) => ({ ...prev, [confirmRec.id]: poId }));
        }
      }
      setConfirmRec(null);
    } finally {
      setExecutingAction(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 7 Cols: Explainable AI Recommendation Engine Feed */}
      <div className="xl:col-span-7 space-y-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Actionable Plant Recommendations ({filteredRecs.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synthesized from ML forecasts, incoming POs, machine urgency vs. feasibility, and INR cost impact
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter recommendation category"
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              {['All', 'Procurement', 'Maintenance', 'Supplier Risk', 'Inventory Cost', 'Downtime Prevention'].map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Categories' : c}
                </option>
              ))}
            </select>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Filter recommendation priority"
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
            >
              {['All', 'Critical', 'High', 'Medium', 'Low'].map((p) => (
                <option key={p} value={p}>
                  {p === 'All' ? 'All Priorities' : p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Explicit User Confirmation Banner before consequential actions */}
        {confirmRec && (
          <div className="bg-amber-50 border border-amber-200 text-amber-950 rounded-lg p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-semibold">Confirmation Required</div>
              <div className="mt-0.5">
                {confirmRec.target_type === 'machine'
                  ? `Schedule Preventive Maintenance for ${confirmRec.target_id}: "${confirmRec.title}"?`
                  : (() => {
                      const part = parts.find((p) => p.id === confirmRec.target_id);
                      const qty = part ? Math.max(1, part.recommended_reorder_qty || part.dynamic_reorder_point) : 1;
                      const cost = part ? formatINR(qty * part.unit_cost) : '₹0';
                      return `Create Purchase Order for ${qty} units of ${confirmRec.target_id} (${cost})?`;
                    })()}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleConfirmAction}
                disabled={executingAction}
                className="px-3 py-1.5 font-medium text-white bg-slate-900 hover:bg-cyan-700 rounded-md disabled:opacity-50"
              >
                {executingAction ? 'Executing...' : 'Confirm & Execute'}
              </button>
              <button
                onClick={() => setConfirmRec(null)}
                className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {filteredRecs.map((rec) => {
            const canOrderPo =
              rec.target_type === 'part' &&
              rec.category === 'Procurement' &&
              parts.some((p) => p.id === rec.target_id && p.recommended_reorder_qty > 0);
            return (
              <div key={rec.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <span className="font-mono font-medium text-cyan-800">{rec.use_case_id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{rec.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-700">{rec.target_id}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 mt-1">{rec.title}</h3>
                  </div>
                  <StatusLabel value={rec.priority} showIcon />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <div className="font-semibold text-slate-700 mb-0.5">Reason</div>
                    <p className="text-slate-600 leading-relaxed">{rec.reason}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-700 mb-0.5">Suggested Action</div>
                    <p className="text-slate-600 leading-relaxed">{rec.suggested_action}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-emerald-800 mb-0.5">Expected Benefit</div>
                    <p className="text-emerald-700 leading-relaxed">{rec.expected_benefit}</p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                  {rec.target_type === 'machine' && (
                    <button
                      onClick={() => setConfirmRec(rec)}
                      disabled={scheduledIds[rec.id]}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-cyan-700 disabled:bg-emerald-700 transition-colors"
                    >
                      {scheduledIds[rec.id] ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Scheduled</span>
                        </>
                      ) : (
                        <span>Schedule Maintenance</span>
                      )}
                    </button>
                  )}
                  {canOrderPo && (
                    <button
                      onClick={() => setConfirmRec(rec)}
                      disabled={Boolean(orderedIds[rec.id])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-cyan-700 disabled:bg-emerald-700 transition-colors"
                    >
                      {orderedIds[rec.id] ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Issued {orderedIds[rec.id]}</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>Raise PO</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    onClick={() => onInspectAsset(rec.target_type, rec.target_id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:border-cyan-600 hover:text-cyan-700 transition-colors"
                  >
                    <span>Inspect {rec.target_id}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right 5 Cols: Interactive AI Assistant */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg flex flex-col xl:sticky xl:top-20 max-h-[760px]">
        <div className="px-5 py-4 bg-slate-900 text-white rounded-t-lg flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-cyan-500/20 border border-cyan-400/30 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Interactive Plant AI Assistant</h2>
            <p className="text-xs text-slate-400">
              Grounded in live SQLite records, ML forecasts & INR ₹ economics
            </p>
          </div>
        </div>

        {/* Suggested Prompts */}
        <div className="p-3 bg-slate-50 border-b border-slate-200">
          <div className="text-[11px] font-medium text-slate-500 mb-2">Quick operational queries</div>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                onClick={() => sendQuestion(q)}
                disabled={loadingChat}
                className="text-left text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-slate-700 hover:border-cyan-600 hover:text-cyan-800 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[300px]">
          {messages.map((m, idx) => {
            const lastUserMsg = [...messages.slice(0, idx)].reverse().find((x) => x.role === 'user');
            return (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-slate-900 text-white'
                      : m.isError
                      ? 'bg-red-50 border border-red-200 text-red-800'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {m.text}
                  {m.isError && lastUserMsg && (
                    <div className="mt-2 pt-2 border-t border-red-200 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => sendQuestion(lastUserMsg.text, 'local')}
                        disabled={loadingChat}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-900 text-white rounded hover:bg-cyan-700 transition-colors"
                      >
                        Answer with Local Python Engine
                      </button>
                    </div>
                  )}
                </div>
                {m.engineLabel && (
                  <span className="text-[11px] text-slate-400 mt-1 px-1">{m.engineLabel}</span>
                )}
              </div>
            );
          })}
          {loadingChat && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-600" />
              <span>Analyzing live plant inventory and machine metrics...</span>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(question);
          }}
          className="p-3 border-t border-slate-200 flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about reorders, machine urgency vs feasibility, or INR savings..."
            className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-cyan-600"
          />
          <button
            type="submit"
            disabled={loadingChat || !question.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-cyan-700 hover:bg-cyan-800 rounded-md transition-colors disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
};
