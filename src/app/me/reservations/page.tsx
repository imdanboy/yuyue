import { redirect } from "next/navigation";
import { AppNavigation } from "@/app/ui/app-navigation";
import { LessonCalendar, type LessonCalendarEntry } from "@/app/ui/lesson-calendar";
import { NavigationLink } from "@/app/ui/navigation-link";
import { StudentRequestForm } from "@/app/ui/student-request-form";
import {
  DEFAULT_WEEKLY_AVAILABILITY,
  getMonthDateKeys,
  getSeoulDateKey,
  getSeoulTimeKey,
  getWeekBoundaryIso,
  getWeekDateKeys,
  getWeekStartKey,
  isDateKey,
  shiftDateKey,
} from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ result?: string; requestResult?: string; view?: string; date?: string }> };

const messages: Record<string, string> = {
  cancelled: "예약을 취소했습니다.",
  deadline: "수업 시작 24시간 전까지만 앱에서 취소할 수 있습니다. 선생님께 문의해 주세요.",
  "already-cancelled": "이미 취소된 예약입니다.",
  error: "예약을 취소하지 못했습니다. 다시 시도해 주세요.",
};

const requestMessages: Record<string, string> = {
  withdrawn: "대기 중인 신청을 철회했습니다.",
  error: "신청을 철회하지 못했습니다. 다시 시도해 주세요.",
};

export default async function MyReservationsPage({ searchParams }: PageProps) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const today = getSeoulDateKey();
  const currentTime = getSeoulTimeKey();
  const params = await searchParams;
  const { result, requestResult } = params;
  const selectedDate = typeof params.date === "string" && isDateKey(params.date) ? params.date : today;
  const calendarView = params.view === "month" ? "month" : "week";
  const visibleCalendarDates = calendarView === "week"
    ? getWeekDateKeys(getWeekStartKey(selectedDate))
    : getMonthDateKeys(selectedDate);
  const rangeStartsAt = getWeekBoundaryIso(visibleCalendarDates[0]);
  const rangeEndsAt = getWeekBoundaryIso(shiftDateKey(visibleCalendarDates[visibleCalendarDates.length - 1], 1));
  const [
    { data: profile },
    { data: bookings, error },
    { data: requests, error: requestsError },
    { data: weeklyRows, error: weeklyError },
    { data: dateOverrides, error: overridesError },
    { data: publicSchedule, error: publicScheduleError },
  ] = await Promise.all([
    supabase.from("profiles").select("role, status").eq("id", user.id).maybeSingle(),
    supabase.from("bookings").select("id, slot_id, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("lesson_requests").select("id, starts_at, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("weekly_availability").select("weekday, is_open, opens_at, closes_at").order("weekday"),
    supabase.from("date_availability_overrides").select("service_date, is_open, opens_at, closes_at").gte("service_date", today),
    supabase.rpc("get_student_public_lesson_schedule", { p_starts_at: rangeStartsAt, p_ends_at: rangeEndsAt }),
  ]);
  if (!profile || profile.status !== "active") redirect("/login?error=not-member");
  if (profile.role === "admin") redirect("/admin");

  const slotIds = [...new Set((bookings ?? []).map((booking) => booking.slot_id))];
  let slotRows: Array<{ id: string; starts_at: string; duration_min: number; capacity: number | null; note: string; source: string }> = [];
  if (slotIds.length) {
    const resultWithSource = await supabase.from("slots").select("id, starts_at, duration_min, capacity, note, source").in("id", slotIds);
    if (resultWithSource.error) {
      const { data: legacySlots } = await supabase.from("slots").select("id, starts_at, duration_min, capacity, note").in("id", slotIds);
      slotRows = (legacySlots ?? []).map((slot) => ({ ...slot, source: "legacy" }));
    } else {
      slotRows = resultWithSource.data ?? [];
    }
  }
  const slotById = new Map(slotRows.map((slot) => [slot.id, slot]));
  const pendingRequests = (requests ?? []).filter((request) => request.status === "pending");
  const availabilityReady = !weeklyError && !overridesError && weeklyRows?.length === 7;
  const displayWeeklyWindows = weeklyRows?.length === 7 ? weeklyRows : DEFAULT_WEEKLY_AVAILABILITY;
  const personalCalendarEntries: LessonCalendarEntry[] = (bookings ?? []).flatMap((booking) => {
    if (booking.status === "cancelled") return [];
    const slot = slotById.get(booking.slot_id);
    if (!slot) return [];
    return [{
      startsAt: slot.starts_at,
      title: booking.status === "pending" ? "승인 대기" : "예약 확정",
      detail: `${slot.duration_min}분 수업${slot.source === "request" ? " · 그룹 수업" : ""}${slot.note ? ` · ${slot.note}` : ""}`,
      tone: booking.status === "pending" ? "pending" : "confirmed",
    }];
  });
  const personalStartTimes = new Set(personalCalendarEntries.map((entry) => new Date(entry.startsAt).getTime()));
  const publicScheduleRows = (publicSchedule ?? []) as Array<{ starts_at: string }>;
  const calendarEntries: LessonCalendarEntry[] = [
    ...personalCalendarEntries,
    ...publicScheduleRows
      .filter((entry) => !personalStartTimes.has(new Date(entry.starts_at).getTime()))
      .map((entry) => ({
        startsAt: entry.starts_at,
        title: "예약됨",
        detail: "예약된 수업 시간",
        tone: "confirmed" as const,
      })),
    ...pendingRequests.map((request) => ({
      startsAt: request.starts_at,
      title: "신청 대기",
      detail: "60분 희망 수업 · 선생님 승인 대기",
      tone: "pending" as const,
    })),
  ];

  return (
    <section className="schedule-page admin-page student-page">
      <div className="schedule-heading">
        <div>
          <p className="eyebrow">MY LESSONS</p>
          <h1>내 예약</h1>
          <p className="intro-copy">다가오는 수업과 예약 기록을 확인하세요.</p>
        </div>
        <NavigationLink className="secondary-button" href="/me/reservations/list" pendingLabel="수업 목록 여는 중…">
          수업 목록
        </NavigationLink>
      </div>
      <AppNavigation role="student" active="reservations" />
      {result && messages[result] ? <p className="result-message" role="status">{messages[result]}</p> : null}
      {requestResult && requestMessages[requestResult] ? <p className="result-message" role="status">{requestMessages[requestResult]}</p> : null}
      {error || requestsError ? <p className="schedule-message error" role="alert">예약과 신청을 불러오지 못했습니다.</p> : null}
      {publicScheduleError ? <p className="calendar-sharing-warning" role="status">다른 수업의 예약 시간을 확인하지 못했습니다. 빈 시간인지 확정할 수 없어요. 신청은 선생님 승인 후에 확정됩니다.</p> : null}
      <LessonCalendar entries={calendarEntries} basePath="/me/reservations" view={calendarView} selectedDate={selectedDate} today={today}>
        <div className="calendar-request-form">
          <div className="calendar-request-heading">
            <p className="eyebrow">ONE-TIME REQUEST</p>
            <h4>이 날짜에 단건 신청</h4>
            <p>달력에서 날짜를 선택하고 희망 시작 시간을 보내 주세요.</p>
          </div>
          <StudentRequestForm
            key={selectedDate}
            today={today}
            currentTime={currentTime}
            initialDate={selectedDate}
            weeklyWindows={displayWeeklyWindows}
            dateOverrides={dateOverrides ?? []}
            availabilityReady={availabilityReady}
          />
        </div>
      </LessonCalendar>
    </section>
  );
}
