"use client";

import { useActionState, useState } from "react";
import { createLessonRequest } from "@/app/actions/booking";
import { SubmitButton } from "@/app/ui/submit-button";
import type { LessonRequestActionState } from "@/app/actions/booking";
import { formatSlotDate } from "@/lib/slots";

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

function formatTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  const period = hours < 12 ? "오전" : "오후";
  const hour12 = hours % 12 || 12;
  return `${period} ${hour12}:${String(minutes).padStart(2, "0")}`;
}

export function StudentRequestForm({
  today,
  currentTime,
  initialDate = today,
  weeklyWindows,
  dateOverrides,
  availabilityReady,
}: {
  today: string;
  currentTime: string;
  initialDate?: string;
  weeklyWindows: WeeklyWindow[];
  dateOverrides: DateOverride[];
  availabilityReady: boolean;
}) {
  const [state, action] = useActionState(createLessonRequest, initialState);
  const [selectedTime, setSelectedTime] = useState("");
  const selectedDate = initialDate;
  const dateOverride = dateOverrides.find((item) => item.service_date === selectedDate);
  const weekday = new Date(`${selectedDate}T12:00:00Z`).getUTCDay();
  const weeklyWindow = weeklyWindows.find((item) => item.weekday === weekday);
  const hours = dateOverride ?? weeklyWindow;
  const isOpen = Boolean(hours?.is_open && hours.opens_at && hours.closes_at);
  const lastStart = isOpen && hours?.closes_at
    ? toMinutes(hours.closes_at) - 60
    : -1;
  const timeIsInRange = isOpen && hours?.opens_at && hours.closes_at
    ? toMinutes(hours.opens_at) <= toMinutes(hours.closes_at) - 60
    : false;
  const dateIsPast = selectedDate < today;
  const timeIsInFuture = selectedDate > today || (selectedDate === today && selectedTime > currentTime);
  const selectedTimeIsPast = selectedDate === today && Boolean(selectedTime && selectedTime <= currentTime);
  const canSubmit = Boolean(
    availabilityReady && isOpen && timeIsInRange && hours?.opens_at &&
    selectedTime && toMinutes(selectedTime) >= toMinutes(hours.opens_at) &&
    toMinutes(selectedTime) <= lastStart && timeIsInFuture,
  );

  return (
    <form className="student-request-form" action={action}>
      <div className="selected-request-date">
        <span>수업 날짜</span>
        <strong>{formatSlotDate(selectedDate)}</strong>
      </div>
      <input type="hidden" name="date" value={selectedDate} />
      <div className="request-hours-note" aria-live="polite">
        {dateIsPast ? (
          <span>지난 날짜에는 신청할 수 없어요.</span>
        ) : isOpen && hours?.opens_at && hours.closes_at && timeIsInRange ? (
          <span>신청 가능 시간 {formatTime(hours.opens_at)}–{formatTime(hours.closes_at)} · 수업 60분</span>
        ) : (
          <span>선택한 날짜에는 신청 가능한 시간이 없어요.</span>
        )}
        {dateOverride ? <span className="date-override-note">날짜별 운영시간 적용</span> : null}
        {selectedTimeIsPast ? <span className="date-override-note">이미 지난 시간은 신청할 수 없어요.</span> : null}
      </div>
      <label htmlFor="lesson-request-time">희망 시작 시간</label>
      <input
        id="lesson-request-time"
        name="time"
        type="time"
        step={60}
        min={isOpen && hours?.opens_at
          ? selectedDate === today && currentTime > hours.opens_at ? currentTime : hours.opens_at
          : undefined}
        max={timeIsInRange ? `${String(Math.floor(lastStart / 60)).padStart(2, "0")}:${String(lastStart % 60).padStart(2, "0")}` : undefined}
        value={selectedTime}
        onChange={(event) => setSelectedTime(event.target.value)}
        disabled={!timeIsInRange || dateIsPast}
        required
      />
      <p className="form-hint">승인 전까지 확정 예약은 아닙니다. 승인된 뒤에는 수업 시작 24시간 전까지 취소할 수 있어요.</p>
      {!availabilityReady ? <p className="form-message error" role="status">신청 기능 DB 변경이 아직 적용되지 않아 미리보기만 가능합니다.</p> : null}
      {state.message ? (
        <p className={`form-message ${state.tone === "error" ? "error" : "success"}`} role={state.tone === "error" ? "alert" : "status"}>
          {state.message}
        </p>
      ) : null}
      <SubmitButton className="primary-button request-submit" pendingText="신청 중…" disabled={!canSubmit}>
        수업 신청 보내기
      </SubmitButton>
    </form>
  );
}
