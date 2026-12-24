import type { DayOfWeek } from "@prisma/client";

export const SCHEDULE_DAYS: DayOfWeek[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY"
];

export const DAILY_PERIOD_COUNT = 8;

export interface SchedulePeriod {
  period: number;
  startTime: string;
  endTime: string;
}

export const SCHEDULE_PERIODS: SchedulePeriod[] = [
  { period: 1, startTime: "08:00", endTime: "08:45" },
  { period: 2, startTime: "08:45", endTime: "09:30" },
  { period: 3, startTime: "09:30", endTime: "10:15" },
  { period: 4, startTime: "10:15", endTime: "11:00" },
  { period: 5, startTime: "11:00", endTime: "11:45" },
  { period: 6, startTime: "11:45", endTime: "12:30" },
  { period: 7, startTime: "12:30", endTime: "13:15" },
  { period: 8, startTime: "13:15", endTime: "14:00" }
];

export function findSchedulePeriod(
  startTime: string,
  endTime: string
): SchedulePeriod | undefined {
  return SCHEDULE_PERIODS.find(
    (period) => period.startTime === startTime && period.endTime === endTime
  );
}

export function periodByNumber(period: number): SchedulePeriod | undefined {
  return SCHEDULE_PERIODS.find((entry) => entry.period === period);
}
