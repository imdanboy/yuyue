import { clearDateAvailability, saveDateAvailability, saveWeeklyAvailability } from "@/app/actions/admin";
import { AppNavigation } from "@/app/ui/app-navigation";
import { LogoutButton } from "@/app/ui/logout-button";
import { SubmitButton } from "@/app/ui/submit-button";
import { DEFAULT_WEEKLY_AVAILABILITY, formatSlotDate, getSeoulDateKey } from "@/lib/slots";
import { requireActiveAdmin } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

const weekdayNames = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

const messages: Record<string, string> = {
  "weekly-saved": "요일별 운영시간을 저장했어요.",
  "date-saved": "날짜별 운영시간을 저장했어요.",
  "date-cleared": "날짜별 예외를 지우고 기본 운영시간으로 되돌렸어요.",
  invalid: "날짜나 운영시간을 확인해 주세요. 수업 60분을 확보할 수 있어야 해요.",
  error: "운영시간을 저장하지 못했어요.",
};

export default async function AdminSlotsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { supabase } = await requireActiveAdmin();
  const today = getSeoulDateKey();
  const [{ data: weeklyRows, error: weeklyError }, { data: overrides, error: overridesError }, { result }] = await Promise.all([
    supabase.from("weekly_availability").select("weekday, is_open, opens_at, closes_at").order("weekday"),
    supabase.from("date_availability_overrides").select("service_date, is_open, opens_at, closes_at").gte("service_date", today).order("service_date"),
    searchParams,
  ]);
  const availabilityReady = !weeklyError && !overridesError && weeklyRows?.length === 7;
  const weeklyByDay = new Map((weeklyRows?.length === 7 ? weeklyRows : DEFAULT_WEEKLY_AVAILABILITY).map((row) => [row.weekday, row]));

  return (
    <section className="schedule-page admin-page availability-page">
      <div className="schedule-heading">
        <div><h1>운영시간</h1><p className="intro-copy">학생이 신청할 수 있는 시간을 정합니다. 승인된 예약은 시간 변경의 영향을 받지 않아요.</p></div>
        <LogoutButton className="secondary-button page-logout" />
      </div>
      <AppNavigation role="admin" active="slots" />
      {result && messages[result] ? <p className={`result-message ${result === "invalid" || result === "error" ? "error" : ""}`} role="status">{messages[result]}</p> : null}

      <section className="admin-card" aria-labelledby="weekly-hours-title">
        <div className="admin-card-heading"><h2 id="weekly-hours-title">요일별 기본 시간</h2></div>
        <p className="settings-description">기본값은 월–토 오전 9시–오후 8시, 일요일 휴무예요. 수업은 60분이며 시간은 한국시간 기준입니다.</p>
        {!availabilityReady ? <p className="schedule-message error" role="status">운영시간 DB 변경이 아직 적용되지 않아 설정 미리보기만 표시합니다.</p> : null}
        <form className="weekly-hours-form" action={saveWeeklyAvailability}>
          <fieldset disabled={!availabilityReady}>
            {weekdayNames.map((dayName, weekday) => {
              const row = weeklyByDay.get(weekday);
              return (
                <div className="weekly-hours-row" key={weekday}>
                  <label className="weekly-hours-day">
                    <input type="checkbox" name={`isOpen_${weekday}`} defaultChecked={row?.is_open ?? weekday !== 0} />
                    <span>{dayName}</span>
                  </label>
                  <label className="weekly-hours-time">
                    <span className="visually-hidden">{dayName} 시작</span>
                    <input type="time" name={`opensAt_${weekday}`} defaultValue={row?.opens_at?.slice(0, 5) ?? (weekday === 0 ? "" : "09:00")} />
                  </label>
                  <span className="weekly-hours-separator" aria-hidden="true">–</span>
                  <label className="weekly-hours-time">
                    <span className="visually-hidden">{dayName} 종료</span>
                    <input type="time" name={`closesAt_${weekday}`} defaultValue={row?.closes_at?.slice(0, 5) ?? (weekday === 0 ? "" : "20:00")} />
                  </label>
                </div>
              );
            })}
            <SubmitButton className="primary-button" pendingText="저장 중…">요일별 시간 저장</SubmitButton>
          </fieldset>
        </form>
      </section>

      <section className="admin-card" aria-labelledby="date-hours-title">
        <div className="admin-card-heading"><h2 id="date-hours-title">특정 날짜 변경</h2></div>
        <p className="settings-description">휴일이나 임시 변경은 날짜 하나만 따로 지정해요. 설정한 날짜는 요일별 기본 시간을 덮어씁니다.</p>
        <form className="admin-form date-override-form" action={saveDateAvailability}>
          <fieldset disabled={!availabilityReady}>
            <label>날짜<input required type="date" name="serviceDate" min={today} /></label>
            <label>시작<input type="time" name="opensAt" defaultValue="09:00" /></label>
            <label>종료<input type="time" name="closesAt" defaultValue="20:00" /></label>
            <label className="date-open-toggle"><input type="checkbox" name="isOpen" defaultChecked /> 수업 가능</label>
            <SubmitButton className="primary-button" pendingText="저장 중…">이 날짜 저장</SubmitButton>
          </fieldset>
        </form>
        {overridesError ? <p className="schedule-message error" role="alert">날짜별 변경사항을 불러오지 못했습니다.</p> : null}
        {overrides?.length ? (
          <ul className="availability-overrides">
            {overrides.map((override) => (
              <li className="admin-list-item" key={override.service_date}>
                <div>
                  <strong>{formatSlotDate(override.service_date)}</strong>
                  <p>{override.is_open ? `${override.opens_at?.slice(0, 5)}–${override.closes_at?.slice(0, 5)}` : "휴무"}</p>
                </div>
                <form action={clearDateAvailability}>
                  <input type="hidden" name="serviceDate" value={override.service_date} />
                  <SubmitButton className="text-button" pendingText="변경 중…">기본시간 적용</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </section>
  );
}
