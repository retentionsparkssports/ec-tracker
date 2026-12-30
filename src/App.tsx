import { useEffect, useMemo, useState } from 'react';
import { UserRound } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { BrandLogo } from './components/BrandLogo';
import { ProfileSheet } from './components/ProfileSheet';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { PoiPage } from './pages/PoiPage';
import { ResultsPage } from './pages/ResultsPage';
import { TasksPage } from './pages/TasksPage';
import { getActiveSession, signOutSession } from './services/authService';
import {
  getCheckInRecord,
  saveCheckInRecord,
} from './services/checkInApiService';
import {
  clearLegacyFollowUpsForEc,
  getFollowUpHistory,
} from './services/followUpStorageService';
import { migrateLocalFollowUps } from './services/followUpApiService';
import { getCompletedTrials } from './services/ecDataService';
import {
  DailyCheckIn,
  DailyPerformanceSummary,
  MonthlyPerformanceSummary,
  EcProfile,
  NavTab,
  LeadClickType,
  LeadTask,
  TaskClickType,
  TaskClick,
  TaskTrial,
  TrialRecord,
} from './types/ec';

import { getDailyPerformance } from './services/performanceApiService';
import { getMonthlyPerformance } from './services/monthlyPerformanceApiService';
import {
  getLeadTasks,
  getTasks,
  saveLeadClick,
  saveTaskClick,
  undoTaskClick,
} from './services/tasksApiService';
import { getEcTrials } from './services/trialsApiService';
import { getTodayDateString } from './utils/dateUtils';
import { buildLeadCards, summarizeLeadCards } from './utils/leadTasks';
import {
  buildTaskCards,
  filterActiveTaskCards,
  findValidClick,
  summarizeTasks,
} from './utils/taskStatus';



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

  // KPI bulanan dimuat terpisah: kegagalannya tidak boleh merusak KPI harian.
  const [monthlyPerformance, setMonthlyPerformance] =
    useState<MonthlyPerformanceSummary | null>(null);
  const [isMonthlyLoading, setIsMonthlyLoading] = useState(false);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
  const [monthlyRetry, setMonthlyRetry] = useState(0);

  const [trialRecords, setTrialRecords] = useState<TrialRecord[]>([]);
  const [isTrialsLoading, setIsTrialsLoading] = useState(false);
  const [trialsError, setTrialsError] = useState<string | null>(null);
  const [trialsRetry, setTrialsRetry] = useState(0);
  const [todayCheckIn, setTodayCheckIn] = useState<DailyCheckIn | null>(null);
  const [tasks, setTasks] = useState<TaskTrial[] | null>(null);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [tasksRetry, setTasksRetry] = useState(0);
  const [leads, setLeads] = useState<LeadTask[] | null>(null);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [leadsRetry, setLeadsRetry] = useState(0);

    // Sync Check-in from MySQL whenever the logged-in EC
    // or Asia/Jakarta calendar date changes. Legacy localStorage records are
    // migrated once before local browser storage is cleared for this EC.
    useEffect(() => {
      if (!activeProfile) {
        setTodayCheckIn(null);
        return;
      }

      let isActive = true;

      setTodayCheckIn(null);

      const loadCheckIn = async () => {
        try {
          const record = await getCheckInRecord(activeProfile.id, todayStr);
          if (isActive) setTodayCheckIn(record);
        } catch (error) {
          console.error('Failed to load check-in:', error);
        }
      };

      const migrateLegacyFollowUps = async () => {
        const legacyRecords = getFollowUpHistory(activeProfile.id);
        if (legacyRecords.length === 0) return;

        try {
          await migrateLocalFollowUps(legacyRecords);
          clearLegacyFollowUpsForEc(activeProfile.id);
        } catch (error) {
          // Records stay in localStorage and are retried on the next load.
          console.error('Failed to migrate legacy Follow-up records:', error);
        }
      };

      loadCheckIn();
      migrateLegacyFollowUps();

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

  // KPI bulanan: efek sendiri, error sendiri; dimuat ulang saat tanggal WIB berganti.
  useEffect(() => {
    if (!activeProfile) {
      setMonthlyPerformance(null);
      setMonthlyError(null);
      setIsMonthlyLoading(false);
      return;
    }

    let isActive = true;

    const loadMonthly = async () => {
      setIsMonthlyLoading(true);
      setMonthlyError(null);

      try {
        const result = await getMonthlyPerformance();
        if (isActive) setMonthlyPerformance(result);
      } catch (error) {
        if (isActive) {
          setMonthlyPerformance(null);
          setMonthlyError(
            error instanceof Error
              ? error.message
              : 'Gagal mengambil data performa bulanan.'
          );
        }
      } finally {
        if (isActive) setIsMonthlyLoading(false);
      }
    };

    loadMonthly();

    return () => {
      isActive = false;
    };
  }, [activeProfile, todayStr, monthlyRetry]);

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

  // Halaman Hasil seluruhnya berasal dari MySQL melalui backend.
  // Endpoint sudah membatasi data berdasarkan EC pada JWT.
  const ecTrials = useMemo(
    () => getCompletedTrials(trialRecords, todayStr),
    [trialRecords, todayStr]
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

  // Tugas dimuat ulang saat tanggal WIB berganti (todayStr).
  useEffect(() => {
    setTasks(null);
    setTasksError(null);
    if (!activeProfile) return;

    let isActive = true;
    getTasks()
      .then((records) => {
        if (isActive) setTasks(records);
      })
      .catch((error) => {
        if (isActive) {
          setTasksError(
            error instanceof Error ? error.message : 'Gagal mengambil data tugas.'
          );
        }
      });

    return () => {
      isActive = false;
    };
  }, [activeProfile, todayStr, tasksRetry]);

  // Tugas Leads dimuat terpisah agar kegagalannya tidak menutup Tugas Booking.
  useEffect(() => {
    setLeads(null);
    setLeadsError(null);
    if (!activeProfile) return;

    let isActive = true;
    getLeadTasks()
      .then((records) => {
        if (isActive) setLeads(records);
      })
      .catch((error) => {
        if (isActive) {
          setLeadsError(
            error instanceof Error ? error.message : 'Gagal mengambil data Tugas Leads.'
          );
        }
      });

    return () => {
      isActive = false;
    };
  }, [activeProfile, todayStr, leadsRetry]);

  // Kartu H+1 atau lebih sudah masuk Hasil. Hanya hasil kartu yang disaring: state `tasks`
  // tetap utuh karena followUpClicks (tombol FU di Hasil) membacanya.
  const taskCards = useMemo(
    () => (tasks ? filterActiveTaskCards(buildTaskCards(tasks, todayStr)) : null),
    [tasks, todayStr]
  );
  const leadCards = useMemo(
    () => (leads ? buildLeadCards(leads, todayStr) : null),
    [leads, todayStr]
  );
  const leadSummary = useMemo(
    () => (leadCards ? summarizeLeadCards(leadCards) : null),
    [leadCards]
  );
  // Klik FU Setelah Trial dari data tugas, untuk tombol FU di halaman Hasil.
  const followUpClicks = useMemo(() => {
    const map = new Map<string, TaskClick>();
    for (const trial of tasks ?? []) {
      const click = findValidClick(trial, 'fu_after_trial');
      if (click) map.set(trial.id, click);
    }
    return map;
  }, [tasks]);
  const taskSummary = useMemo(
    () => (taskCards ? summarizeTasks(taskCards) : null),
    [taskCards]
  );

  const handleLoginSuccess = (profile: EcProfile) => {
    const currentJakartaDate = getTodayDateString();

    setTodayStr(currentJakartaDate);
    setActiveProfile(profile);
    setTodayCheckIn(null);
    setActiveTab('home');
    setIsProfileOpen(false);
  };

  const handleLogout = () => {
    signOutSession();
    setIsProfileOpen(false);
    setActiveProfile(null);
    setTodayCheckIn(null);
    setTrialRecords([]);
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

  const updateTaskClicks = (
    trialId: string,
    update: (clicks: TaskTrial['clicks']) => TaskTrial['clicks']
  ) => {
    setTasks(
      (current) =>
        current?.map((trial) =>
          trial.id === trialId ? { ...trial, clicks: update(trial.clicks) } : trial
        ) ?? null
    );
  };

  const handleTaskClick = async (trialId: string, taskType: TaskClickType) => {
    try {
      const saved = await saveTaskClick(trialId, taskType);
      updateTaskClicks(trialId, (clicks) => [
        ...clicks.filter((click) => click.taskType !== taskType),
        saved,
      ]);
    } catch (error) {
      console.error('Task click save failed:', error);
      window.alert(
        error instanceof Error ? error.message : 'Status tugas gagal disimpan ke server.'
      );
    }
  };

  const updateLeadClicks = (
    leadId: string,
    update: (clicks: LeadTask['clicks']) => LeadTask['clicks']
  ) => {
    setLeads(
      (current) =>
        current?.map((lead) =>
          lead.id === leadId ? { ...lead, clicks: update(lead.clicks) } : lead
        ) ?? null
    );
  };

  const handleLeadClick = async (leadId: string, taskType: LeadClickType) => {
    try {
      const saved = await saveLeadClick(leadId, taskType);
      updateLeadClicks(leadId, (clicks) => [
        ...clicks.filter((click) => click.taskType !== taskType),
        saved,
      ]);
    } catch (error) {
      console.error('Lead click save failed:', error);
      window.alert(
        error instanceof Error ? error.message : 'Status tugas gagal disimpan ke server.'
      );
    }
  };

  const handleUndoLeadClick = async (leadId: string, taskType: LeadClickType) => {
    if (!window.confirm('Batalkan tugas ini? Catatan klik akan dihapus.')) return;

    try {
      await undoTaskClick(leadId, taskType);
      updateLeadClicks(leadId, (clicks) =>
        clicks.filter((click) => click.taskType !== taskType)
      );
    } catch (error) {
      console.error('Lead click undo failed:', error);
      window.alert(
        error instanceof Error ? error.message : 'Status tugas gagal dibatalkan.'
      );
    }
  };

  const handleUndoTaskClick = async (trialId: string, taskType: TaskClickType) => {
    if (!window.confirm('Batalkan tugas ini? Catatan klik akan dihapus.')) return;

    try {
      await undoTaskClick(trialId, taskType);
      updateTaskClicks(trialId, (clicks) =>
        clicks.filter((click) => click.taskType !== taskType)
      );
    } catch (error) {
      console.error('Task click undo failed:', error);
      window.alert(
        error instanceof Error ? error.message : 'Status tugas gagal dibatalkan.'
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
              Gagal Memuat Pencapaian Hari Ini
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
              Memuat Pencapaian Hari Ini...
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
            monthly={{
              data: monthlyPerformance,
              isLoading: isMonthlyLoading,
              error: monthlyError,
              onRetry: () => setMonthlyRetry((prev) => prev + 1),
            }}
            taskSummary={taskSummary}
            onCheckIn={handleDailyCheckIn}
            onOpenProfile={() => setIsProfileOpen(true)}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'results' && isTrialsLoading && (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
            <p className="text-sm font-semibold text-[#0F2544]">Memuat data trial...</p>
            <p className="text-xs text-slate-500 mt-1">Mengambil data terbaru dari MySQL.</p>
          </div>
        )}

        {activeTab === 'results' && !isTrialsLoading && trialsError && (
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

        {activeTab === 'tasks' && !taskCards && !tasksError && (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
            <p className="text-sm font-semibold text-[#0F2544]">Memuat tugas...</p>
          </div>
        )}

        {activeTab === 'tasks' && tasksError && (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center">
            <p className="text-sm font-bold text-red-600">Gagal Memuat Tugas</p>
            <p className="text-xs text-slate-500 mt-2">{tasksError}</p>
            <button
              type="button"
              onClick={() => setTasksRetry((value) => value + 1)}
              className="mt-4 px-5 py-2.5 rounded-xl bg-[#0F2544] text-white text-sm font-semibold"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {activeTab === 'tasks' && taskCards && taskSummary && (
          <TasksPage
            cards={taskCards}
            summary={taskSummary}
            leadCards={leadCards}
            leadSummary={leadSummary}
            leadsError={leadsError}
            onRetryLeads={() => setLeadsRetry((value) => value + 1)}
            todayStr={todayStr}
            onTaskClick={handleTaskClick}
            onUndoTaskClick={handleUndoTaskClick}
            onLeadClick={handleLeadClick}
            onUndoLeadClick={handleUndoLeadClick}
          />
        )}

        {activeTab === 'results' && !isTrialsLoading && !trialsError && (
          <ResultsPage
            trials={ecTrials}
            todayStr={todayStr}
            followUpClicks={followUpClicks}
            onTaskClick={handleTaskClick}
            onUndoTaskClick={handleUndoTaskClick}
          />
        )}

        {activeTab === 'poi' && <PoiPage />}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        pendingTasksCount={
          taskSummary ? taskSummary.taskCount + (leadSummary?.taskCount ?? 0) : undefined
        }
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
