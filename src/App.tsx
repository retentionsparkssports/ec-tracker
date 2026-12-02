import { useEffect, useMemo, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { BrandLogo } from './components/BrandLogo';
import { ProfileSheet } from './components/ProfileSheet';
import { buildInitialMockData } from './data/mockData';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { PoiPage } from './pages/PoiPage';
import { ResultsPage } from './pages/ResultsPage';
import { TrialsPage } from './pages/TrialsPage';
import { getActiveSession, signOutSession } from './services/authService';
import {
  getCheckInRecord,
  saveCheckInRecord,
} from './services/checkInStorageService';
import {
  filterTrialsByEc,
  getUpcomingTrialsForEc,
} from './services/ecDataService';
import {
  getFollowUpHistory,
  resolveTrialStableId,
  saveFollowUpRecord,
  seedFollowUpRecordsIfUninitialized,
} from './services/followUpStorageService';
import { DailyCheckIn, EcProfile, FollowUpLog, NavTab } from './types/ec';
import { calculateTrialCountdown, getTodayDateString } from './utils/dateUtils';
import { calculateDailyPerformance } from './utils/performanceUtils';
import { validateIndonesianWhatsappNumber } from './utils/whatsappUtils';

export default function App() {
  const [activeProfile, setActiveProfile] = useState<EcProfile | null>(() =>
    getActiveSession()
  );
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [todayStr, setTodayStr] = useState<string>(() => getTodayDateString());

  const [mockDataset] = useState(() => {
    const dataset = buildInitialMockData();
    seedFollowUpRecordsIfUninitialized(dataset.initialFollowUpLogs, dataset.trials);
    return dataset;
  });
  const [todayCheckIn, setTodayCheckIn] = useState<DailyCheckIn | null>(() => {
    const session = getActiveSession();
    return session ? getCheckInRecord(session.id, getTodayDateString()) : null;
  });
  const [followUpLogs, setFollowUpLogs] = useState<FollowUpLog[]>(() => {
    const session = getActiveSession();
    return session ? getFollowUpHistory(session.id) : [];
  });

  // Sync check-in and follow-up state whenever logged-in EC or Asia/Jakarta calendar date changes
  useEffect(() => {
    if (!activeProfile) {
      setTodayCheckIn(null);
      setFollowUpLogs([]);
      return;
    }
    setTodayCheckIn(getCheckInRecord(activeProfile.id, todayStr));
    setFollowUpLogs(getFollowUpHistory(activeProfile.id));
  }, [activeProfile, todayStr]);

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

  const ecTrials = useMemo(() => {
    if (!activeProfile) return [];
    return filterTrialsByEc(mockDataset.trials, activeProfile.id);
  }, [mockDataset.trials, activeProfile]);

  const upcomingTrials = useMemo(() => {
    if (!activeProfile) return [];
    return getUpcomingTrialsForEc(mockDataset.trials, activeProfile.id);
  }, [mockDataset.trials, activeProfile]);

  const dailyPerformance = useMemo(() => {
    if (!activeProfile) return null;
    return calculateDailyPerformance(
      mockDataset.leadActivities,
      activeProfile.id,
      todayStr
    );
  }, [mockDataset.leadActivities, activeProfile, todayStr]);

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
    setTodayCheckIn(getCheckInRecord(profile.id, currentJakartaDate));
    setFollowUpLogs(getFollowUpHistory(profile.id));
    setActiveTab('home');
    setIsProfileOpen(false);
  };

  const handleLogout = () => {
    signOutSession();
    setIsProfileOpen(false);
    setActiveProfile(null);
    setTodayCheckIn(null);
    setFollowUpLogs([]);
    setActiveTab('home');
  };

  const handleDailyCheckIn = () => {
    if (!activeProfile) return;
    const saved = saveCheckInRecord(activeProfile.id, new Date());
    setTodayCheckIn(saved);
  };

  const handleFollowUpClick = (trialId: string) => {
    if (!activeProfile) return;
    const targetTrial = upcomingTrials.find(
      (trial) => resolveTrialStableId(trial) === trialId
    );
    if (!targetTrial || !validateIndonesianWhatsappNumber(targetTrial.parentWhatsapp)) {
      return;
    }

    saveFollowUpRecord(activeProfile.id, trialId, {
      childName: targetTrial.childName,
      parentName: targetTrial.parentName,
      parentWhatsapp: targetTrial.parentWhatsapp,
      clickedAt: new Date(),
    });
    setFollowUpLogs(getFollowUpHistory(activeProfile.id));
  };

  if (!activeProfile || !dailyPerformance) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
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
              <span className="w-8 h-8 rounded-xl bg-[#0F2544] text-amber-400 text-xs font-bold flex items-center justify-center">
                {activeProfile.avatarInitials}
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

        {activeTab === 'trials' && (
          <TrialsPage
            trials={upcomingTrials}
            followUpLogs={followUpLogs}
            ecId={activeProfile.id}
            onFollowUpClick={handleFollowUpClick}
          />
        )}

        {activeTab === 'results' && <ResultsPage trials={ecTrials} />}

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
