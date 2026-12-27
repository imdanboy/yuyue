import Link from "next/link";
import { redirect } from "next/navigation";
import { AppNavigation } from "@/app/ui/app-navigation";
import { StudentRequestForm } from "@/app/ui/student-request-form";
import { DEFAULT_WEEKLY_AVAILABILITY, formatSlotDate, formatSlotTime, getSeoulDateKey, getSeoulDateKeyForInstant } from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type NextItem = { starts_at: string; label: string };

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) redirect("/login?error=not-member");
  if (profile.role === "admin") redirect("/admin");
  if (profile.role !== "student") redirect("/login?error=not-member");

  const today = getSeoulDateKey();
  const now = new Date();
  const [
    { data: weeklyWindows, error: weeklyError },
    { data: dateOverrides, error: overridesError },
    { data: requests },
    { data: bookings },
  ] = await Promise.all([
    supabase.from("weekly_availability").select("weekday, is_open, opens_at, closes_at").order("weekday"),
    supabase.from("date_availability_overrides").select("service_date, is_open, opens_at, closes_at").gte("service_date", today),
    supabase.from("lesson_requests").select("id, starts_at, status").eq("user_id", user.id).eq("status", "pending"),
    supabase.from("bookings").select("id, slot_id, status").eq("user_id", user.id).in("status", ["confirmed", "pending"]),
  ]);

  const bookingSlotIds = [...new Set((bookings ?? []).map((booking) => booking.slot_id))];
  const { data: bookingSlots } = bookingSlotIds.length
    ? await supabase.from("slots").select("id, starts_at").in("id", bookingSlotIds)
    : { data: [] };
  const bookingSlotById = new Map((bookingSlots ?? []).map((slot) => [slot.id, slot]));

  const nextItems: NextItem[] = [
    ...(requests ?? []).map((request) => ({ starts_at: request.starts_at, label: "신청 대기" })),
    ...(bookings ?? []).flatMap((booking) => {
      const slot = bookingSlotById.get(booking.slot_id);
      return slot ? [{ starts_at: slot.starts_at, label: booking.status === "pending" ? "승인 대기" : "예약 확정" }] : [];
    }),
  ].filter((item) => new Date(item.starts_at).getTime() >= now.getTime())
    .sort((left, right) => left.starts_at.localeCompare(right.starts_at));
  const nextItem = nextItems[0];
  const displayWeeklyWindows = weeklyWindows?.length === 7 ? weeklyWindows : DEFAULT_WEEKLY_AVAILABILITY;
  const availabilityReady = !weeklyError && !overridesError && weeklyWindows?.length === 7;

  return (
    <section className="schedule-page student-page" aria-labelledby="schedule-title">
      <AppNavigation role="student" active="request" />
      <header className="student-heading">
        <h1 id="schedule-title">수업 신청</h1>
      </header>
      {nextItem ? (
        <Link className="next-lesson-card" href="/me/reservations">
          <span>다음 일정</span>
          <strong>{formatSlotDate(getSeoulDateKeyForInstant(nextItem.starts_at))} · {formatSlotTime(nextItem.starts_at)}</strong>
          <span>{nextItem.label} · 내 예약 보기</span>
        </Link>
      ) : null}

      <section className="student-schedule request-schedule" aria-labelledby="request-title">
        <div className="request-section-heading">
          <h2 id="request-title">희망 날짜와 시간</h2>
          <span>수업 60분</span>
        </div>
        {weeklyError || overridesError || !availabilityReady ? (
          <p className="schedule-message error" role="status">운영시간 DB 변경이 아직 적용되지 않아 신청 미리보기만 표시합니다.</p>
        ) : null}
        <StudentRequestForm
          today={today}
          weeklyWindows={displayWeeklyWindows}
          dateOverrides={dateOverrides ?? []}
          availabilityReady={availabilityReady}
        />
      </section>
      <p className="schedule-footnote">시간은 한국 표준시(KST) 기준입니다. 승인된 예약은 수업 시작 24시간 전까지 취소할 수 있습니다.</p>
    </section>
  );
}
