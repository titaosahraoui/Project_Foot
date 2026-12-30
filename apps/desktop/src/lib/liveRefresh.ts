/** How often the dashboard asks the API what changed: the same rhythm as the Player app. */
export const LIVE_REFRESH_MS = 15_000;

/** How often Insights asks again. It reads months of Bookings, and a change made on this PC shows at once. */
export const INSIGHTS_REFRESH_MS = 60_000;
