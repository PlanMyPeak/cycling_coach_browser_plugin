/**
 * Query keys and freshness shared by the athlete side panel's hooks. Every
 * panel query starts with `ATHLETE_PANEL_QUERY_KEY`, so the panel's Refresh
 * re-reads all of them at once.
 */

export const ATHLETE_PANEL_QUERY_KEY = 'athletePanel';

/** How long a panel read is trusted before a focus or revisit refetches it. */
export const PANEL_STALE_MS = 60 * 1000;
