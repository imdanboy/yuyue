import Link from "next/link";
import type { ReactNode } from "react";
import {
  formatCalendarMonthLabel,
  formatSlotDate,
  getMonthDateKeys,
  getSeoulDateKeyForInstant,
  getWeekDateKeys,
  getWeekStartKey,
  shiftDateKey,
  shiftMonthDateKey,
} from "@/lib/slots";

export type LessonCalendarEntry = {
  startsAt: string;
  title: string;
  detail: string;
  tone?: "confirmed" | "pending";
};

type LessonCalendarProps = {
  entries: LessonCalendarEntry[];
  basePath: string;
  view: "week" | "month";
  selectedDate: string;
  today: string;
  children?: ReactNode;
};

const weekdayNames = ["월", "화", "수", "목", "금", "토", "일"];

function calendarHref(basePath: string, view: "week" | "month", date: string) {
  return `${basePath}?view=${view}&date=${date}`;
}

function formatCalendarTime(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}

export function LessonCalendar({ entries, basePath, view, selectedDate, today, children }: LessonCalendarProps) {
  const visibleDates = view === "week"
    ? getWeekDateKeys(getWeekStartKey(selectedDate))
    : getMonthDateKeys(selectedDate);
  const firstDate = visibleDates[0];
  const lastDate = visibleDates[visibleDates.length - 1];
  const entriesByDate = new Map<string, LessonCalendarEntry[]>();

  for (const entry of entries) {
    const dateKey = getSeoulDateKeyForInstant(entry.startsAt);
    entriesByDate.set(dateKey, [...(entriesByDate.get(dateKey) ?? []), entry]);
  }

  const selectedEntries = [...(entriesByDate.get(selectedDate) ?? [])]
    .sort((left, right) => left.startsAt.localeCompare(right.startsAt));
  const previousDate = view === "week" ? shiftDateKey(selectedDate, -7) : shiftMonthDateKey(selectedDate, -1);
  const nextDate = view === "week" ? shiftDateKey(selectedDate, 7) : shiftMonthDateKey(selectedDate, 1);
  const label = view === "week"
    ? `${formatSlotDate(firstDate)} – ${formatSlotDate(lastDate)}`
    : formatCalendarMonthLabel(selectedDate);

  return (
    <section className="lesson-calendar-card" aria-label="수업 달력">
      <div className="lesson-calendar-toolbar">
        <div>
          <p className="eyebrow">LESSON SCHEDULE</p>
          <h2>{label}</h2>
        </div>
        <div className="calendar-controls">
          <div className="calendar-view-switch" aria-label="달력 보기 방식">
            <Link
              className={view === "week" ? "is-active" : ""}
              href={calendarHref(basePath, "week", selectedDate)}
              aria-current={view === "week" ? "page" : undefined}
            >주</Link>
            <Link
              className={view === "month" ? "is-active" : ""}
              href={calendarHref(basePath, "month", selectedDate)}
              aria-current={view === "month" ? "page" : undefined}
            >월</Link>
          </div>
          <nav className="calendar-navigation" aria-label="달력 날짜 이동">
            <Link href={calendarHref(basePath, view, previousDate)} aria-label={view === "week" ? "이전 주" : "이전 달"}>‹</Link>
            <Link href={calendarHref(basePath, view, today)} className="calendar-today">오늘</Link>
            <Link href={calendarHref(basePath, view, nextDate)} aria-label={view === "week" ? "다음 주" : "다음 달"}>›</Link>
          </nav>
        </div>
      </div>

      <div className={`lesson-calendar-grid-wrap calendar-${view}`}>
        <div className="lesson-calendar-grid" aria-label={label}>
          <div className="lesson-calendar-weekdays" aria-hidden="true">
            {weekdayNames.map((weekday) => <span key={weekday}>{weekday}</span>)}
          </div>
          <ol className="lesson-calendar-days">
            {visibleDates.map((dateKey) => {
              const dateEntries = [...(entriesByDate.get(dateKey) ?? [])].sort((left, right) => left.startsAt.localeCompare(right.startsAt));
              const isSelected = dateKey === selectedDate;
              const isOutsideMonth = view === "month" && dateKey.slice(0, 7) !== selectedDate.slice(0, 7);

              return (
                <li
                  className={`lesson-calendar-day${dateKey === today ? " is-today" : ""}${isSelected ? " is-selected" : ""}${isOutsideMonth ? " is-outside-month" : ""}`}
                  key={dateKey}
                >
                  <Link
                    className="lesson-calendar-date"
                    href={`${calendarHref(basePath, view, dateKey)}#calendar-selected-day`}
                    aria-current={isSelected ? "date" : undefined}
                    aria-label={`${formatSlotDate(dateKey)}${dateKey === today ? " 오늘" : ""}, 일정 ${dateEntries.length}건`}
                  >
                    <span>{Number(dateKey.slice(-2))}</span>
                    {dateKey === today ? <span className="calendar-today-label">오늘</span> : null}
                  </Link>
                  <ul className="calendar-day-events">
                    {dateEntries.map((entry, index) => (
                      <li key={`${entry.startsAt}-${index}`}>
                        <Link
                          className={`calendar-event${entry.tone ? ` event-${entry.tone}` : ""}`}
                          href={`${calendarHref(basePath, view, dateKey)}#calendar-selected-day`}
                          aria-label={`${formatCalendarTime(entry.startsAt)} ${entry.title}, ${formatSlotDate(dateKey)} 상세 보기`}
                        >
                          <time dateTime={entry.startsAt}>{formatCalendarTime(entry.startsAt)}</time>
                          <span>{entry.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <section id="calendar-selected-day" className="calendar-selected-day" aria-labelledby="calendar-selected-title">
        <div className="calendar-selected-heading">
          <h3 id="calendar-selected-title">{formatSlotDate(selectedDate)}</h3>
          <span>{selectedEntries.length ? `일정 ${selectedEntries.length}건` : "일정 없음"}</span>
        </div>
        {selectedEntries.length ? (
          <ul className="calendar-selected-list">
            {selectedEntries.map((entry, index) => (
              <li className={`calendar-selected-item${entry.tone ? ` event-${entry.tone}` : ""}`} key={`${entry.startsAt}-${index}`}>
                <time dateTime={entry.startsAt}>{formatCalendarTime(entry.startsAt)}</time>
                <div><strong>{entry.title}</strong><span>{entry.detail}</span></div>
              </li>
            ))}
          </ul>
        ) : <p className="calendar-no-events">선택한 날짜에 예약 또는 신청 일정이 없습니다.</p>}
        {children}
      </section>
    </section>
  );
}
