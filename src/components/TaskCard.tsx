import React from 'react';
import { AlertCircle, Calendar, Check, Clock, MessageCircle, Phone, SquareCheck, X } from 'lucide-react';
import { LeadClickType, TaskClickType, TaskTrial, TaskType } from '../types/ec';
import { formatTaskScheduleLine } from '../utils/taskCardDisplay';
import { ButtonType, TaskButton, TaskCardData, TaskState, formatDayLabel } from '../utils/taskStatus';
import {
  buildLeadsMessage,
  buildTaskMessage,
  buildWhatsappUrl,
  formatWhatsappDisplay,
  validateIndonesianWhatsappNumber,
} from '../utils/whatsappUtils';
import { NameBlock } from './NameBlock';
import { BadgeTone, StatusBadge } from './StatusBadge';

/** Data minimum yang dipakai tombol tugas; dipakai juga oleh kartu Hasil. */
export type TaskActionTrial = Pick<
  TaskTrial,
  'id' | 'parentWhatsapp' | 'childName' | 'trialDate' | 'trialTime' | 'attendance'
>;

/** Data minimum tombol: Booking memakai semua field, tombol Leads hanya id, nomor, dan nama anak. */
type TaskActionTarget = Pick<TaskActionTrial, 'id' | 'parentWhatsapp' | 'childName'> &
  Partial<Pick<TaskActionTrial, 'trialDate' | 'trialTime' | 'attendance'>>;

const LEAD_TYPES: ReadonlySet<ButtonType> = new Set<LeadClickType>([
  'leads_fu_h1',
  'leads_fu_h3',
  'leads_fu_h5',
]);

function isLeadType(type: ButtonType): type is LeadClickType {
  return LEAD_TYPES.has(type);
}

interface TaskCardProps {
  card: TaskCardData;
  todayStr: string;
  onTaskClick: (trialId: string, taskType: TaskClickType) => void;
  onUndoTaskClick: (trialId: string, taskType: TaskClickType) => void;
}

/** Pada Hari H, H-1 yang belum diklik berstatus Terlewat (tombol Hari H Reminder menggantikannya). */
export const H1_MISSED_LABEL =
  'H-1 Reminder terlewat, ingatkan sekarang melalui tombol Hari H Reminder';

const TASK_LABELS: Record<ButtonType, string> = {
  wa_confirm: 'WA Confirm',
  book_confirm: 'Kirim Book Confirm',
  h3_reminder: 'H-3 Reminder',
  h1_reminder: 'H-1 Reminder',
  h0_reminder: 'Hari H Reminder',
  leads_fu_h1: 'FU Leads H+1',
  leads_fu_h3: 'FU Leads H+3',
  leads_fu_h5: 'FU Leads H+5',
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
  'Menunggu Trial': 'yellow',
};

const BUTTON_BASE =
  'w-full min-h-[64px] px-3 py-2 rounded-xl border text-left flex items-center gap-2';
const BUTTON_INTERACTIVE =
  'transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#0F2544]';

export function TaskAction({
  button: { type, state, click, canUndo },
  trial,
  todayStr,
  onTaskClick,
  onUndoTaskClick,
}: {
  button: TaskButton;
  trial: TaskActionTarget;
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
      ? buildWhatsappUrl(
          trial.parentWhatsapp,
          isLeadType(type)
            ? buildLeadsMessage(type, trial)
            : buildTaskMessage(type, trial as TaskActionTrial, todayStr)
        )
      : null;
  const label =
    type === 'h1_reminder' && state === 'missed' ? H1_MISSED_LABEL : TASK_LABELS[type];
  // Tombol Leads yang jendelanya sudah lewat: abu-abu, ikon seru, tidak bisa diklik.
  const isLeadMissed = isLeadType(type) && state === 'missed';
  const stateText = isLeadMissed ? 'sudah terlewat' : STATE_LABELS[state];

  const Icon =
    state === 'done'
      ? Check
      : isLeadMissed
        ? AlertCircle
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
        <span className="block text-xs font-bold leading-tight">{label}</span>
        <span className="block text-[11px] leading-tight mt-0.5">{stateText}</span>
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
      {click && type !== 'wa_confirm' && canUndo !== false && (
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
        <h2 className="text-xs font-semibold text-slate-500">Detail Booking</h2>
        <div className="flex flex-wrap items-center gap-2">
          {trial.isCancelled && <StatusBadge label="Cancelled" tone="red" icon="x" />}
          <StatusBadge
            label={trial.attendance ?? 'Belum Update'}
            tone={trial.attendance ? ATTENDANCE_TONES[trial.attendance] : 'neutral'}
          />
          <StatusBadge label={formatDayLabel(daysUntil)} tone="neutral" mono />
        </div>
      </div>

      <NameBlock parentName={trial.parentName} childName={trial.childName} />

      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-800">
        <div className="flex items-start gap-2">
          <Calendar className="w-3.5 h-3.5 mt-px text-slate-400 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words font-medium">
            {formatTaskScheduleLine(trial)}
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
