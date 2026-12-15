export const APP_CONFIG = {
  appName: 'EC Tracker',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000',
  dailyLeadsTarget: 15,
  dailyBookingsTarget: 2,
  /**
   * Placeholder external URL for the standalone POI Location Recommendation web app.
   * Replace this constant when deploying to production.
   */
  poiRecommendationUrl: 'https://ai.studio/apps/8882b8d9-0c69-4124-a3cd-4a16f52a9782',
} as const;
