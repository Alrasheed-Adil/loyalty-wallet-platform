import { firstAvailableSlot, isSlotAvailable, slotStart, upcomingDays } from './schedule';

// Dates are built with local-time constructors, so these tests pass in any time zone.
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe('upcomingDays', () => {
  it('starts today and labels the first two days', () => {
    const days = upcomingDays(at(2026, 12, 13, 21, 30), 3);
    expect(days.map((d) => d.key)).toEqual(['2026-12-13', '2026-12-14', '2026-12-15']);
    expect(days.map((d) => d.label)).toEqual(['Today', 'Tomorrow', 'Tue 15 Dec']);
  });

  it('rolls over month and year ends', () => {
    const days = upcomingDays(at(2026, 12, 31, 10), 2);
    expect(days.map((d) => d.key)).toEqual(['2026-12-31', '2027-01-01']);
  });
});

describe('slots', () => {
  it('builds the start time in local time', () => {
    expect(slotStart(at(2026, 12, 14), '09:00').getTime()).toBe(at(2026, 12, 14, 9).getTime());
  });

  it('needs an hour of notice', () => {
    const now = at(2026, 12, 14, 8, 30);
    expect(isSlotAvailable(at(2026, 12, 14), '09:00', now)).toBe(false);
    expect(isSlotAvailable(at(2026, 12, 14), '10:00', now)).toBe(true);
  });

  it('picks the first bookable slot, moving to tomorrow late in the day', () => {
    const now = at(2026, 12, 14, 20);
    const days = upcomingDays(now, 3);
    expect(firstAvailableSlot(days, now)).toEqual({ dayKey: '2026-12-15', slot: '08:00' });
  });
});
