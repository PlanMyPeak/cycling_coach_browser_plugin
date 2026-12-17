import { describe, expect, it } from 'vitest';

import {
  formatDistance,
  formatDuration,
  formatKilojoules,
  formatPercent,
  formatSignedWhole,
  formatSleep,
  formatWhole,
  formatDay,
  formatEffortDuration,
  formatShare,
  formatShareOneDecimal,
  formatWatts,
  formatWeekday,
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

  describe('power formats', () => {
    it('should state watts whole with the unit', () => {
      expect(formatWatts(183.4)).toBe('183 W');
      expect(formatWatts(1010.6)).toBe('1,011 W');
      expect(formatWatts(null)).toBe('—');
    });

    it('should state an effort to the second, leaving out empty parts', () => {
      expect(formatEffortDuration(5)).toBe('5 s');
      expect(formatEffortDuration(60)).toBe('1 min');
      expect(formatEffortDuration(150)).toBe('2 min 30 s');
      expect(formatEffortDuration(1200)).toBe('20 min');
      expect(formatEffortDuration(3600)).toBe('1 h');
      expect(formatEffortDuration(3720)).toBe('1 h 2 min');
      expect(formatEffortDuration(0)).toBe('0 s');
      expect(formatEffortDuration(-1)).toBe('—');
      expect(formatEffortDuration(undefined)).toBe('—');
    });

    it('should state a share as a percentage', () => {
      expect(formatShare(0.904)).toBe('90%');
      expect(formatShare(null)).toBe('—');
      expect(formatShareOneDecimal(0.925)).toBe('92.5%');
      expect(formatShareOneDecimal(-0.075)).toBe('−7.5%');
      expect(formatShareOneDecimal(-0.0001)).toBe('0.0%');
      expect(formatShareOneDecimal(undefined)).toBe('—');
    });

    it('should state calendar days without shifting them by time zone', () => {
      expect(formatDay('2026-11-02')).toBe('2 Nov 2026');
      expect(formatWeekday('2026-11-02')).toBe('Mon 2 Nov');
      expect(formatDay('not a day')).toBe('—');
      expect(formatWeekday(null)).toBe('—');
    });
  });

  describe('activity view formats', () => {
    it('should sign aerobic decoupling to one decimal and never show a signed zero', async () => {
      const { formatSignedDecoupling, formatDecoupling } =
        await import('@/sidepanel/format');

      expect(formatSignedDecoupling(3.24)).toBe('+3.2%');
      expect(formatSignedDecoupling(-1.26)).toBe('-1.3%');
      expect(formatSignedDecoupling(0.04)).toBe('0.0%');
      expect(formatSignedDecoupling(-0.04)).toBe('0.0%');
      expect(formatSignedDecoupling(null)).toBe('—');
      expect(formatDecoupling(3.24)).toBe('3.2%');
    });

    it('should show an efficiency factor with two decimals', async () => {
      const { formatEfficiency } = await import('@/sidepanel/format');

      expect(formatEfficiency(1.5)).toBe('1.50');
      expect(formatEfficiency(null)).toBe('—');
    });

    it('should show heart rate and percentage changes as whole numbers', async () => {
      const { formatBpm, formatSignedPercent } =
        await import('@/sidepanel/format');

      expect(formatBpm(142.6)).toBe('143 bpm');
      expect(formatSignedPercent(4.6)).toBe('+5%');
      expect(formatSignedPercent(-0.2)).toBe('0%');
    });

    it('should show a difference with a true minus sign and no sign at zero', async () => {
      const { formatDelta } = await import('@/sidepanel/format');

      expect(formatDelta(12.4)).toBe('+12');
      expect(formatDelta(-3.6)).toBe('−4');
      expect(formatDelta(0.2)).toBe('0');
      expect(formatDelta(1.23, 1)).toBe('+1.2');
      expect(formatDelta(-2.8, 1)).toBe('−2.8');
      expect(formatDelta(null)).toBe('—');
    });
  });
});
