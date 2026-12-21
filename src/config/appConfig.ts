import { resolveApiBaseUrl } from './resolveApiBaseUrl';

export const APP_CONFIG = {
  appName: 'EC Tracker',
  apiBaseUrl: resolveApiBaseUrl({
    PROD: import.meta.env.PROD,
    VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
    // Hanya dev: import.meta.env.DEV bernilai false di build produksi sehingga literal ini dibuang.
    devFallback: import.meta.env.DEV ? 'http://localhost:4000' : undefined,
  }),
  dailyLeadsTarget: 15,
  dailyBookingsTarget: 2,
  /**
   * Placeholder external URL for the standalone POI Location Recommendation web app.
   * Replace this constant when deploying to production.
   */
  poiRecommendationUrl: 'https://ai.studio/apps/8882b8d9-0c69-4124-a3cd-4a16f52a9782',
} as const;
