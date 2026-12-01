import React from 'react';
import { Home, CalendarClock, ClipboardCheck, MapPin } from 'lucide-react';
import { NavTab } from '../types/ec';

interface BottomNavProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  pendingTrialsCount?: number;
}

interface NavItemConfig {
  id: NavTab;
  label: string;
  Icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'trials', label: 'Trials', Icon: CalendarClock },
  { id: 'results', label: 'Results', Icon: ClipboardCheck },
  { id: 'poi', label: 'POI', Icon: MapPin },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChangeTab,
  pendingTrialsCount = 0,
}) => {
  return (
    <nav
      aria-label="Navigasi Utama"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 pb-safe"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-4 h-16 px-2">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[44px] rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544] ${
                isActive
                  ? 'text-[#0F2544]'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span
                className={`flex items-center justify-center px-3 py-1 rounded-lg transition-colors duration-150 ${
                  isActive ? 'bg-amber-400/25 text-[#0F2544]' : ''
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <span
                className={`text-[11px] leading-tight mt-0.5 whitespace-nowrap ${
                  isActive ? 'font-bold text-[#0F2544]' : 'font-medium text-slate-500'
                }`}
              >
                {label}
              </span>
              {id === 'trials' && pendingTrialsCount > 0 && (
                <span
                  aria-label={`${pendingTrialsCount} follow-up pending`}
                  className="absolute top-1.5 right-1/4 translate-x-2 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#0F2544] text-[10px] font-bold tabular-nums flex items-center justify-center"
                >
                  {pendingTrialsCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
