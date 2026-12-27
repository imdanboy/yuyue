import { redirect } from "next/navigation";
import { bookSlot } from "@/app/actions/booking";
import { AppNavigation } from "@/app/ui/app-navigation";
import { DayPicker } from "@/app/ui/day-picker";
import { NavigationLink } from "@/app/ui/navigation-link";
import { LogoutButton } from "@/app/ui/logout-button";
import { SubmitButton } from "@/app/ui/submit-button";
import {
  formatSlotDate,
  formatSlotTime,
  formatSlotWeekday,
  formatWeekLabel,
  getSeoulDateKey,
  getSeoulDateKeyForInstant,
  getWeekBoundaryIso,
  getWeekDateKeys,
  getWeekStartKey,
  shiftDateKey,
} from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type HomePageProps = {
  searchParams: Promise<{ week?: string | string[]; day?: string | string[]; booking?: string | string[] }>;
};

type Slot = {
  id: string;
  starts_at: string;
  duration_min: number;
  capacity: number;
  approval_mode: "instant" | "approval";
  note: string;
};

type Availability = { slot_id: string; remaining: number; my_status: "confirmed" | "pending" | null };

const bookingMessages: Record<string, string> = {
  created: "예약을 완료했습니다.",
  full: "빈 자리가 없습니다. 다른 시간을 선택해 주세요.",
  "already-booked": "이미 예약한 수업입니다.",
  unavailable: "이 슬롯은 더 이상 예약할 수 없습니다.",
  error: "예약을 처리하지 못했습니다. 다시 시도해 주세요.",
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile) redirect("/login?error=not-member");

  const params = await searchParams;
  const requestedDay = typeof params.day === "string" ? params.day : undefined;
  const requestedWeek = typeof params.week === "string" ? params.week : requestedDay;
  const bookingResult = typeof params.booking === "string" ? params.booking : undefined;
  const weekStart = getWeekStartKey(requestedWeek);
  const weekEnd = shiftDateKey(weekStart, 7);
  const weekDates = getWeekDateKeys(weekStart);
  const today = getSeoulDateKey();
  const currentWeekStart = getWeekStartKey(today);
  const selectedDate = requestedDay && weekDates.includes(requestedDay)
    ? requestedDay
    : weekDates.includes(today)
      ? today
      : weekStart;
  const now = new Date();
  const rangeStart = new Date(getWeekBoundaryIso(weekStart));
  const queryStart = rangeStart > now ? rangeStart : now;
  const { data: slots, error: slotsError } = await supabase
    .from("slots")
    .select("id, starts_at, duration_min, capacity, approval_mode, note")
    .gte("starts_at", queryStart.toISOString())
    .lt("starts_at", getWeekBoundaryIso(weekEnd))
    .eq("status", "open")
    .order("starts_at", { ascending: true });
  const { data: availability, error: availabilityError } = slots?.length
    ? await supabase.rpc("get_slot_availability", { p_slot_ids: slots.map((slot) => slot.id) })
    : { data: [], error: null };
  const availabilityBySlot = new Map(((availability ?? []) as Availability[]).map((item) => [item.slot_id, item]));

  const slotsByDate = new Map<string, Slot[]>();
  for (const slot of (slots ?? []) as Slot[]) {
    const dateKey = getSeoulDateKeyForInstant(slot.starts_at);
    slotsByDate.set(dateKey, [...(slotsByDate.get(dateKey) ?? []), slot]);
  }
  const selectedDaySlots = slotsByDate.get(selectedDate) ?? [];
  const selectedDayLabel = formatSlotDate(selectedDate);
  const weekHasSlots = Boolean(slots?.length);
  const previousWeek = shiftDateKey(weekStart, -7);
  const nextWeek = shiftDateKey(weekStart, 7);
  const dayOptions = weekDates.map((dateKey) => {
    const count = slotsByDate.get(dateKey)?.length ?? 0;
    return {
      dateKey,
      weekday: dateKey === today ? "오늘" : formatSlotWeekday(dateKey),
      dayNumber: String(Number(dateKey.slice(-2))),
      count,
      accessibleLabel: `${formatSlotDate(dateKey)}${dateKey === today ? ", 오늘" : ""}, ${count ? `수업 ${count}개` : "수업 없음"}`,
    };
  });

  return (
    <section className={`schedule-page${profile.role === "student" ? " student-page" : ""}`} aria-labelledby="welcome-title">
      <div className="schedule-heading">
        <div>
          <p className="eyebrow">{profile.role === "admin" ? "TUTOR SPACE" : "YOUR LESSON, YOUR PACE"}</p>
          <h1 id="welcome-title">안녕하세요{profile.name ? `, ${profile.name}` : ""}.</h1>
          <p className="intro-copy">{profile.role === "admin" ? "이번 주에 열려 있는 수업 시간입니다." : "원하는 날짜를 골라 수업 시간을 확인하세요."}</p>
        </div>
        {profile.role === "admin" ? (
          <div className="home-actions">
            <NavigationLink className="secondary-button button-link" href="/admin" pendingLabel="선생님 화면 여는 중…">선생님 관리</NavigationLink>
            <LogoutButton />
          </div>
        ) : null}
      </div>

      {profile.role === "student" ? <AppNavigation role="student" active="schedule" /> : null}
      {bookingResult && bookingMessages[bookingResult] ? <p className={`result-message ${bookingResult === "created" ? "" : "error"}`} role="status">{bookingMessages[bookingResult]}</p> : null}

      <section className="schedule-card" aria-labelledby="schedule-title">
        <div className="schedule-toolbar">
          <div>
            <p className="eyebrow">수업 시간표 · 한국 시간</p>
            <h2 id="schedule-title">{formatWeekLabel(weekStart, shiftDateKey(weekEnd, -1))}</h2>
          </div>
          <nav className="week-navigation" aria-label="주간 시간표 이동">
            <NavigationLink
              className="week-step"
              href={`/?week=${previousWeek}&day=${previousWeek}`}
              ariaLabel="이전 주"
              pendingLabel="불러오는 중…"
            >‹</NavigationLink>
            <NavigationLink
              className="week-current"
              href={`/?week=${currentWeekStart}&day=${today}`}
              pendingLabel="불러오는 중…"
            >오늘</NavigationLink>
            <NavigationLink
              className="week-step"
              href={`/?week=${nextWeek}&day=${nextWeek}`}
              ariaLabel="다음 주"
              pendingLabel="불러오는 중…"
            >›</NavigationLink>
          </nav>
        </div>

        {slotsError || availabilityError ? (
          <p className="schedule-message error" role="alert">
            시간표 또는 예약 가능 여부를 불러오지 못했습니다. Supabase 마이그레이션 적용 여부를 확인해 주세요.
          </p>
        ) : (
          <>
            <DayPicker days={dayOptions} weekStart={weekStart} selectedDate={selectedDate} />

            <div className="selected-day-heading">
              <div>
                <h3>{selectedDayLabel}</h3>
                <span>{selectedDaySlots.length ? `${selectedDaySlots.length}개 수업` : "공개된 수업 없음"}</span>
              </div>
            </div>

            {selectedDaySlots.length ? (
              <ul className="slot-list">
                {selectedDaySlots.map((slot) => {
                  const slotAvailability = availabilityBySlot.get(slot.id);
                  return (
                    <li className="slot-item" key={slot.id} id={`slot-${slot.id}`}>
                      <time className="slot-time" dateTime={slot.starts_at}>{formatSlotTime(slot.starts_at)}</time>
                      <div className="slot-details">
                        <span>{slot.duration_min}분 수업 · 정원 {slot.capacity}명</span>
                        <span>{slot.approval_mode === "instant" ? "예약 즉시 확정" : "선생님 확인 후 확정"}</span>
                        {slot.note ? <p>{slot.note}</p> : null}
                      </div>
                      <div className="slot-action">
                        {profile.role === "student" ? (
                          slotAvailability?.my_status ? (
                            <span className="slot-status">
                              {slotAvailability.my_status === "pending" ? "승인 대기" : "예약 완료"}
                            </span>
                          ) : slotAvailability ? (
                            slotAvailability.remaining > 0 ? (
                              <form action={bookSlot}>
                                <input type="hidden" name="slotId" value={slot.id} />
                                <input type="hidden" name="returnDay" value={selectedDate} />
                                <SubmitButton className="primary-button slot-book-button" pendingText="예약 중…">
                                  예약하기
                                </SubmitButton>
                              </form>
                            ) : <span className="slot-status slot-status-closed">마감</span>
                          ) : <span className="slot-status slot-status-unknown">예약 정보 확인 필요</span>
                        ) : <span className="slot-status">예약 가능</span>}
                        {profile.role === "student" && slotAvailability && !slotAvailability.my_status ? (
                          <span className="slot-remaining">
                            {slotAvailability.remaining > 0 ? `잔여 ${slotAvailability.remaining}자리` : "예약 마감"}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="schedule-empty-state">
                <span className="schedule-empty-icon" aria-hidden="true">⌁</span>
                <p className="schedule-empty-title">
                  {weekHasSlots ? `${selectedDayLabel}에는 공개된 수업이 없어요.` : "이번 주에는 공개된 수업이 없어요."}
                </p>
                <p>{weekHasSlots ? "위에서 다른 날짜를 선택해 보세요." : "다음 주 시간표도 확인해 보세요."}</p>
                {!weekHasSlots ? (
                  <NavigationLink
                    className="secondary-button button-link next-week-link"
                    href={`/?week=${nextWeek}&day=${nextWeek}`}
                    pendingLabel="다음 주 시간표 불러오는 중…"
                  >
                    다음 주 보기
                  </NavigationLink>
                ) : null}
              </div>
            )}
          </>
        )}

        <p className="schedule-footnote">시간은 한국 표준시(KST) 기준입니다. 수강생 취소는 수업 시작 24시간 전까지 가능합니다.</p>
      </section>
    </section>
  );
}
