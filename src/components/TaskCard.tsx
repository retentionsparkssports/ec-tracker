import React from 'react';
import { Calendar, Check, Clock, MapPin, MessageCircle, Phone, SquareCheck, X } from 'lucide-react';
import { TaskClickType, TaskTrial, TaskType } from '../types/ec';
import { formatIndonesianFullDate } from '../utils/dateUtils';
import { TaskButton, TaskCardData, TaskState, formatDayLabel } from '../utils/taskStatus';
import {
  buildTaskMessage,
  buildWhatsappUrl,
  formatWhatsappDisplay,
  validateIndonesianWhatsappNumber,
} from '../utils/whatsappUtils';
import { BadgeTone, StatusBadge } from './StatusBadge';

interface TaskCardProps {
  card: TaskCardData;
  todayStr: string;
  onTaskClick: (trialId: string, taskType: TaskClickType) => void;
  onUndoTaskClick: (trialId: string, taskType: TaskClickType) => void;
}

const TASK_LABELS: Record<TaskType, string> = {
  wa_confirm: 'WA Confirm',
  book_confirm: 'Kirim Book Confirm',
  h3_reminder: 'H-3 Reminder',
  h1_reminder: 'H-1 Reminder',
  fu_after_trial: 'FU Setelah Trial',
};

const STATE_LABELS: Record<TaskState, string> = {
  locked: 'Belum waktunya',
  todo: 'Perlu dikerjakan',
  done: 'Selesai',
  missed: 'Terlewat',
};

const STATE_STYLES: Record<TaskState, string> = {
  locked: 'bg-slate-100 text-slate-500 border-slate-200',
  todo: 'bg-rose-600 text-white border-rose-600',
  done: 'bg-emerald-700 text-white border-emerald-700',
  missed: 'bg-slate-100 text-slate-500 border-slate-200',
};

const ATTENDANCE_TONES: Record<NonNullable<TaskTrial['attendance']>, BadgeTone> = {
  Hadir: 'green',
  'Tidak Hadir': 'red',
  'Belum Hadir': 'yellow',
};

const BUTTON_BASE =
  'w-full min-h-[64px] px-3 py-2 rounded-xl border text-left flex items-center gap-2';
const BUTTON_INTERACTIVE =
  'transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#0F2544]';

function TaskAction({
  button: { type, state, click },
  trial,
  todayStr,
  onTaskClick,
  onUndoTaskClick,
}: {
  button: TaskButton;
  trial: TaskTrial;
  todayStr: string;
  onTaskClick: TaskCardProps['onTaskClick'];
  onUndoTaskClick: TaskCardProps['onUndoTaskClick'];
}) {
  const isClickable =
    state === 'todo' ||
    // Pengingat yang sudah hijau masih bisa membuka WhatsApp lagi.
    (state === 'done' && type !== 'wa_confirm' && type !== 'book_confirm');
  const whatsappUrl =
    isClickable && type !== 'book_confirm'
      ? buildWhatsappUrl(trial.parentWhatsapp, buildTaskMessage(type, trial, todayStr))
      : null;

  const Icon =
    state === 'done'
      ? Check
      : state === 'locked'
        ? Clock
        : state === 'missed'
          ? X
          : type === 'book_confirm'
            ? SquareCheck
            : MessageCircle;
  const content = (
    <>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-xs font-bold leading-tight">{TASK_LABELS[type]}</span>
        <span className="block text-[11px] leading-tight mt-0.5">{STATE_LABELS[state]}</span>
      </span>
    </>
  );
  const className = `${BUTTON_BASE} ${STATE_STYLES[state]}`;

  let action: React.ReactNode;
  if (whatsappUrl) {
    action = (
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          if (state === 'todo' && type !== 'wa_confirm') onTaskClick(trial.id, type);
        }}
        className={`${className} ${BUTTON_INTERACTIVE}`}
      >
        {content}
      </a>
    );
  } else if (type === 'book_confirm' && isClickable) {
    action = (
      <button
        type="button"
        onClick={() => onTaskClick(trial.id, type)}
        className={`${className} ${BUTTON_INTERACTIVE}`}
      >
        {content}
      </button>
    );
  } else {
    // Abu, Terlewat, hijau tanpa aksi, atau pembuka WA dengan nomor tidak valid.
    action = (
      <button
        type="button"
        disabled
        className={`${className} cursor-not-allowed ${isClickable ? 'opacity-50' : ''}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div>
      {action}
      {click && type !== 'wa_confirm' && (
        <button
          type="button"
          onClick={() => onUndoTaskClick(trial.id, type)}
          aria-label={`Batal ${TASK_LABELS[type]}`}
          className="min-h-[32px] px-3 text-[11px] font-semibold text-slate-500 underline underline-offset-2 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544] rounded-lg"
        >
          Batal
        </button>
      )}
    </div>
  );
}

export const TaskCard: React.FC<TaskCardProps> = ({
  card: { trial, daysUntil, buttons },
  todayStr,
  onTaskClick,
  onUndoTaskClick,
}) => {
  const hasValidWhatsapp = validateIndonesianWhatsappNumber(trial.parentWhatsapp);

  return (
    <article
      className={`rounded-2xl bg-white border border-slate-200/80 p-4 shadow-2xs ${
        trial.isCancelled ? 'opacity-75' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-slate-500">Booking Details</h2>
        <div className="flex flex-wrap items-center gap-2">
          {trial.isCancelled && <StatusBadge label="Cancelled" tone="red" icon="x" />}
          <StatusBadge
            label={trial.attendance ?? 'Belum Update'}
            tone={trial.attendance ? ATTENDANCE_TONES[trial.attendance] : 'neutral'}
          />
          <StatusBadge label={formatDayLabel(daysUntil)} tone="neutral" mono />
        </div>
      </div>

      <h3 className="mt-2 text-base font-bold text-[#0F2544] leading-snug break-words">
        {trial.childName || '(Nama anak tidak tersedia)'}
      </h3>
      <p className="text-xs text-slate-600 mt-0.5 break-words">
        Orang tua: <span className="font-medium text-slate-800">{trial.parentName}</span>
      </p>

      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-800">
        <div className="flex items-start gap-2">
          <MapPin className="w-3.5 h-3.5 mt-px text-slate-400 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {trial.centerName} · <span className="font-semibold">{trial.businessUnit}</span>
          </span>
        </div>
        <div className="flex items-start gap-2">
          <Calendar className="w-3.5 h-3.5 mt-px text-slate-400 shrink-0" aria-hidden="true" />
          <span className="tabular-nums font-medium">
            {formatIndonesianFullDate(trial.trialDate)}
            {trial.trialTime && ` · ${trial.trialTime}`}
          </span>
        </div>
        <div className="flex items-start gap-2">
          <Phone className="w-3.5 h-3.5 mt-px text-slate-400 shrink-0" aria-hidden="true" />
          <span className={hasValidWhatsapp ? 'tabular-nums' : 'tabular-nums text-rose-600'}>
            {formatWhatsappDisplay(trial.parentWhatsapp)}
            {!hasValidWhatsapp && ' (nomor WhatsApp tidak valid, tombol WA nonaktif)'}
          </span>
        </div>
      </div>

      {buttons.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
          {buttons.map((button) => (
            <TaskAction
              key={button.type}
              button={button}
              trial={trial}
              todayStr={todayStr}
              onTaskClick={onTaskClick}
              onUndoTaskClick={onUndoTaskClick}
            />
          ))}
        </div>
      )}
    </article>
  );
};
