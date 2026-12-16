/**
 * Shared look of the athlete panel's cards: the light theme of the PlanMyPeak
 * athlete dashboard, so the panel reads as the same product. Colours are
 * spelled out as values because the extension has no design-token layer.
 */

export const CARD_CLASS =
  'rounded-2xl border border-[#e8ecf3] bg-[#eef1f7] p-4 text-[#1b2540]';
export const MONO_LABEL_CLASS =
  'font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-[#4b5563]';
export const CAPTION_CLASS = 'text-xs text-[#4b5563]';
export const QUIET_CLASS = 'text-sm text-[#4b5563]';
export const ERROR_CLASS = 'text-sm text-[#b91c1c]';
export const RETRY_BUTTON_CLASS =
  'mt-2 rounded-md border border-[#d6dbe4] bg-white px-3 py-1.5 text-xs font-semibold text-[#1b2540] hover:bg-[#dfe4ed]';

/** Chart series colours in drawing order, as PlanMyPeak's power analysis uses them. */
export const SERIES_STROKES = ['#2563eb', '#7c3aed', '#d97706', '#9ca3af'];
