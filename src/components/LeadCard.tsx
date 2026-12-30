import React from 'react';
import { Phone } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { TaskAction } from './TaskCard';
import { LeadClickType } from '../types/ec';
import { formatIndonesianFullDate } from '../utils/dateUtils';
import { formatWhatsappDisplay, validateIndonesianWhatsappNumber } from '../utils/whatsappUtils';
import { LeadCardData, formatChildDobLine, formatLeadFooter } from '../utils/leadTasks';
import { formatDayLabel } from '../utils/taskStatus';

interface LeadCardProps {
  card: LeadCardData;
  todayStr: string;
  onTaskClick: (leadId: string, taskType: LeadClickType) => void;
  onUndoTaskClick: (leadId: string, taskType: LeadClickType) => void;
}

export const LeadCard: React.FC<LeadCardProps> = ({
  card: { lead, day, buttons },
  todayStr,
  onTaskClick,
  onUndoTaskClick,
}) => {
  const hasValidWhatsapp = validateIndonesianWhatsappNumber(lead.parentWhatsapp);
  const footer = formatLeadFooter(lead);
  const notes = lead.notes.trim();

  return (
    <article className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-slate-500">Detail Leads</h2>
        {/* Hari ke-n dari FTS (H+1 sampai H+6). */}
        <StatusBadge label={formatDayLabel(-day)} tone="neutral" mono />
      </div>

      <h3 className="mt-2 text-base font-bold text-[#0F2544] leading-snug break-words">
        {lead.parentName.trim() === '' ? '-' : lead.parentName.trim()}
      </h3>

      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-800">
        <p>
          <span className="text-slate-500">Tgl Submit Leads: </span>
          <span className="font-medium">{formatIndonesianFullDate(lead.ftsDate)}</span>
        </p>
        <p className="break-words">
          <span className="text-slate-500">Anak: </span>
          <span className="font-medium">{formatChildDobLine(lead.childName, lead.dob)}</span>
        </p>
        {notes && (
          <p className="break-words whitespace-pre-line [overflow-wrap:anywhere] text-slate-700">
            <span className="text-slate-500">Notes: </span>
            {notes}
          </p>
        )}
        <div className="flex items-start gap-2">
          <Phone className="w-3.5 h-3.5 mt-px text-slate-400 shrink-0" aria-hidden="true" />
          <span className={hasValidWhatsapp ? 'tabular-nums' : 'tabular-nums text-rose-600'}>
            {formatWhatsappDisplay(lead.parentWhatsapp)}
            {!hasValidWhatsapp && ' (nomor WhatsApp tidak valid, tombol WA nonaktif)'}
          </span>
        </div>
        {footer && <p className="break-words text-slate-600">{footer}</p>}
      </div>

      {buttons.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
          {buttons.map((button) => (
            <TaskAction
              key={button.type}
              button={button}
              trial={lead}
              todayStr={todayStr}
              onTaskClick={(id, type) => onTaskClick(id, type as LeadClickType)}
              onUndoTaskClick={(id, type) => onUndoTaskClick(id, type as LeadClickType)}
            />
          ))}
        </div>
      )}
    </article>
  );
};
