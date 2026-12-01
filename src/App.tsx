import { useMemo, useState } from 'react';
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
  createDailyCheckIn,
  filterTrialsByEc,
  getTodayCheckInForEc,
  getUpcomingTrialsForEc,
  recordFollowUpClick,
} from './services/ecDataService';
import { DailyCheckIn, EcProfile, FollowUpLog, NavTab } from './types/ec';
import { calculateTrialCountdown, getTodayDateString } from './utils/dateUtils';
import { calculateDailyPerformance } from './utils/performanceUtils';

export default function App() {
  const [activeProfile, setActiveProfile] = useState<EcProfile | null>(() =>
    getActiveSession()
  );
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const [mockDataset] = useState(() => buildInitialMockData());
  const [checkIns, setCheckIns] = useState<DailyCheckIn[]>(
    () => mockDataset.initialCheckIns
  );
  const [followUpLogs, setFollowUpLogs] = useState<FollowUpLog[]>(
    () => mockDataset.initialFollowUpLogs
  );

  const todayStr = getTodayDateString();

  const ecTrials = useMemo(() => {
    if (!activeProfile) return [];
    return filterTrialsByEc(mockDataset.trials, activeProfile.id);
  }, [mockDataset.trials, activeProfile]);

  const upcomingTrials = useMemo(() => {
    if (!activeProfile) return [];
    return getUpcomingTrialsForEc(mockDataset.trials, activeProfile.id);
  }, [mockDataset.trials, activeProfile]);

  const todayCheckIn = useMemo(() => {
    if (!activeProfile) return null;
    return getTodayCheckInForEc(checkIns, activeProfile.id, todayStr);
  }, [checkIns, activeProfile, todayStr]);

  const dailyPerformance = useMemo(() => {
    if (!activeProfile) return null;
    return calculateDailyPerformance(
      mockDataset.leads,
      mockDataset.trials,
      activeProfile.id,
      todayStr
    );
  }, [mockDataset.leads, mockDataset.trials, activeProfile, todayStr]);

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
      if (!clickedSet.has(trial.id)) {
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
    setActiveProfile(profile);
    setActiveTab('home');
    setIsProfileOpen(false);
  };

  const handleLogout = () => {
    signOutSession();
    setIsProfileOpen(false);
    setActiveProfile(null);
    setActiveTab('home');
  };

  const handleDailyCheckIn = () => {
    if (!activeProfile) return;
    setCheckIns((prev) => createDailyCheckIn(prev, activeProfile.id, new Date()));
  };

  const handleFollowUpClick = (trialId: string) => {
    if (!activeProfile) return;
    setFollowUpLogs((prev) =>
      recordFollowUpClick(prev, trialId, activeProfile.id, new Date())
    );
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
