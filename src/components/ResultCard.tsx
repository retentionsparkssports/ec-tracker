import React from 'react';
import { Calendar } from 'lucide-react';
import { TaskClick, TaskClickType, TrialRecord } from '../types/ec';
import { getTransactionLabel, shouldShowFollowUp } from '../utils/resultFilters';
import { formatTaskScheduleLine } from '../utils/taskCardDisplay';
import { BadgeTone, StatusBadge } from './StatusBadge';
import { TaskAction } from './TaskCard';

interface ResultCardProps {
  record: TrialRecord;
  todayStr: string;
  /** Catatan klik FU Setelah Trial yang masih berlaku untuk booking ini, atau null. */
  followUpClick: TaskClick | null;
  onTaskClick: (trialId: string, taskType: TaskClickType) => void;
  onUndoTaskClick: (trialId: string, taskType: TaskClickType) => void;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  record,
  todayStr,
  followUpClick,
  onTaskClick,
  onUndoTaskClick,
}) => {
  const attendanceTone: BadgeTone =
    record.attendance === 'Hadir'
      ? 'green'
      : record.attendance === 'Tidak Hadir'
        ? 'red'
        : record.attendance === 'Menunggu Trial'
          ? 'yellow'
        : 'neutral';

  const attendanceIcon =
    record.attendance === 'Hadir'
      ? 'check'
      : record.attendance === 'Tidak Hadir'
        ? 'x'
        : 'clock';

  const paymentTone: BadgeTone =
    record.paymentConversion === 'Paid'
      ? 'green'
      : record.paymentConversion === 'Not Paid'
        ? 'red'
        : 'neutral';

  const paymentIcon =
    record.paymentConversion === 'Paid'
      ? 'check'
      : record.paymentConversion === 'Not Paid'
        ? 'x'
        : 'clock';

  return (
    <article className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-2xs">
      <div className="min-w-0">
        <h3 className="text-base font-bold text-[#0F2544] break-words">
          {record.childName}
        </h3>
        <p className="text-xs text-slate-600 mt-0.5 break-words">
          Orang tua: <span className="font-medium text-slate-800">{record.parentName}</span>
        </p>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-800">
        <div className="flex items-start gap-2">
          <Calendar className="w-3.5 h-3.5 mt-px text-slate-400 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words font-medium">
            {formatTaskScheduleLine(record)}
          </span>
        </div>
      </div>

      <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
        <div>
          <p className="text-[11px] font-medium text-slate-500 mb-1">Kehadiran</p>
          <StatusBadge
            label={record.attendance ?? 'Belum Update'}
            tone={attendanceTone}
            icon={attendanceIcon}
          />
        </div>

        <div>
          <p className="text-[11px] font-medium text-slate-500 mb-1">Transaksi</p>
          <StatusBadge
            label={getTransactionLabel(record.paymentConversion) ?? 'Belum Update'}
            tone={paymentTone}
            icon={paymentIcon}
          />
        </div>
      </div>

      {record.paymentConversion === 'Not Paid' && (
        <div className="mt-3 pt-3 border-t border-slate-100 text-xs">
          <span className="font-semibold text-slate-500">Alasan Belum Transaksi: </span>
          <span className="text-slate-700">
            {record.noPaidReason && record.noPaidReason.trim().length > 0
              ? record.noPaidReason
              : '-'}
          </span>
        </div>
      )}

      {shouldShowFollowUp(record, todayStr) && (
        <div className="mt-3 pt-3 border-t border-slate-100 max-w-[50%]">
          <TaskAction
            button={{
              type: 'fu_after_trial',
              state: followUpClick ? 'done' : 'todo',
              click: followUpClick,
            }}
            trial={record}
            todayStr={todayStr}
            onTaskClick={onTaskClick}
            onUndoTaskClick={onUndoTaskClick}
          />
        </div>
      )}
    </article>
  );
};
