import { formatDay } from './format';

/** Bookable start times, on the hour, in the customer's local time. */
export const TIME_SLOTS = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'] as const;
export type TimeSlot = (typeof TIME_SLOTS)[number];

export interface BookableDay {
  /** "2026-12-14": a stable key for lists and selection. */
  key: string;
  label: string;
  /** Local midnight of that day. */
  date: Date;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Today plus the following `count - 1` days. */
export function upcomingDays(now: Date, count = 14): BookableDay[] {
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    return {
      key: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatDay(date),
      date,
    };
  });
}

export function slotStart(day: Date, slot: TimeSlot): Date {
  const [hours = 0, minutes = 0] = slot.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes);
}

/** The API refuses times in the past; the app also asks for an hour's notice so a crew can get there. */
export function isSlotAvailable(day: Date, slot: TimeSlot, now: Date, minNoticeMinutes = 60): boolean {
  return slotStart(day, slot).getTime() - now.getTime() >= minNoticeMinutes * 60_000;
}

export function firstAvailableSlot(days: BookableDay[], now: Date): { dayKey: string; slot: TimeSlot } | null {
  for (const day of days) {
    const slot = TIME_SLOTS.find((s) => isSlotAvailable(day.date, s, now));
    if (slot) return { dayKey: day.key, slot };
  }
  return null;
}
