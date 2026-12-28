import { describe, expect, it } from 'vitest';
import { daysOf, isWithin } from '../../../src/renderer/antidetect/periods';

describe('the activity’s periods', () => {
  // A Wednesday.
  const now = new Date(2027, 0, 13, 9).getTime();
  const none = { from: '', to: '' };

  it('starts weeks on Monday, and goes over the year', () => {
    expect(daysOf('week', now, none)).toEqual({ from: '2027-01-11', to: '2027-01-13' });
    expect(daysOf('lastWeek', now, none)).toEqual({ from: '2027-01-04', to: '2027-01-10' });
    expect(daysOf('lastMonth', now, none)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(daysOf('7', now, none)).toEqual({ from: '2027-01-07', to: '2027-01-13' });
  });

  it('has both its ends in it, and an open one without a date', () => {
    const custom = daysOf('custom', now, { from: '2027-01-12', to: '' });
    expect(isWithin(new Date(2027, 0, 12, 0, 1).getTime(), custom)).toBe(true);
    expect(isWithin(new Date(2027, 0, 11, 23, 59).getTime(), custom)).toBe(false);
  });
});
