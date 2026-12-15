import { useEffect, useMemo, useState } from 'react';
import { UserRound } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { BrandLogo } from './components/BrandLogo';
import { ProfileSheet } from './components/ProfileSheet';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { PoiPage } from './pages/PoiPage';
import { ResultsPage } from './pages/ResultsPage';
import { TrialsPage } from './pages/TrialsPage';
import { getActiveSession, signOutSession } from './services/authService';
import {
  getCheckInRecord,
  saveCheckInRecord,
} from './services/checkInApiService';
import {
  clearLegacyFollowUpsForEc,
  getFollowUpHistory,
  removeFollowUpRecord,
  resolveTrialStableId,
} from './services/followUpStorageService';
import {
  getFollowUps,
  migrateLocalFollowUps,
  saveFollowUp,
  undoFollowUp as undoFollowUpApi,
} from './services/followUpApiService';
import {
  DailyCheckIn,
  DailyPerformanceSummary,
  EcProfile,
  FollowUpLog,
  NavTab,
  TrialRecord,
} from './types/ec';

import { getDailyPerformance } from './services/performanceApiService';
import { getEcTrials } from './services/trialsApiService';
import { calculateTrialCountdown, getTodayDateString } from './utils/dateUtils';
import { validateIndonesianWhatsappNumber } from './utils/whatsappUtils';



