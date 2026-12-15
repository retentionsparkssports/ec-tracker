import React from 'react';
import { AlertCircle, Calendar, Check, MapPin, MessageCircle, Phone } from 'lucide-react';
import { resolveTrialStableId } from '../services/followUpStorageService';
import { FollowUpLog, TrialRecord } from '../types/ec';
import {
  calculateTrialCountdown,
  formatIndonesianShortDate,
  formatTimeWib,
} from '../utils/dateUtils';
import {
  buildWhatsappFollowUpUrl,
  formatWhatsappDisplay,
} from '../utils/whatsappUtils';
import { StatusBadge } from './StatusBadge';

interface TrialCardProps {
  trial: TrialRecord;
  followUpLog: FollowUpLog | null;
  referenceDateStr: string;
  onFollowUpClick: (trialId: string) => void;
  onUndoFollowUp: (trialId: string) => void;
}

export const TrialCard: React.FC<TrialCardProps> = ({
  trial,
  followUpLog,
  referenceDateStr,
  onFollowUpClick,
  onUndoFollowUp,
}) => {
  const countdown = calculateTrialCountdown(trial.trialDate, referenceDateStr);
  const formattedDate = formatIndonesianShortDate(trial.trialDate);
  const stableTrialId = resolveTrialStableId(trial);

  const whatsappUrl = buildWhatsappFollowUpUrl({
    phone: trial.parentWhatsapp,
    parentName: trial.parentName,
    childName: trial.childName,
    centerName: trial.centerName,
    trialDateFormatted: formattedDate,
    trialTime: trial.trialTime,
  });

  const hasValidWhatsapp = whatsappUrl !== null;
  const isFollowUpDone = hasValidWhatsapp && Boolean(followUpLog);

  const countdownBadgeIcon =
    countdown.tone === 'red'
      ? 'alert'
      : countdown.tone === 'yellow'
        ? 'clock'
        : 'check';

  return (
    <article className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 basis-44">
          <h3 className="text-base font-bold text-[#0F2544] leading-snug">
            {trial.childName}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Orang tua: <span className="font-medium text-slate-800">{trial.parentName}</span>
          </p>
        </div>

        <StatusBadge
          label={`${countdown.label} · ${countdown.statusHint}`}
          tone={countdown.tone}
          icon={countdownBadgeIcon}
          mono
        />
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="truncate">
            <span className="font-semibold text-slate-800">{trial.businessUnit}</span>
            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
            <span>{trial.centerName}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="tabular-nums font-medium text-slate-800">
            {formattedDate}
            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
            {trial.trialTime}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span
            className={`font-mono tabular-nums ${
              hasValidWhatsapp ? 'text-slate-700' : 'text-rose-600'
            }`}
          >
            {formatWhatsappDisplay(trial.parentWhatsapp)}
          </span>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500">Follow-up:</span>
            {hasValidWhatsapp ? (
              <StatusBadge
                label={isFollowUpDone ? 'WA Dibuka' : 'Pending'}
                tone={isFollowUpDone ? 'green' : 'yellow'}
                icon={isFollowUpDone ? 'check' : 'clock'}
              />
            ) : (
              <StatusBadge
                label="Tidak Valid"
                tone="red"
                icon="alert"
              />
            )}
          </div>
          {isFollowUpDone && followUpLog && (
            <span className="text-[11px] text-slate-400 tabular-nums">
              Diklik pukul {formatTimeWib(followUpLog.clickedAt)}
            </span>
          )}
          {!hasValidWhatsapp && (
            <span className="text-[11px] text-rose-600">
              Format nomor WhatsApp harus diawali 08 atau +628
            </span>
          )}
        </div>

        {whatsappUrl ? (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onFollowUpClick(stableTrialId)}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544] ${
                isFollowUpDone
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                  : 'bg-amber-400 hover:bg-amber-300 text-[#0F2544] shadow-2xs'
              }`}
            >
              {isFollowUpDone ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>WA Dibuka</span>
                </>
              ) : (
                <>
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Follow-up WhatsApp</span>
                </>
              )}
            </a>
            {isFollowUpDone && (
              <button
                type="button"
                onClick={() => onUndoFollowUp(stableTrialId)}
                className="min-h-[44px] px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544]"
                aria-label={`Batalkan status follow-up untuk ${trial.childName}`}
              >
                Undo
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed"
          >
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" aria-hidden="true" />
            <span>Nomor WhatsApp tidak valid</span>
          </button>
        )}
      </div>
    </article>
  );
};
