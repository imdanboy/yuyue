import { redirect } from "next/navigation";
import { AppNavigation } from "@/app/ui/app-navigation";
import { MonthlyLessonRequestForm } from "@/app/ui/monthly-lesson-request-form";
import { NavigationLink } from "@/app/ui/navigation-link";
import { DEFAULT_WEEKLY_AVAILABILITY, getSeoulDateKey, getSeoulTimeKey } from "@/lib/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MonthlyRequestPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=setup");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile || profile.status !== "active") redirect("/login?error=not-member");
  if (profile.role === "admin") redirect("/admin");
  if (profile.role !== "student") redirect("/login?error=not-member");

  const today = getSeoulDateKey();
  const currentTime = getSeoulTimeKey();
  const [{ data: weeklyRows, error: weeklyError }, { data: overrides, error: overridesError }] = await Promise.all([
    supabase.from("weekly_availability").select("weekday, is_open, opens_at, closes_at").order("weekday"),
    supabase.from("date_availability_overrides").select("service_date, is_open, opens_at, closes_at").gte("service_date", today),
  ]);
  const availabilityReady = !weeklyError && !overridesError && weeklyRows?.length === 7;

  return (
    <section className="schedule-page student-page" aria-labelledby="monthly-request-title">
      <AppNavigation role="student" active="request" />
      <header className="student-heading">
        <h1 id="monthly-request-title">이번 달 일괄 신청</h1>
        <p>매주 같은 요일·시간을 한 번에 신청할 수 있어요.</p>
      </header>
      <section className="admin-card monthly-request-card" aria-labelledby="monthly-request-form-title">
        <div className="admin-card-heading">
          <div>
            <p className="eyebrow">WEEKLY REQUESTS</p>
            <h2 id="monthly-request-form-title">이번 달 매주 같은 시간</h2>
          </div>
        </div>
        <p className="settings-description">첫 수업 날짜와 시간을 고르면 이번 달 안의 같은 요일마다 각각 신청해요. 운영시간이 아니거나 이미 지난 시간은 제외되고, 각 수업은 선생님이 따로 승인합니다. 다음 달에는 자동 신청되지 않아요.</p>
        <MonthlyLessonRequestForm
          today={today}
          currentTime={currentTime}
          weeklyWindows={weeklyRows?.length === 7 ? weeklyRows : DEFAULT_WEEKLY_AVAILABILITY}
          dateOverrides={overrides ?? []}
          availabilityReady={availabilityReady}
        />
      </section>
      <p className="schedule-footnote">하루만 신청하려면 <NavigationLink href="/me/reservations" pendingLabel="내 예약 달력 여는 중…">내 예약 달력</NavigationLink>에서 날짜를 선택해 주세요. 수업은 60분이며 시간은 한국 표준시(KST) 기준입니다.</p>
    </section>
  );
}