export default function App() {
  const [activeProfile, setActiveProfile] = useState<EcProfile | null>(() =>
    getActiveSession()
  );
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [todayStr, setTodayStr] = useState<string>(() => getTodayDateString());
  const [dailyPerformance, setDailyPerformance] =
  useState<DailyPerformanceSummary | null>(null);

  const [isPerformanceLoading, setIsPerformanceLoading] = useState(false);
  const [performanceError, setPerformanceError] = useState<string | null>(null);
  const [performanceRetry, setPerformanceRetry] = useState(0);

  const [trialRecords, setTrialRecords] = useState<TrialRecord[]>([]);
  const [isTrialsLoading, setIsTrialsLoading] = useState(false);
  const [trialsError, setTrialsError] = useState<string | null>(null);
  const [trialsRetry, setTrialsRetry] = useState(0);
  const [todayCheckIn, setTodayCheckIn] = useState<DailyCheckIn | null>(null);
  const [followUpLogs, setFollowUpLogs] = useState<FollowUpLog[]>([]);

    // Sync Check-in and Follow-up from MySQL whenever the logged-in EC
    // or Asia/Jakarta calendar date changes. Legacy localStorage records are
    // migrated once before local browser storage is cleared for this EC.
    useEffect(() => {
      if (!activeProfile) {
        setTodayCheckIn(null);
        setFollowUpLogs([]);
        return;
      }

      let isActive = true;

      setTodayCheckIn(null);
      setFollowUpLogs([]);

      const loadCheckIn = async () => {
        try {
          const record = await getCheckInRecord(activeProfile.id, todayStr);
          if (isActive) setTodayCheckIn(record);
        } catch (error) {
          console.error('Failed to load check-in:', error);
        }
      };

      const loadFollowUps = async () => {
        const legacyRecords = getFollowUpHistory(activeProfile.id);

        try {
          if (legacyRecords.length > 0) {
            await migrateLocalFollowUps(legacyRecords);
            clearLegacyFollowUpsForEc(activeProfile.id);
          }

          const records = await getFollowUps();
          if (isActive) setFollowUpLogs(records);
        } catch (error) {
          console.error('Failed to sync Follow-up with MySQL:', error);
          // Keep legacy records visible if migration/API is temporarily unavailable.
          if (isActive) setFollowUpLogs(legacyRecords);
        }
      };

      loadCheckIn();
      loadFollowUps();

      return () => {
        isActive = false;
      };
    }, [activeProfile, todayStr]);

    // Mengambil KPI harian dari backend MySQL
// setiap kali EC login atau tanggal Jakarta berubah.
useEffect(() => {
  if (!activeProfile) {
    setDailyPerformance(null);
    setPerformanceError(null);
    setIsPerformanceLoading(false);
    return;
  }

  let isActive = true;

  const loadPerformance = async () => {
    setIsPerformanceLoading(true);
    setPerformanceError(null);
    setDailyPerformance(null);

    try {
      const result = await getDailyPerformance(todayStr);

      if (isActive) {
        setDailyPerformance(result);
      }
    } catch (error) {
      if (isActive) {
        setPerformanceError(
          error instanceof Error
            ? error.message
            : 'Gagal mengambil data performa harian.'
        );
      }
    } finally {
      if (isActive) {
        setIsPerformanceLoading(false);
      }
    }
  };

  loadPerformance();

  return () => {
    isActive = false;
  };
}, [activeProfile, todayStr, performanceRetry]);

  // Watch for Asia/Jakarta midnight date rollovers while tab stays open
  useEffect(() => {
    const syncJakartaDate = () => {
      const currentJakartaDate = getTodayDateString();
      setTodayStr((prev) => (prev !== currentJakartaDate ? currentJakartaDate : prev));
    };

    const intervalId = window.setInterval(syncJakartaDate, 30_000);
    window.addEventListener('focus', syncJakartaDate);
    document.addEventListener('visibilitychange', syncJakartaDate);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncJakartaDate);
      document.removeEventListener('visibilitychange', syncJakartaDate);
    };
  }, []);

  // Trial dan Results sekarang seluruhnya berasal dari MySQL melalui backend.
  // Endpoint sudah membatasi data berdasarkan EC pada JWT.
  const upcomingTrials = useMemo(
    () => trialRecords.filter((trial) => trial.isUpcomingQueue),
    [trialRecords]
  );

  const ecTrials = useMemo(
    () => trialRecords.filter((trial) => trial.attendance !== null),
    [trialRecords]
  );

  useEffect(() => {
    if (!activeProfile) {
      setTrialRecords([]);
      setTrialsError(null);
      setIsTrialsLoading(false);
      return;
    }

    let isActive = true;
    const loadTrials = async () => {
      setIsTrialsLoading(true);
      setTrialsError(null);
      try {
        const records = await getEcTrials();
        if (isActive) setTrialRecords(records);
      } catch (error) {
        if (isActive) {
          setTrialsError(
            error instanceof Error ? error.message : 'Gagal mengambil data trial.'
          );
        }
      } finally {
        if (isActive) setIsTrialsLoading(false);
      }
    };

    loadTrials();
    return () => {
      isActive = false;
    };
  }, [activeProfile, trialsRetry]);

  const { pendingFollowUpCount, urgentTrialsCount } = useMemo(() => {
    if (!activeProfile) {
      return { pendingFollowUpCount: 0, urgentTrialsCount: 0 };
    }

    const clickedSet = new Set(
      followUpLogs
        .filter((log) => log.ecId === activeProfile.id)
        .map((log) => log.trialId)
    );

    let pending = 0;
    let urgent = 0;

    for (const trial of upcomingTrials) {
      if (!clickedSet.has(resolveTrialStableId(trial))) {
        pending += 1;
      }
      const countdown = calculateTrialCountdown(trial.trialDate, todayStr);
      if (countdown.isToday || countdown.isHMinusOne || countdown.isOverdue) {
        urgent += 1;
      }
    }

    return { pendingFollowUpCount: pending, urgentTrialsCount: urgent };
  }, [upcomingTrials, followUpLogs, activeProfile, todayStr]);

  const handleLoginSuccess = (profile: EcProfile) => {
    const currentJakartaDate = getTodayDateString();

    setTodayStr(currentJakartaDate);
    setActiveProfile(profile);
    setTodayCheckIn(null);
    setFollowUpLogs([]);
    setActiveTab('home');
    setIsProfileOpen(false);
  };

  const handleLogout = () => {
    signOutSession();
    setIsProfileOpen(false);
    setActiveProfile(null);
    setTodayCheckIn(null);
    setTrialRecords([]);
    setFollowUpLogs([]);
    setActiveTab('home');
  };

  const handleDailyCheckIn = async () => {
    if (!activeProfile || todayCheckIn) return;

    try {
      const saved = await saveCheckInRecord(activeProfile.id);
      setTodayCheckIn(saved);
    } catch (error) {
      console.error('Check-in failed:', error);

      alert(
        error instanceof Error
          ? error.message
          : 'Check-in gagal. Silakan coba kembali.'
      );
    }
  };

  const handleFollowUpClick = async (trialId: string) => {
    if (!activeProfile) return;

    const targetTrial = upcomingTrials.find(
      (trial) => resolveTrialStableId(trial) === trialId
    );
    if (!targetTrial || !validateIndonesianWhatsappNumber(targetTrial.parentWhatsapp)) {
      return;
    }

    try {
      const saved = await saveFollowUp(trialId);
      setFollowUpLogs((current) => [
        saved,
        ...current.filter((log) => log.trialId !== trialId),
      ]);
      // Clear a matching legacy entry if a previous migration was interrupted.
      removeFollowUpRecord(activeProfile.id, trialId);
    } catch (error) {
      console.error('Follow-up save failed:', error);
      window.alert(
        error instanceof Error
          ? error.message
          : 'Status Follow-up gagal disimpan ke server.'
      );
    }
  };

  const handleUndoFollowUp = async (trialId: string) => {
    if (!activeProfile) return;

    const confirmed = window.confirm(
      'Batalkan status WA Dibuka? Status follow-up akan kembali menjadi Pending.'
    );
    if (!confirmed) return;

    try {
      await undoFollowUpApi(trialId);
      removeFollowUpRecord(activeProfile.id, trialId);
      setFollowUpLogs((current) =>
        current.filter((log) => log.trialId !== trialId)
      );
    } catch (error) {
      console.error('Follow-up undo failed:', error);
      window.alert(
        error instanceof Error
          ? error.message
          : 'Status Follow-up gagal dibatalkan.'
      );
    }
  };

  if (!activeProfile) {
  return <LoginPage onLoginSuccess={handleLoginSuccess} />;
}

