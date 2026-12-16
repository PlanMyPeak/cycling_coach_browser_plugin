import { describe, expect, it } from 'vitest';

import {
  formatDistance,
  formatDuration,
  formatKilojoules,
  formatPercent,
  formatSignedWhole,
  formatSleep,
  formatWhole,
} from '@/sidepanel/format';

describe('side panel formatting', () => {
  it('should round to a whole number, never showing -0', () => {
    expect(formatWhole(39.6)).toBe('40');
    expect(formatWhole(-0.4)).toBe('0');
    expect(formatWhole(-3.2)).toBe('-3');
    expect(formatWhole(1300.4)).toBe('1,300');
  });

  it('should sign a change and never show -0', () => {
    expect(formatSignedWhole(2.46)).toBe('+2');
    expect(formatSignedWhole(-0.4)).toBe('0');
    expect(formatSignedWhole(-12.6)).toBe('-13');
    expect(formatSignedWhole(0)).toBe('0');
  });

  it('should format training time as the dashboard does', () => {
    expect(formatDuration(9120)).toBe('2 h 32 min');
    expect(formatDuration(5640)).toBe('1 h 34 min');
    expect(formatDuration(3660)).toBe('1 h 01 min');
    expect(formatDuration(2700)).toBe('45 min');
    expect(formatDuration(0)).toBe('0 min');
  });

  it('should format sleep from fractional hours', () => {
    expect(formatSleep(8.083)).toBe('8 h 05 min');
    expect(formatSleep(7.9999)).toBe('8 h 00 min');
  });

  it('should format percent, distance and work', () => {
    expect(formatPercent(220.4)).toBe('220%');
    expect(formatDistance(73912)).toBe('73.9 km');
    expect(formatKilojoules(1300.4)).toBe('1,300 kJ');
  });

  it.each([
    formatWhole,
    formatSignedWhole,
    formatPercent,
    formatDuration,
    formatSleep,
    formatDistance,
    formatKilojoules,
  ])('should show a dash for a missing value (%o)', (format) => {
    expect(format(null)).toBe('—');
    expect(format(undefined)).toBe('—');
    expect(format(Number.NaN)).toBe('—');
  });
});
