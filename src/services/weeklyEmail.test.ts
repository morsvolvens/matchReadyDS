import { describe, expect, it } from 'vitest';
import { isSaturdayDate, upcomingSaturdayIn } from './weeklyEmail';

describe('weekly email dates', () => {
  const tz = 'America/Chicago';
  it('picks the coming Saturday on a weekday', () => {
    expect(upcomingSaturdayIn(tz, new Date('2027-01-11T14:00:00Z'))).toBe('2027-01-16');
  });
  it('picks the current weekend on Saturday and Sunday', () => {
    expect(upcomingSaturdayIn(tz, new Date('2027-01-16T18:00:00Z'))).toBe('2027-01-16');
    expect(upcomingSaturdayIn(tz, new Date('2027-01-17T18:00:00Z'))).toBe('2027-01-16');
  });
  it('uses Central time near midnight', () => {
    // Fri 11 PM Central = Sat 05:00 UTC
    expect(upcomingSaturdayIn(tz, new Date('2027-01-16T05:00:00Z'))).toBe('2027-01-16');
  });
  it('checks Saturdays', () => {
    expect(isSaturdayDate('2027-01-16')).toBe(true);
    expect(isSaturdayDate('2027-01-15')).toBe(false);
    expect(isSaturdayDate('2027-02-30')).toBe(false);
  });
});
