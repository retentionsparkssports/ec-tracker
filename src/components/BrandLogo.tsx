import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', inverted = false }) => {
  const iconDimensions =
    size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-12 h-12 rounded-2xl' : 'w-9 h-9 rounded-xl';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconDimensions} flex items-center justify-center shrink-0 ${
          inverted
            ? 'bg-amber-400 text-[#0F2544]'
            : 'bg-[#0F2544] text-amber-400 shadow-xs'
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={size === 'lg' ? 'w-6 h-6' : 'w-5 h-5'}
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      </div>
      <span
        className={`${textSize} font-bold tracking-tight whitespace-nowrap ${
          inverted ? 'text-white' : 'text-[#0F2544]'
        }`}
      >
        EC Tracker
      </span>
    </div>
  );
};
