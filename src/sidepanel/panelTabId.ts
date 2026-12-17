/**
 * The tab a panel page belongs to, from the `?tabId=` the background puts on
 * the panel path. Null when absent or not a tab id.
 */
export function readPanelTabId(search: string): number | null {
  const value = new URLSearchParams(search).get('tabId');
  return value !== null && /^\d+$/.test(value) ? Number(value) : null;
}
