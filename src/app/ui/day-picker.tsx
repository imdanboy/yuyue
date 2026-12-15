"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

type DayOption = {
  dateKey: string;
  weekday: string;
  dayNumber: string;
  count: number;
  accessibleLabel: string;
};

export function DayPicker({
  days,
  weekStart,
  selectedDate,
}: {
  days: DayOption[];
  weekStart: string;
  selectedDate: string;
}) {
  const selectedRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selectedDate]);

  return (
    <nav className="day-picker" aria-label="수업 날짜 선택">
      {days.map((day) => {
        const isSelected = day.dateKey === selectedDate;
        return (
          <Link
            key={day.dateKey}
            ref={isSelected ? selectedRef : undefined}
            href={`/?week=${weekStart}&day=${day.dateKey}`}
            prefetch={false}
            className={`day-picker-link${isSelected ? " is-selected" : ""}`}
            aria-current={isSelected ? "date" : undefined}
            aria-label={day.accessibleLabel}
          >
            <span className="day-picker-weekday">{day.weekday}</span>
            <strong>{day.dayNumber}</strong>
            <span className={`day-picker-count${day.count ? " has-slots" : ""}`}>
              {day.count ? `${day.count}개` : "없음"}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
