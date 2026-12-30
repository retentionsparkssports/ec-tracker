import React, { useState } from 'react';
import { CalendarX2 } from 'lucide-react';
import { LeadCard } from '../components/LeadCard';
import { TaskCard } from '../components/TaskCard';
import { LeadClickType, TaskClickType } from '../types/ec';
import { LeadCardData, LeadSummary, formatLeadSummary } from '../utils/leadTasks';
import { TaskCardData, TaskSummary, formatTaskSummary } from '../utils/taskStatus';

export type TasksSection = 'booking' | 'leads';

interface TasksPageProps {
  cards: TaskCardData[];
  summary: TaskSummary;
  leadCards: LeadCardData[] | null;
  leadSummary: LeadSummary | null;
  leadsError: string | null;
  onRetryLeads: () => void;
  todayStr: string;
  onTaskClick: (trialId: string, taskType: TaskClickType) => void;
  onUndoTaskClick: (trialId: string, taskType: TaskClickType) => void;
  onLeadClick: (leadId: string, taskType: LeadClickType) => void;
  onUndoLeadClick: (leadId: string, taskType: LeadClickType) => void;
  /** Section awal; dipakai tes. */
  initialSection?: TasksSection;
}

function EmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 p-8 text-center">
      <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
        <CalendarX2 className="w-5 h-5" aria-hidden="true" />
      </div>
      <p className="mt-3 text-sm font-semibold text-[#0F2544]">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function SectionTab({
  label,
  count,
  selected,
  onSelect,
}: {
  label: string;
  count: number | null;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`flex-1 min-h-[44px] px-3 rounded-xl text-sm font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544] ${
        selected
          ? 'bg-[#0F2544] text-white border-[#0F2544]'
          : 'bg-white text-slate-600 border-slate-200'
      }`}
    >
      {label}
      {count !== null && count > 0 && (
        <span
          className={`ml-2 inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full text-[11px] tabular-nums ${
            selected ? 'bg-white text-[#0F2544]' : 'bg-rose-600 text-white'
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

export const TasksPage: React.FC<TasksPageProps> = ({
  cards,
  summary,
  leadCards,
  leadSummary,
  leadsError,
  onRetryLeads,
  todayStr,
  onTaskClick,
  onUndoTaskClick,
  onLeadClick,
  onUndoLeadClick,
  initialSection = 'booking',
}) => {
  const [section, setSection] = useState<TasksSection>(initialSection);

  return (
    <div className="space-y-4">
      <header className="pt-1">
        <h1 className="text-xl font-bold text-[#0F2544] tracking-tight">Tugas Hari Ini</h1>
        <p className="text-sm font-semibold text-slate-600 mt-0.5 tabular-nums">
          {section === 'booking'
            ? formatTaskSummary(summary)
            : leadSummary
              ? formatLeadSummary(leadSummary)
              : 'Memuat Tugas Leads...'}
        </p>
      </header>

      <div className="flex gap-2" role="group" aria-label="Jenis tugas">
        <SectionTab
          label="Tugas Booking"
          count={summary.taskCount}
          selected={section === 'booking'}
          onSelect={() => setSection('booking')}
        />
        <SectionTab
          label="Tugas Leads"
          count={leadSummary?.taskCount ?? null}
          selected={section === 'leads'}
          onSelect={() => setSection('leads')}
        />
      </div>

      {section === 'booking' &&
        (cards.length === 0 ? (
          <EmptyState
            title="Belum ada tugas booking"
            hint="Booking dengan jadwal trial hari ini dan seterusnya akan tampil di sini. Yang sudah lewat ada di Hasil."
          />
        ) : (
          <div className="space-y-3">
            {cards.map((card) => (
              <TaskCard
                key={card.trial.id}
                card={card}
                todayStr={todayStr}
                onTaskClick={onTaskClick}
                onUndoTaskClick={onUndoTaskClick}
              />
            ))}
          </div>
        ))}

      {section === 'leads' && leadsError && (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center">
          <p className="text-sm font-bold text-red-600">Gagal Memuat Tugas Leads</p>
          <p className="text-xs text-slate-500 mt-2">{leadsError}</p>
          <button
            type="button"
            onClick={onRetryLeads}
            className="mt-4 px-5 py-2.5 rounded-xl bg-[#0F2544] text-white text-sm font-semibold"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {section === 'leads' && !leadsError && !leadCards && (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
          <p className="text-sm font-semibold text-[#0F2544]">Memuat Tugas Leads...</p>
        </div>
      )}

      {section === 'leads' &&
        !leadsError &&
        leadCards &&
        (leadCards.length === 0 ? (
          <EmptyState
            title="Belum ada leads"
            hint="Leads dengan tanggal submit H+1 sampai H+6 akan tampil di sini."
          />
        ) : (
          <div className="space-y-3">
            {leadCards.map((card) => (
              <LeadCard
                key={card.lead.id}
                card={card}
                todayStr={todayStr}
                onTaskClick={onLeadClick}
                onUndoTaskClick={onUndoLeadClick}
              />
            ))}
          </div>
        ))}

      <p className="text-[11px] text-slate-400 text-center pt-1 pb-2 leading-relaxed">
        Tombol hijau berarti tugas sudah diklik, bukan bukti pesan WhatsApp terkirim.
        WA Confirm mengikuti data sheet.
      </p>
    </div>
  );
};
