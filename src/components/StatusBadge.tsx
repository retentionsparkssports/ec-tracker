import React from 'react';
import { Check, Clock, AlertCircle, X } from 'lucide-react';

export type BadgeTone = 'green' | 'yellow' | 'red' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone: BadgeTone;
  icon?: 'check' | 'clock' | 'alert' | 'x' | 'none';
  mono?: boolean;
}

const TONE_STYLES: Record<BadgeTone, string> = {
  green: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  yellow: 'bg-amber-50 text-amber-800 border-amber-200/90',
  red: 'bg-rose-50 text-rose-800 border-rose-200/80',
  neutral: 'bg-slate-100 text-slate-600 border-slate-200/80',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone,
  icon = 'none',
  mono = false,
}) => {
  const renderIcon = () => {
    const cls = 'w-3.5 h-3.5 shrink-0';
    switch (icon) {
      case 'check':
        return <Check className={cls} aria-hidden="true" />;
      case 'clock':
        return <Clock className={cls} aria-hidden="true" />;
      case 'alert':
        return <AlertCircle className={cls} aria-hidden="true" />;
      case 'x':
        return <X className={cls} aria-hidden="true" />;
      default:
        return null;
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
        TONE_STYLES[tone]
      } ${mono ? 'font-mono tabular-nums' : ''}`}
    >
      {renderIcon()}
      <span>{label}</span>
    </span>
  );
};
