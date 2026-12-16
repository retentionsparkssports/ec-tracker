import React from 'react';
import { Calendar, MapPin } from 'lucide-react';
import { TrialRecord } from '../types/ec';
import { formatIndonesianShortDate } from '../utils/dateUtils';
import { BadgeTone, StatusBadge } from './StatusBadge';

interface ResultCardProps {
  record: TrialRecord;
}

export const ResultCard: React.FC<ResultCardProps> = ({ record }) => {
  const attendanceTone: BadgeTone =
    record.attendance === 'Hadir'
      ? 'green'
      : record.attendance === 'Tidak Hadir'
        ? 'red'
        : record.attendance === 'Belum Hadir'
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

  const trialStatusTone: BadgeTone =
    record.trialStatus === 'Sudah Trial' ? 'green' : 'yellow';

  return (
    <article className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-2xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[#0F2544] truncate">
            {record.childName}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5 truncate">
            Orang tua: <span className="font-medium text-slate-800">{record.parentName}</span>
          </p>
        </div>

        <StatusBadge
          label={record.trialStatus}
          tone={trialStatusTone}
          icon={record.trialStatus === 'Sudah Trial' ? 'check' : 'clock'}
        />
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="truncate">
            <span className="font-semibold text-slate-800">{record.businessUnit}</span>
            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
            <span>{record.centerName}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="tabular-nums font-medium text-slate-700">
            Tanggal Trial: {formatIndonesianShortDate(record.trialDate)}
          </span>
        </div>
      </div>

      <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
        <div>
          <p className="text-[11px] font-medium text-slate-500 mb-1">Attendance</p>
          <StatusBadge
            label={record.attendance ?? 'Belum Update'}
            tone={attendanceTone}
            icon={attendanceIcon}
          />
        </div>

        <div>
          <p className="text-[11px] font-medium text-slate-500 mb-1">Payment Conversion</p>
          <StatusBadge
            label={record.paymentConversion ?? 'Belum Update'}
            tone={paymentTone}
            icon={paymentIcon}
          />
        </div>
      </div>

      {record.paymentConversion === 'Not Paid' && (
        <div className="mt-3 pt-3 border-t border-slate-100 text-xs">
          <span className="font-semibold text-slate-500">Alasan Not Paid: </span>
          <span className="text-slate-700">
            {record.noPaidReason && record.noPaidReason.trim().length > 0
              ? record.noPaidReason
              : '-'}
          </span>
        </div>
      )}
    </article>
  );
};
