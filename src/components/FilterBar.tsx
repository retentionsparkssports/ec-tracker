import React from 'react';

export interface FilterItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface FilterBarProps<T extends string> {
  items: FilterItem<T>[];
  activeValue: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function FilterBar<T extends string>({
  items,
  activeValue,
  onChange,
  ariaLabel,
}: FilterBarProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
    >
      {items.map((item) => {
        const isActive = item.value === activeValue;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.value)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 flex items-center gap-1.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544] ${
              isActive
                ? 'bg-[#0F2544] text-white border-[#0F2544] shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-[#0F2544]'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                  isActive
                    ? 'bg-amber-400 text-[#0F2544] font-bold'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