if (isPerformanceLoading || !dailyPerformance) {
  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center px-6">
      <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 text-center">
        {performanceError ? (
          <>
            <p className="text-sm font-bold text-red-600">
              Gagal Memuat Daily Performance
            </p>

            <p className="text-xs text-slate-500 mt-2">
              {performanceError}
            </p>

            <button
              type="button"
              onClick={() => setPerformanceRetry((prev) => prev + 1)}
              className="mt-5 px-5 py-2.5 rounded-xl bg-[#0F2544] text-white text-sm font-semibold"
            >
              Coba Lagi
            </button>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-[#0F2544]">
              Memuat Daily Performance...
            </p>

            <p className="text-xs text-slate-500 mt-2">
              Mengambil data terbaru dari server.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0F2544]">
      {activeTab !== 'home' && (
        <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
          <div className="max-w-2xl mx-auto px-4 h-13 flex items-center justify-between gap-4">
            <BrandLogo size="sm" />
            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              aria-label={`Buka profil ${activeProfile.name}`}
              className="min-h-[44px] flex items-center gap-2 pl-2 pr-1 rounded-xl hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544]"
            >
              <span className="text-xs font-semibold text-slate-600 hidden sm:inline">
                {activeProfile.name}
              </span>
              <span className="w-8 h-8 rounded-xl bg-[#0F2544] text-amber-400 flex items-center justify-center">
                <UserRound className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      )}

      <main className="max-w-2xl mx-auto px-4 pt-4 pb-24">
        {activeTab === 'home' && (
          <HomePage
            profile={activeProfile}
            checkIn={todayCheckIn}
            performance={dailyPerformance}
            urgentTrialsCount={urgentTrialsCount}
            onCheckIn={handleDailyCheckIn}
            onOpenProfile={() => setIsProfileOpen(true)}
            onNavigateTab={setActiveTab}
          />
        )}

        {(activeTab === 'trials' || activeTab === 'results') && isTrialsLoading && (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
            <p className="text-sm font-semibold text-[#0F2544]">Memuat data trial...</p>
            <p className="text-xs text-slate-500 mt-1">Mengambil data terbaru dari MySQL.</p>
          </div>
        )}

        {(activeTab === 'trials' || activeTab === 'results') && !isTrialsLoading && trialsError && (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center">
            <p className="text-sm font-bold text-red-600">Gagal Memuat Data Trial</p>
            <p className="text-xs text-slate-500 mt-2">{trialsError}</p>
            <button
              type="button"
              onClick={() => setTrialsRetry((value) => value + 1)}
              className="mt-4 px-5 py-2.5 rounded-xl bg-[#0F2544] text-white text-sm font-semibold"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {activeTab === 'trials' && !isTrialsLoading && !trialsError && (
          <TrialsPage
            trials={upcomingTrials}
            followUpLogs={followUpLogs}
            ecId={activeProfile.id}
            onFollowUpClick={handleFollowUpClick}
            onUndoFollowUp={handleUndoFollowUp}
          />
        )}

        {activeTab === 'results' && !isTrialsLoading && !trialsError && (
          <ResultsPage trials={ecTrials} />
        )}

        {activeTab === 'poi' && <PoiPage />}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        pendingTrialsCount={pendingFollowUpCount}
      />

      <ProfileSheet
        isOpen={isProfileOpen}
        profile={activeProfile}
        onClose={() => setIsProfileOpen(false)}
        onLogout={handleLogout}
      />
    </div>
  );
}
