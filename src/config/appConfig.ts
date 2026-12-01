export const APP_CONFIG = {
  appName: 'EC Tracker',
  dailyLeadsTarget: 15,
  dailyBookingsTarget: 2,
  /**
   * Placeholder external URL for the standalone POI Location Recommendation web app.
   * Replace this constant when deploying to production.
   */
  poiRecommendationUrl: 'https://poi-recommendation.example.com',
} as const;
