import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions/auth";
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
  searchParams: Promise<{ week?: string | string[] }>;
};

type Slot = {
  id: string;
  starts_at: string;
  duration_min: number;
  capacity: number;
  approval_mode: "instant" | "approval";
  note: string;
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
        <form action={signOut}>
          <button className="secondary-button" type="submit">로그아웃</button>
        </form>
      </div>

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

        {slotsError ? (
          <p className="schedule-message error" role="alert">
            시간표를 불러오지 못했습니다. Supabase에 슬롯 마이그레이션이 적용되었는지 확인해 주세요.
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
                          {slot.note ? <p>{slot.note}</p> : null}
                        </div>
                        <span className="slot-status">예약 가능</span>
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
        <p className="schedule-footnote">시간은 한국 표준시(KST) 기준입니다. 예약 기능은 다음 단계에서 연결됩니다.</p>
      </section>
      <div className="welcome-decoration" aria-hidden="true">
        <span>学习</span>
        <span>慢慢来</span>
      </div>
    </section>
  );
}
