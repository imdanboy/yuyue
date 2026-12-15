import Link from "next/link";
import { redirect } from "next/navigation";
import { bookSlot } from "@/app/actions/booking";
import { signOut } from "@/app/actions/auth";
import { NavigationLink } from "@/app/ui/navigation-link";
import { SubmitButton } from "@/app/ui/submit-button";
import {
  formatSlotDate,
  formatSlotTime,
  formatWeekLabel,
  getSeoulDateKeyForInstant,
  getWeekBoundaryIso,
  getWeekDateKeys,
  getWeekStartKey,
  shiftDateKey,
} from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type HomePageProps = {
  searchParams: Promise<{ week?: string | string[]; booking?: string | string[] }>;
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
  const requestedWeek = typeof params.week === "string" ? params.week : undefined;
  const bookingResult = typeof params.booking === "string" ? params.booking : undefined;
  const weekStart = getWeekStartKey(requestedWeek);
  const weekEnd = shiftDateKey(weekStart, 7);
  const weekDates = getWeekDateKeys(weekStart);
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

  return (
    <section className="schedule-page" aria-labelledby="welcome-title">
      <div className="schedule-heading">
        <div>
          <p className="eyebrow">{profile.role === "admin" ? "TUTOR SPACE" : "YOUR LESSON, YOUR PACE"}</p>
          <h1 id="welcome-title">안녕하세요{profile.name ? `, ${profile.name}` : ""}.</h1>
          <p className="intro-copy">이번 주에 열려 있는 수업 시간입니다.</p>
        </div>
        <div className="home-actions">
          {profile.role === "admin" ? (
            <NavigationLink className="secondary-button button-link" href="/admin" pendingLabel="원장 화면 여는 중…">원장 관리</NavigationLink>
          ) : (
            <>
              <NavigationLink className="secondary-button button-link" href="/me/reservations" pendingLabel="예약 목록 불러오는 중…">내 예약</NavigationLink>
              <NavigationLink className="secondary-button button-link" href="/settings" pendingLabel="설정 화면 여는 중…">알림 설정</NavigationLink>
            </>
          )}
          <form action={signOut}>
            <SubmitButton className="secondary-button" pendingText="로그아웃 중…">로그아웃</SubmitButton>
          </form>
        </div>
      </div>

      {bookingResult && bookingMessages[bookingResult] ? <p className={`result-message ${bookingResult === "created" ? "" : "error"}`} role="status">{bookingMessages[bookingResult]}</p> : null}

      <section className="schedule-card" aria-labelledby="schedule-title">
        <div className="schedule-toolbar">
          <div>
            <p className="eyebrow">WEEKLY SCHEDULE · 한국 시간</p>
            <h2 id="schedule-title">{formatWeekLabel(weekStart, shiftDateKey(weekEnd, -1))}</h2>
          </div>
          <nav className="week-navigation" aria-label="주간 시간표 이동">
            <Link href={`/?week=${shiftDateKey(weekStart, -7)}`} aria-label="이전 주">←</Link>
            <Link href="/">이번 주</Link>
            <Link href={`/?week=${weekEnd}`} aria-label="다음 주">→</Link>
          </nav>
        </div>

        {slotsError || availabilityError ? (
          <p className="schedule-message error" role="alert">
            시간표 또는 예약 가능 여부를 불러오지 못했습니다. Supabase 마이그레이션 적용 여부를 확인해 주세요.
          </p>
        ) : slots?.length ? (
          <div className="schedule-days">
            {weekDates.map((dateKey) => {
              const daySlots = slotsByDate.get(dateKey) ?? [];
              if (!daySlots.length) return null;

              return (
                <section className="schedule-day" key={dateKey} aria-label={formatSlotDate(dateKey)}>
                  <h3>{formatSlotDate(dateKey)}</h3>
                  <ul className="slot-list">
                    {daySlots.map((slot) => (
                      <li className="slot-item" key={slot.id}>
                        <time className="slot-time" dateTime={slot.starts_at}>{formatSlotTime(slot.starts_at)}</time>
                        <div className="slot-details">
                          <span>{slot.duration_min}분 수업 · 정원 {slot.capacity}명</span>
                          <span>{slot.approval_mode === "instant" ? "예약 즉시 확정" : "원장 확인 후 확정"}</span>
                          <span>남은 자리 {availabilityBySlot.get(slot.id)?.remaining ?? "—"}명</span>
                          {slot.note ? <p>{slot.note}</p> : null}
                        </div>
                        {profile.role === "student" ? (
                          availabilityBySlot.get(slot.id)?.my_status ? (
                            <span className="slot-status">{availabilityBySlot.get(slot.id)?.my_status === "pending" ? "승인 대기" : "예약 완료"}</span>
                          ) : (
                            <form action={bookSlot}>
                              <input type="hidden" name="slotId" value={slot.id} />
                              <SubmitButton className="slot-status slot-book-button" pendingText="예약 중…" disabled={!availabilityBySlot.get(slot.id)?.remaining}>
                                {availabilityBySlot.get(slot.id)?.remaining ? "예약하기" : "마감"}
                              </SubmitButton>
                            </form>
                          )
                        ) : <span className="slot-status">예약 가능</span>}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        ) : (
          <p className="schedule-message">이번 주에 공개된 수업 시간이 없습니다. 다음 주 시간표도 확인해 보세요.</p>
        )}
        <p className="schedule-footnote">시간은 한국 표준시(KST) 기준입니다. 수강생 취소는 수업 시작 24시간 전까지 가능합니다.</p>
      </section>
      <div className="welcome-decoration" aria-hidden="true">
        <span>学习</span>
        <span>慢慢来</span>
      </div>
    </section>
  );
}
