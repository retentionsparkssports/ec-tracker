import React from 'react';
import { CalendarX2 } from 'lucide-react';
import { TaskCard } from '../components/TaskCard';
import { TaskClickType } from '../types/ec';
import { TaskCardData, TaskSummary, formatTaskSummary } from '../utils/taskStatus';

interface TasksPageProps {
  cards: TaskCardData[];
  summary: TaskSummary;
  todayStr: string;
  onTaskClick: (trialId: string, taskType: TaskClickType) => void;
  onUndoTaskClick: (trialId: string, taskType: TaskClickType) => void;
}

export const TasksPage: React.FC<TasksPageProps> = ({
  cards,
  summary,
  todayStr,
  onTaskClick,
  onUndoTaskClick,
}) => (
  <div className="space-y-4">
    <header className="pt-1">
      <h1 className="text-xl font-bold text-[#0F2544] tracking-tight">Tugas Hari Ini</h1>
      <p className="text-sm font-semibold text-slate-600 mt-0.5 tabular-nums">
        {formatTaskSummary(summary)}
      </p>
    </header>

    {cards.length === 0 ? (
      <div className="rounded-2xl bg-white border border-slate-200/80 p-8 text-center">
        <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
          <CalendarX2 className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="mt-3 text-sm font-semibold text-[#0F2544]">Belum ada booking</p>
        <p className="mt-1 text-xs text-slate-500">
          Booking dengan jadwal trial mulai 2 bulan lalu akan tampil di sini.
        </p>
      </div>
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
    )}

    <p className="text-[11px] text-slate-400 text-center pt-1 pb-2 leading-relaxed">
      Tombol hijau berarti tugas sudah diklik, bukan bukti pesan WhatsApp terkirim.
      WA Confirm mengikuti data sheet.
    </p>
  </div>
);
