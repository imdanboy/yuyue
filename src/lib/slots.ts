export const SLOT_TIME_ZONE = "Asia/Seoul";

export type WeeklyAvailability = {
  weekday: number;
  is_open: boolean;
  opens_at: string | null;
  closes_at: string | null;
};

export const DEFAULT_WEEKLY_AVAILABILITY: WeeklyAvailability[] = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  is_open: weekday !== 0,
  opens_at: weekday === 0 ? null : "09:00",
  closes_at: weekday === 0 ? null : "20:00",
}));

const dateKeyPattern = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDateKey(value: string) {
  const match = dateKeyPattern.exec(value);
  if (!match) return null;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

export function isDateKey(value: string) {
  return parseDateKey(value) !== null;
}

function toDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function startOfWeek(date: Date) {
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return monday;
}

export function getSeoulDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SLOT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function getSeoulTimeKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: SLOT_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("hour")}:${part("minute")}`;
}

export function getWeekStartKey(requestedDate?: string) {
  const parsed = requestedDate ? parseDateKey(requestedDate) : null;
  const currentDate = parseDateKey(getSeoulDateKey()) ?? new Date();
  return toDateKey(startOfWeek(parsed ?? currentDate));
}

export function getWeekDateKeys(weekStartKey: string) {
  const start = parseDateKey(weekStartKey) ?? startOfWeek(new Date());
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return toDateKey(date);
  });
}

export function getMonthDateKeys(dateKey: string) {
  const date = parseDateKey(dateKey) ?? parseDateKey(getSeoulDateKey()) ?? new Date();
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const daysInMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const leadingDays = (first.getUTCDay() + 6) % 7;
  const visibleDays = Math.ceil((leadingDays + daysInMonth) / 7) * 7;

  return Array.from({ length: visibleDays }, (_, index) => {
    const day = new Date(first);
    day.setUTCDate(index - leadingDays + 1);
    return toDateKey(day);
  });
}

export function shiftMonthDateKey(dateKey: string, months: number) {
  const date = parseDateKey(dateKey) ?? parseDateKey(getSeoulDateKey()) ?? new Date();
  const targetMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0)).getUTCDate();
  targetMonth.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return toDateKey(targetMonth);
}

export function formatCalendarMonthLabel(dateKey: string) {
  const date = parseDateKey(dateKey);
  if (!date) return "월간 일정";
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "UTC", year: "numeric", month: "long" }).format(date);
}

export function getWeekBoundaryIso(dateKey: string) {
  const date = parseDateKey(dateKey);
  if (!date) throw new Error("Invalid date key");

  // Korea is UTC+09:00 year-round.
  return new Date(date.getTime() - 9 * 60 * 60 * 1000).toISOString();
}

export function shiftDateKey(dateKey: string, days: number) {
  const date = parseDateKey(dateKey);
  if (!date) return getWeekStartKey();
  date.setUTCDate(date.getUTCDate() + days);
  return toDateKey(date);
}

export function getSeoulDateKeyForInstant(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SLOT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function formatSlotDate(dateKey: string) {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: SLOT_TIME_ZONE,
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

export function formatSlotWeekday(dateKey: string) {
  const date = parseDateKey(dateKey);
  if (!date) return "";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "UTC",
    weekday: "short",
  }).format(date);
}

export function formatWeekLabel(weekStartKey: string, weekEndKey: string) {
  const start = parseDateKey(weekStartKey);
  const end = parseDateKey(weekEndKey);
  if (!start || !end) return "주간 시간표";

  const format = new Intl.DateTimeFormat("ko-KR", {
    timeZone: SLOT_TIME_ZONE,
    month: "long",
    day: "numeric",
  });
  return `${format.format(start)} – ${format.format(end)}`;
}

export function formatSlotTime(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: SLOT_TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}
