import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, TrendingUp } from 'lucide-react';
import type { CriticalityLevel, PriorityLevel, RiskLevel, StockStatus } from '../types';

type LabelTone = 'critical' | 'high' | 'medium' | 'low' | 'optimal' | 'neutral';

function resolveTone(value: string): LabelTone {
  const v = value.toLowerCase();
  if (v.includes('critical')) return 'critical';
  if (v.includes('high') || v.includes('low stock')) return 'high';
  if (v.includes('medium') || v.includes('moderate') || v.includes('reorder')) return 'medium';
  if (v.includes('optimal') || v.includes('operational') || v.includes('completed') || v === 'low' || v === 'low priority' || v === 'low risk') {
    return 'optimal';
  }
  if (v.includes('overstocked') || v.includes('standby')) return 'neutral';
  return 'medium';
}

const TONE_STYLES: Record<LabelTone, string> = {
  critical: 'text-red-700 bg-red-50 border-red-200',
  high: 'text-amber-800 bg-amber-50 border-amber-200',
  medium: 'text-cyan-800 bg-cyan-50 border-cyan-200',
  low: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  optimal: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  neutral: 'text-slate-700 bg-slate-100 border-slate-200',
};

export const StatusLabel: React.FC<{
  value: PriorityLevel | RiskLevel | StockStatus | CriticalityLevel | string;
  showIcon?: boolean;
}> = ({ value, showIcon = false }) => {
  const tone = resolveTone(value);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium border rounded whitespace-nowrap shrink-0 ${TONE_STYLES[tone]}`}
    >
      {showIcon && tone === 'critical' && <ShieldAlert className="w-3.5 h-3.5 shrink-0" />}
      {showIcon && tone === 'high' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
      {showIcon && tone === 'medium' && <Clock className="w-3.5 h-3.5 shrink-0" />}
      {showIcon && tone === 'optimal' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      {showIcon && tone === 'neutral' && <TrendingUp className="w-3.5 h-3.5 shrink-0" />}
      <span>{value}</span>
    </span>
  );
};

export function healthBarColor(score: number): string {
  if (score >= 78) return 'bg-emerald-600';
  if (score >= 60) return 'bg-cyan-600';
  if (score >= 45) return 'bg-amber-500';
  return 'bg-red-600';
}

export function healthTextColor(score: number): string {
  if (score >= 78) return 'text-emerald-700';
  if (score >= 60) return 'text-cyan-700';
  if (score >= 45) return 'text-amber-700';
  return 'text-red-700';
}
