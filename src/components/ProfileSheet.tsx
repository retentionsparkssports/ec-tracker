import React, { useEffect } from 'react';
import { LogOut, MapPin, Mail, BadgeCheck, X } from 'lucide-react';
import { EcProfile } from '../types/ec';

interface ProfileSheetProps {
  isOpen: boolean;
  profile: EcProfile;
  onClose: () => void;
  onLogout: () => void;
}

export const ProfileSheet: React.FC<ProfileSheetProps> = ({
  isOpen,
  profile,
  onClose,
  onLogout,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#09172B]/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-xl border border-slate-200/80 pb-8 sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0F2544] text-amber-400 font-bold text-base flex items-center justify-center shrink-0">
              {profile.avatarInitials}
            </div>
            <div>
              <h2 id="profile-sheet-title" className="text-lg font-bold text-[#0F2544]">
                {profile.name}
              </h2>
              <p className="text-xs font-medium text-slate-500 font-mono tabular-nums">
                {profile.code} · Education Consultant
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup profil"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 space-y-3 text-sm">
          <div className="flex items-center gap-3 text-slate-700">
            <Mail className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{profile.email}</span>
          </div>
          <div className="flex items-center gap-3 text-slate-700">
            <MapPin className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span>
              {profile.primaryCenter} · {profile.region}
            </span>
          </div>
          <div className="flex items-center gap-3 text-slate-700">
            <BadgeCheck className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Sesi Aktif Prototype</span>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );
};
