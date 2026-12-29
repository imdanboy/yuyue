"use client";

import { useActionState, useState } from "react";
import { createMonthlyLessonRequests } from "@/app/actions/booking";
import { SubmitButton } from "@/app/ui/submit-button";
import type { LessonRequestActionState } from "@/app/actions/booking";
import { formatSlotDate, isDateKey, shiftDateKey } from "@/lib/slots";

type WeeklyWindow = {
  weekday: number;
  is_open: boolean;
  opens_at: string | null;
  closes_at: string | null;
};

type DateOverride = {
  service_date: string;
  is_open: boolean;
  opens_at: string | null;
  closes_at: string | null;
};

const initialState: LessonRequestActionState = { message: "", tone: "success" };

function toMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function getOccurrences(startDate: string) {
  if (!isDateKey(startDate)) return [];
  const month = startDate.slice(0, 7);
  const dates: string[] = [];
  for (let date = startDate; date.startsWith(month); date = shiftDateKey(date, 7)) dates.push(date);
  return dates;
}

export function MonthlyLessonRequestForm({
  today,
  currentTime,
  weeklyWindows,
  dateOverrides,
  availabilityReady,
}: {
  today: string;
  currentTime: string;
  weeklyWindows: WeeklyWindow[];
  dateOverrides: DateOverride[];
  availabilityReady: boolean;
}) {
  const [state, action] = useActionState(createMonthlyLessonRequests, initialState);
  const [startDate, setStartDate] = useState(today);
  const [time, setTime] = useState("");
  const [year, month] = today.split("-").map(Number);
  const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const weeklyByDay = new Map(weeklyWindows.map((row) => [row.weekday, row]));
  const overrideByDate = new Map(dateOverrides.map((row) => [row.service_date, row]));
  const dates = getOccurrences(startDate);
  const dateStatuses = dates.map((date) => {
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const hours = overrideByDate.get(date) ?? weeklyByDay.get(weekday);
    const open = Boolean(hours?.is_open && hours.opens_at && hours.closes_at);
    const fitsHours = Boolean(
      time && open && hours?.opens_at && hours.closes_at &&
      toMinutes(time) >= toMinutes(hours.opens_at) &&
      toMinutes(time) <= toMinutes(hours.closes_at) - 60,
    );
    const isPast = date < today || (date === today && Boolean(time && time <= currentTime));
    const eligible = availabilityReady && fitsHours && !isPast;
    const status = !availabilityReady
      ? "운영시간 확인 필요"
      : isPast
        ? "지난 시간"
        : !open
          ? "휴무"
          : !time
            ? "시간 선택"
            : !fitsHours
              ? "운영시간 밖"
              : "신청 가능";
    return { date, eligible, status, hasOverride: Boolean(overrideByDate.get(date)) };
  });
  const eligibleCount = dateStatuses.filter((item) => item.eligible).length;

  return (
    <form className="monthly-request-form" action={action}>
      <div className="monthly-request-fields">
        <label>
          첫 수업 날짜
          <input
            name="startDate"
            type="date"
            min={today}
            max={monthEnd}
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            required
          />
        </label>
        <label>
          희망 시작 시간
          <input
            name="time"
            type="time"
            step={60}
            value={time}
            onChange={(event) => setTime(event.target.value)}
            required
          />
        </label>
      </div>
      <p className="form-hint">선택한 날짜부터 이번 달 마지막 주까지, 같은 요일·시각으로 신청합니다. 날짜별 신청은 각각 선생님 승인을 받아요.</p>
      <section className="monthly-request-preview" aria-live="polite" aria-label="이번 달 신청 미리보기">
        <div className="monthly-request-preview-heading">
          <strong>이번 달 신청 일정</strong>
          <span>{eligibleCount}회 신청 가능</span>
        </div>
        {dateStatuses.length ? (
          <ul className="monthly-request-dates">
            {dateStatuses.map(({ date, eligible, status, hasOverride }) => (
              <li className={eligible ? "is-eligible" : "is-unavailable"} key={date}>
                <span>{formatSlotDate(date)}{hasOverride ? " · 변경 시간" : ""}</span>
                <span>{status}</span>
              </li>
            ))}
          </ul>
        ) : <p className="monthly-request-empty">첫 수업 날짜를 선택해 주세요.</p>}
      </section>
      {!availabilityReady ? <p className="form-message error" role="status">신청 기능 DB 변경이 아직 적용되지 않아 미리보기만 표시합니다.</p> : null}
      {state.message ? (
        <p className={`form-message ${state.tone === "error" ? "error" : "success"}`} role={state.tone === "error" ? "alert" : "status"}>
          {state.message}
        </p>
      ) : null}
      <SubmitButton className="primary-button monthly-request-submit" pendingText="일괄 신청 중…" disabled={!availabilityReady || !time || eligibleCount === 0}>
        이번 달 {eligibleCount}회 신청 보내기
      </SubmitButton>
    </form>
  );
}
