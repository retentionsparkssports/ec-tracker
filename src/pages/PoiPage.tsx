import React from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';

export const PoiPage: React.FC = () => {
  return (
    <div className="space-y-4">
      <header className="pt-1">
        <h1 className="text-xl font-bold text-[#0F2544] tracking-tight">
          POI Recommendation
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Akses aplikasi rekomendasi lokasi center untuk calon siswa.
        </p>
      </header>

      <section className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-2xs">
        <div className="w-12 h-12 rounded-2xl bg-[#0F2544] text-amber-400 flex items-center justify-center">
          <MapPin className="w-6 h-6" aria-hidden="true" />
        </div>

        <h2 className="mt-4 text-lg font-bold text-[#0F2544]">
          Location Recommendation
        </h2>

        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Buka alat rekomendasi lokasi (POI) untuk membantu orang tua menemukan center terdekat berdasarkan area tempat tinggal dan program yang diminati.
        </p>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <a
            href={APP_CONFIG.poiRecommendationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-[#0F2544] font-bold text-sm inline-flex items-center justify-center gap-2 shadow-2xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544]"
          >
            <span>Open POI Recommendation</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
};
